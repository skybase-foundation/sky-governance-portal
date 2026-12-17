/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { getPublicClient } from 'modules/web3/helpers/getPublicClient';
import { voteDelegateFactoryAddress } from 'modules/contracts/generated';
import { fetchAllDelegates } from '../fetchAllDelegates';
import { fetchChainDelegates } from '../fetchChainDelegates';
import { filterVerifiedVoteDelegates, resetVerifiedVoteDelegates } from '../filterVerifiedVoteDelegates';

vi.mock('modules/web3/helpers/getPublicClient', () => ({ getPublicClient: vi.fn() }));
vi.mock('modules/cache/cache', () => ({ cacheGet: vi.fn(), cacheSet: vi.fn() }));
vi.mock('../fetchAllDelegates', () => ({ fetchAllDelegates: vi.fn() }));

const REAL_A = '0x00000000000000000000000000000000000000Aa';
const REAL_B = '0x00000000000000000000000000000000000000bb';
const FAKE = '0x00000000000000000000000000000000000000cc';

const created = { status: 'success', result: 1n };
const notCreated = { status: 'success', result: 0n };

const multicall = vi.fn();
const rows = (...addresses: string[]) => addresses.map(address => ({ address }));
const filter = (addresses: string[]) =>
  filterVerifiedVoteDelegates(SupportedNetworks.MAINNET, rows(...addresses), row => row.address);

describe('filterVerifiedVoteDelegates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetVerifiedVoteDelegates();
    (getPublicClient as Mock).mockReturnValue({ multicall });
    (cacheGet as Mock).mockResolvedValue(null);
  });

  it('drops a row the factory did not create and keeps the ones it did', async () => {
    multicall.mockResolvedValue([created, notCreated, created]);

    const result = await filter([REAL_A, FAKE, REAL_B]);

    expect(result).toEqual(rows(REAL_A, REAL_B));
    expect(multicall).toHaveBeenCalledTimes(1);
    const { contracts } = multicall.mock.calls[0][0];
    expect(contracts).toHaveLength(3);
    expect(contracts[1]).toMatchObject({
      address: voteDelegateFactoryAddress[1],
      functionName: 'created',
      args: [FAKE.toLowerCase()]
    });
  });

  it('drops rows without a well formed address without asking the chain', async () => {
    const result = await filterVerifiedVoteDelegates(
      SupportedNetworks.MAINNET,
      [{ address: 'not-an-address' }, { address: undefined }],
      row => row.address
    );

    expect(result).toEqual([]);
    expect(multicall).not.toHaveBeenCalled();
  });

  it('remembers verified addresses but checks a rejected one again', async () => {
    multicall.mockResolvedValueOnce([created, notCreated]);
    await filter([REAL_A, FAKE]);

    multicall.mockResolvedValueOnce([notCreated]);
    const result = await filter([REAL_A, FAKE]);

    expect(result).toEqual(rows(REAL_A));
    expect(multicall).toHaveBeenCalledTimes(2);
    expect(multicall.mock.calls[1][0].contracts.map(c => c.args[0])).toEqual([FAKE.toLowerCase()]);
  });

  it('caches only the verified addresses', async () => {
    multicall.mockResolvedValue([created, notCreated]);

    await filter([REAL_A, FAKE]);

    expect(cacheSet).toHaveBeenCalledTimes(1);
    expect(JSON.parse((cacheSet as Mock).mock.calls[0][1])).toEqual([REAL_A.toLowerCase()]);
  });

  it('skips the chain for addresses already in the shared cache', async () => {
    (cacheGet as Mock).mockResolvedValue(JSON.stringify([REAL_A.toLowerCase(), REAL_B.toLowerCase()]));

    const result = await filter([REAL_A, REAL_B]);

    expect(result).toEqual(rows(REAL_A, REAL_B));
    expect(multicall).not.toHaveBeenCalled();
  });

  it('keeps unchecked rows when the RPC fails, but never caches them as verified', async () => {
    multicall.mockRejectedValueOnce(new Error('rpc unavailable'));

    const result = await filter([REAL_A, FAKE]);

    expect(result).toEqual(rows(REAL_A, FAKE));
    expect(cacheSet).not.toHaveBeenCalled();

    // The next request asks the chain again and the fake row is dropped
    multicall.mockResolvedValueOnce([created, notCreated]);
    expect(await filter([REAL_A, FAKE])).toEqual(rows(REAL_A));
  });
});

describe('fetchChainDelegates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetVerifiedVoteDelegates();
    (getPublicClient as Mock).mockReturnValue({ multicall });
    (cacheGet as Mock).mockResolvedValue(null);
  });

  it('does not return an indexer row whose contract the factory did not create', async () => {
    (fetchAllDelegates as Mock).mockResolvedValue([
      { id: '1-a', address: REAL_A, ownerAddress: '0x01', totalDelegated: '0' },
      { id: '1-c', address: FAKE, ownerAddress: '0x02', totalDelegated: '0' }
    ]);
    multicall.mockResolvedValue([created, notCreated]);

    const delegates = await fetchChainDelegates(SupportedNetworks.MAINNET);

    expect(delegates.map(d => d.voteDelegateAddress)).toEqual([REAL_A]);
  });
});
