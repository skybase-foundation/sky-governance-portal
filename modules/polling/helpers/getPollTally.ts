/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedNetworks } from 'modules/web3/constants/networks';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { fetchPollTally } from 'modules/polling/api/fetchPollTally';
import { Poll, PollTally } from 'modules/polling/types';
import { getPollTallyCacheKey } from 'modules/cache/constants/cache-keys';
import { pollHasEnded } from './utils';
import { ONE_WEEK_IN_MS, ONE_MINUTE_IN_MS } from 'modules/app/constants/time';
import { getIndexerSyncedThrough } from 'modules/gql/getIndexerSyncedThrough';

// Final tallies are cached for a week and the rest for a minute. The cache gives the two expiries different
// keys (only keys that expire within a day carry a date suffix), so a lookup has to check both.
export async function getCachedPollTally(
  pollId: number,
  network: SupportedNetworks
): Promise<PollTally | null> {
  const cacheKey = getPollTallyCacheKey(pollId);
  const cachedTally =
    (await cacheGet(cacheKey, network, ONE_WEEK_IN_MS)) ||
    (await cacheGet(cacheKey, network, ONE_MINUTE_IN_MS));

  return cachedTally ? JSON.parse(cachedTally) : null;
}

// Computes the tally from the indexer and caches it. Callers should look for a cached tally first.
export async function computePollTally(poll: Poll, network: SupportedNetworks): Promise<PollTally> {
  // Read indexer progress before the tally data, so the data is at least as fresh as the progress we check.
  // An ended poll's tally is only cached as final once the indexer has processed every block up to the end.
  const pollEndUnix = new Date(poll.endDate).getTime() / 1000;
  const isFinal = pollHasEnded(poll) && (await getIndexerSyncedThrough(network)) > pollEndUnix;

  const tally: PollTally = await fetchPollTally(poll, network);

  const cacheKey = getPollTallyCacheKey(poll.pollId);
  cacheSet(cacheKey, JSON.stringify(tally), network, isFinal ? ONE_WEEK_IN_MS : ONE_MINUTE_IN_MS);

  return tally;
}

// Returns the cached tally when there is one, and only reaches the indexer on a cache miss.
export async function getPollTally(poll: Poll, network: SupportedNetworks): Promise<PollTally> {
  return (await getCachedPollTally(poll.pollId, network)) ?? (await computePollTally(poll, network));
}
