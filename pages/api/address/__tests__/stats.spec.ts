/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/
import { createMocks } from 'node-mocks-http';
import type { NextApiRequest, NextApiResponse } from 'next';
import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import statsHandler, { MAX_ADDRESSES } from '../stats';
import { fetchAddressPollVoteHistory } from 'modules/polling/api/fetchAddressPollVoteHistory';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { getAddressStatsCacheKey } from 'modules/cache/constants/cache-keys';
import { resolveENS } from 'modules/web3/helpers/ens';

vi.mock('modules/polling/api/fetchAddressPollVoteHistory');
vi.mock('modules/cache/cache');
vi.mock('modules/web3/helpers/ens');

// A is checksummed (mixed case), so A and A.toLowerCase() are two spellings of one address
const A = '0x00000000000000000000000000000000000000AA';
const B = '0x00000000000000000000000000000000000000bb';
const C = '0x00000000000000000000000000000000000000cc';
const D = '0x00000000000000000000000000000000000000dd';

async function stats(address?: string | string[]) {
  const { req, res }: { req: NextApiRequest; res: NextApiResponse } = createMocks({
    method: 'GET',
    query: { network: 'mainnet', ...(address === undefined ? {} : { address }) }
  });
  await statsHandler(req, res);
  return res as NextApiResponse & { _getJSONData: () => any };
}

function expectNoWork() {
  expect(resolveENS).not.toHaveBeenCalled();
  expect(cacheGet).not.toHaveBeenCalled();
  expect(cacheSet).not.toHaveBeenCalled();
  expect(fetchAddressPollVoteHistory).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  (cacheGet as Mock).mockResolvedValue(null);
  (fetchAddressPollVoteHistory as Mock).mockImplementation(async (voter: string) => [
    { voter, pollId: 1, blockTimestamp: voter.slice(-2) }
  ]);
});

describe('/api/address/stats', () => {
  it('rejects more than the maximum number of addresses without doing any work', async () => {
    const res = await stats([A, B, C, D]);

    expect(MAX_ADDRESSES).toBe(3);
    expect(res.statusCode).toBe(400);
    expectNoWork();
  });

  it('applies the cap to the raw list, so repeating one address does not get around it', async () => {
    const res = await stats([A, A, A, 'vitalik.eth']);

    expect(res.statusCode).toBe(400);
    expectNoWork();
  });

  it.each([
    ['a missing address', undefined],
    ['an empty address', ''],
    ['an empty list', []]
  ])('rejects %s', async (_, address) => {
    const res = await stats(address as string | string[] | undefined);

    expect(res.statusCode).toBe(400);
    expectNoWork();
  });

  it('rejects an invalid address before reading the cache or the indexer', async () => {
    const res = await stats([A, 'not-an-address']);

    expect(res.statusCode).toBe(400);
    expect(cacheGet).not.toHaveBeenCalled();
    expect(fetchAddressPollVoteHistory).not.toHaveBeenCalled();
  });

  it('looks up each distinct address once when the list has duplicates', async () => {
    const res = await stats([A, A.toLowerCase(), A]);

    expect(res.statusCode).toBe(200);
    expect(fetchAddressPollVoteHistory).toHaveBeenCalledTimes(1);
    expect(fetchAddressPollVoteHistory).toHaveBeenCalledWith(A.toLowerCase(), 'mainnet');
    expect(res._getJSONData().pollVoteHistory).toHaveLength(1);
  });

  it('resolves a repeated ENS name once and merges it with the address it resolves to', async () => {
    (resolveENS as Mock).mockResolvedValue(A);

    const res = await stats(['name.eth', 'name.eth', A]);

    expect(res.statusCode).toBe(200);
    expect(resolveENS).toHaveBeenCalledTimes(1);
    expect(fetchAddressPollVoteHistory).toHaveBeenCalledTimes(1);
    expect(cacheGet).toHaveBeenCalledWith(`address-stats-${A.toLowerCase()}`, 'mainnet');
  });

  it('uses the same cache key and returns the same response regardless of order, case or repeats', async () => {
    const first = await stats([A, B]);
    const second = await stats([B, A.toLowerCase(), B]);

    const expectedKey = `address-stats-${A.toLowerCase()}-${B.toLowerCase()}`;
    expect((cacheGet as Mock).mock.calls.map(call => call[0])).toEqual([expectedKey, expectedKey]);
    expect((cacheSet as Mock).mock.calls.map(call => call[0])).toEqual([expectedKey, expectedKey]);
    expect(second._getJSONData()).toEqual(first._getJSONData());
    expect(first._getJSONData().lastVote.voter).toBe(B);
  });

  it('serves a cached response without querying the indexer', async () => {
    const cached = { pollVoteHistory: [], lastVote: undefined };
    (cacheGet as Mock).mockResolvedValue(JSON.stringify(cached));

    const res = await stats(A);

    expect(res.statusCode).toBe(200);
    expect(res._getJSONData()).toEqual({ pollVoteHistory: [] });
    expect(fetchAddressPollVoteHistory).not.toHaveBeenCalled();
  });
});

describe('getAddressStatsCacheKey', () => {
  it('keeps the existing key for a single address', () => {
    const key = `address-stats-${A.toLowerCase()}`;

    expect(getAddressStatsCacheKey(A)).toBe(key);
    expect(getAddressStatsCacheKey([A])).toBe(key);
  });

  it('is identical for reordered, repeated and mixed-case input', () => {
    const key = `address-stats-${A.toLowerCase()}-${B.toLowerCase()}-${C.toLowerCase()}`;

    expect(getAddressStatsCacheKey([A, B, C])).toBe(key);
    expect(getAddressStatsCacheKey([C, A, B])).toBe(key);
    expect(getAddressStatsCacheKey([B.toUpperCase(), C, A, A.toLowerCase(), B])).toBe(key);
  });
});
