/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/
import { createMocks } from 'node-mocks-http';
import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import handler from '../all-polls-with-tally';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { getPollsPaginated } from 'modules/polling/api/fetchPolls';
import { fetchSinglePoll } from 'modules/polling/api/fetchPollBy';
import { fetchPollTally } from 'modules/polling/api/fetchPollTally';
import { getIndexerSyncedThrough } from 'modules/gql/getIndexerSyncedThrough';
import { getPollTallyCacheKey } from 'modules/cache/constants/cache-keys';
import { ONE_MINUTE_IN_MS, ONE_WEEK_IN_MS } from 'modules/app/constants/time';

vi.mock('modules/cache/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() }));
vi.mock('modules/polling/api/fetchPolls', () => ({ getPollsPaginated: vi.fn() }));
vi.mock('modules/polling/api/fetchPollBy', () => ({ fetchSinglePoll: vi.fn() }));
vi.mock('modules/polling/api/fetchPollTally', () => ({ fetchPollTally: vi.fn() }));
vi.mock('modules/gql/getIndexerSyncedThrough', () => ({ getIndexerSyncedThrough: vi.fn() }));

const NOW = Date.now();
const HOUR = 3600 * 1000;
// Polls 1 and 2 have ended, poll 3 is still active
const polls = [1, 2, 3].map(pollId => ({
  pollId,
  startDate: new Date(NOW - 2 * HOUR),
  endDate: new Date(pollId === 3 ? NOW + HOUR : NOW - HOUR)
}));
const pollsResponse = {
  paginationInfo: { totalCount: 3, page: 1, numPages: 1, hasNextPage: false },
  stats: { active: 1, finished: 2, total: 3 },
  polls: polls.map(({ pollId }) => ({ pollId, slug: `poll-${pollId}` })),
  tags: []
};

// Final tallies sit under the week key and the active poll's tally under the minute key
const cacheEveryTally = () =>
  (cacheGet as Mock).mockImplementation(async (key, _network, expiry) => {
    const poll = polls.find(p => getPollTallyCacheKey(p.pollId) === key);
    if (!poll) return null;
    const cachedUnder = poll.pollId === 3 ? ONE_MINUTE_IN_MS : ONE_WEEK_IN_MS;
    return expiry === cachedUnder ? JSON.stringify({ numVoters: poll.pollId }) : null;
  });

async function allPollsWithTally() {
  const { req, res }: { req: NextApiRequest; res: NextApiResponse } = createMocks({
    method: 'GET',
    query: { network: 'mainnet', pageSize: '30' }
  });
  await handler(req, res);
  return res;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  (getPollsPaginated as Mock).mockResolvedValue(pollsResponse);
  (fetchSinglePoll as Mock).mockImplementation(async (_network, pollId) =>
    polls.find(p => p.pollId === pollId)
  );
  (cacheGet as Mock).mockResolvedValue(null);
  (fetchPollTally as Mock).mockImplementation(async poll => ({ numVoters: poll.pollId * 10 }));
  (getIndexerSyncedThrough as Mock).mockResolvedValue(Math.floor(NOW / 1000));
});

describe('/api/polling/all-polls-with-tally', () => {
  it('makes no indexer calls when every tally is cached', async () => {
    cacheEveryTally();

    const res = await allPollsWithTally();

    expect(res.statusCode).toBe(200);
    expect(res._getJSONData().polls).toEqual([
      { pollId: 1, slug: 'poll-1', tally: { numVoters: 1 } },
      { pollId: 2, slug: 'poll-2', tally: { numVoters: 2 } },
      { pollId: 3, slug: 'poll-3', tally: { numVoters: 3 } }
    ]);
    expect(fetchPollTally).not.toHaveBeenCalled();
    expect(getIndexerSyncedThrough).not.toHaveBeenCalled();
    expect(cacheSet).not.toHaveBeenCalled();
  });

  it('computes and caches only the tallies that are missing from the cache', async () => {
    cacheEveryTally();
    const cached = (cacheGet as Mock).getMockImplementation() as (...args: unknown[]) => Promise<unknown>;
    (cacheGet as Mock).mockImplementation(async (key, ...rest) =>
      key === getPollTallyCacheKey(3) ? null : cached(key, ...rest)
    );

    const res = await allPollsWithTally();

    expect(res._getJSONData().polls.map(p => p.tally)).toEqual([
      { numVoters: 1 },
      { numVoters: 2 },
      { numVoters: 30 }
    ]);
    expect(fetchPollTally).toHaveBeenCalledTimes(1);
    expect(cacheSet).toHaveBeenCalledTimes(1);
    expect(cacheSet).toHaveBeenCalledWith(
      getPollTallyCacheKey(3),
      JSON.stringify({ numVoters: 30 }),
      'mainnet',
      ONE_MINUTE_IN_MS
    );
  });

  it('keeps the response shape, the null tally on failure and the cache header', async () => {
    (fetchPollTally as Mock).mockImplementation(async poll => {
      if (poll.pollId === 2) throw new Error('indexer down');
      return { numVoters: poll.pollId * 10 };
    });

    const res = await allPollsWithTally();

    expect(res.statusCode).toBe(200);
    expect(res.getHeader('Cache-Control')).toBe('s-maxage=15, stale-while-revalidate');
    expect(res._getJSONData()).toEqual({
      paginationInfo: pollsResponse.paginationInfo,
      stats: pollsResponse.stats,
      polls: [
        { pollId: 1, slug: 'poll-1', tally: { numVoters: 10 } },
        { pollId: 2, slug: 'poll-2', tally: null },
        { pollId: 3, slug: 'poll-3', tally: { numVoters: 30 } }
      ],
      tags: []
    });
  });
});
