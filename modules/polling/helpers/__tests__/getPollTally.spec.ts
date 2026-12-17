/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { ONE_MINUTE_IN_MS, ONE_WEEK_IN_MS } from 'modules/app/constants/time';
import { Poll } from 'modules/polling/types';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { fetchPollTally } from 'modules/polling/api/fetchPollTally';
import { getIndexerSyncedThrough } from 'modules/gql/getIndexerSyncedThrough';
import { getPollTallyCacheKey } from 'modules/cache/constants/cache-keys';
import { getCachedPollTally, getPollTally } from '../getPollTally';

vi.mock('modules/cache/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() }));
vi.mock('modules/polling/api/fetchPollTally', () => ({ fetchPollTally: vi.fn() }));
vi.mock('modules/gql/getIndexerSyncedThrough', () => ({ getIndexerSyncedThrough: vi.fn() }));

const NOW_UNIX = Math.floor(Date.now() / 1000);
const endedPoll = {
  pollId: 1,
  startDate: new Date((NOW_UNIX - 7200) * 1000),
  endDate: new Date((NOW_UNIX - 3600) * 1000)
} as Poll;
const activePoll = {
  pollId: 2,
  startDate: new Date((NOW_UNIX - 3600) * 1000),
  endDate: new Date((NOW_UNIX + 3600) * 1000)
} as Poll;
const endUnixOf = (poll: Poll) => poll.endDate.getTime() / 1000;

const cachedTtl = () => (cacheSet as Mock).mock.calls[0][3];

// Answers cache reads only for the given expiry, the way the week and minute entries live under different keys
const cacheTallyUnder = (expiryMs: number, tally: object) =>
  (cacheGet as Mock).mockImplementation(async (_key, _network, expiry) =>
    expiry === expiryMs ? JSON.stringify(tally) : null
  );

describe('getPollTally', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    (cacheGet as Mock).mockResolvedValue(null);
    (fetchPollTally as Mock).mockResolvedValue({ numVoters: 1 });
  });

  it('returns a cached final tally without reaching the indexer', async () => {
    cacheTallyUnder(ONE_WEEK_IN_MS, { numVoters: 7 });

    const tally = await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(tally).toEqual({ numVoters: 7 });
    expect(cacheGet).toHaveBeenCalledWith(
      getPollTallyCacheKey(endedPoll.pollId),
      SupportedNetworks.MAINNET,
      ONE_WEEK_IN_MS
    );
    expect(fetchPollTally).not.toHaveBeenCalled();
    expect(getIndexerSyncedThrough).not.toHaveBeenCalled();
    expect(cacheSet).not.toHaveBeenCalled();
  });

  it('returns a cached non-final tally without reaching the indexer', async () => {
    cacheTallyUnder(ONE_MINUTE_IN_MS, { numVoters: 3 });

    const tally = await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(tally).toEqual({ numVoters: 3 });
    expect(cacheGet).toHaveBeenCalledWith(
      getPollTallyCacheKey(endedPoll.pollId),
      SupportedNetworks.MAINNET,
      ONE_MINUTE_IN_MS
    );
    expect(fetchPollTally).not.toHaveBeenCalled();
    expect(getIndexerSyncedThrough).not.toHaveBeenCalled();
    expect(cacheSet).not.toHaveBeenCalled();
  });

  it('computes the tally once and caches it on a miss', async () => {
    const tally = await getPollTally(activePoll, SupportedNetworks.MAINNET);

    expect(tally).toEqual({ numVoters: 1 });
    expect(fetchPollTally).toHaveBeenCalledTimes(1);
    expect(cacheSet).toHaveBeenCalledTimes(1);
    expect(cacheSet).toHaveBeenCalledWith(
      getPollTallyCacheKey(activePoll.pollId),
      JSON.stringify({ numVoters: 1 }),
      SupportedNetworks.MAINNET,
      ONE_MINUTE_IN_MS
    );
  });

  it('reports a miss when neither expiry has a cached tally', async () => {
    expect(await getCachedPollTally(endedPoll.pollId, SupportedNetworks.MAINNET)).toBeNull();
    expect(cacheGet).toHaveBeenCalledTimes(2);
  });

  it('caches an ended poll for a week once the indexer has processed past its end', async () => {
    (getIndexerSyncedThrough as Mock).mockResolvedValue(endUnixOf(endedPoll) + 1);

    await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(cachedTtl()).toBe(ONE_WEEK_IN_MS);
  });

  it('keeps the short cache for an ended poll while the indexer is behind its end', async () => {
    (getIndexerSyncedThrough as Mock).mockResolvedValue(endUnixOf(endedPoll) - 60);

    await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(cachedTtl()).toBe(ONE_MINUTE_IN_MS);
  });

  it('keeps the short cache when the indexer has only reached a block at the end timestamp', async () => {
    (getIndexerSyncedThrough as Mock).mockResolvedValue(endUnixOf(endedPoll));

    await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(cachedTtl()).toBe(ONE_MINUTE_IN_MS);
  });

  it('keeps the short cache when indexer progress is unknown', async () => {
    (getIndexerSyncedThrough as Mock).mockResolvedValue(0);

    await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(cachedTtl()).toBe(ONE_MINUTE_IN_MS);
  });

  it('checks indexer progress before reading the tally data', async () => {
    const order: string[] = [];
    (getIndexerSyncedThrough as Mock).mockImplementation(async () => {
      order.push('progress');
      return endUnixOf(endedPoll) + 1;
    });
    (fetchPollTally as Mock).mockImplementation(async () => {
      order.push('tally');
      return { numVoters: 1 };
    });

    await getPollTally(endedPoll, SupportedNetworks.MAINNET);

    expect(order).toEqual(['progress', 'tally']);
  });

  it('caches an active poll for a minute without checking indexer progress', async () => {
    await getPollTally(activePoll, SupportedNetworks.MAINNET);

    expect(cachedTtl()).toBe(ONE_MINUTE_IN_MS);
    expect(getIndexerSyncedThrough).not.toHaveBeenCalled();
  });
});
