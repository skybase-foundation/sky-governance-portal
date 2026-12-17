/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useReadContracts } from 'wagmi';
import { voteDelegateFactoryAddress } from 'modules/contracts/generated';
import { useIsValidVoteDelegate } from '../useIsValidVoteDelegate';

vi.mock('wagmi', () => ({ useChainId: () => 1, useReadContracts: vi.fn() }));

const VOTE_DELEGATE = '0x00000000000000000000000000000000000000Aa';
const OWNER = '0x00000000000000000000000000000000000000bb';
const OTHER = '0x00000000000000000000000000000000000000cc';

const read = (result: { data?: unknown; isLoading?: boolean; error?: Error }) =>
  (useReadContracts as Mock).mockReturnValue({
    data: undefined,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    ...result
  });

describe('useIsValidVoteDelegate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks the factory whether it created the contract and who it belongs to', () => {
    read({ data: [1n, VOTE_DELEGATE] });

    renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER));

    const params = (useReadContracts as Mock).mock.calls[0][0];
    expect(params.allowFailure).toBe(false);
    expect(params.query.enabled).toBe(true);
    expect(params.contracts).toMatchObject([
      { address: voteDelegateFactoryAddress[1], functionName: 'created', args: [VOTE_DELEGATE] },
      { address: voteDelegateFactoryAddress[1], functionName: 'delegates', args: [OWNER] }
    ]);
  });

  it('is valid when the factory created the contract for that owner', () => {
    read({ data: [1n, VOTE_DELEGATE.toLowerCase()] });
    const { result } = renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER));
    expect(result.current.data).toBe(true);
  });

  it('is invalid when the factory did not create the contract', () => {
    read({ data: [0n, VOTE_DELEGATE] });
    const { result } = renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER));
    expect(result.current.data).toBe(false);
  });

  it('is invalid when the owner has a different delegate contract', () => {
    read({ data: [1n, OTHER] });
    const { result } = renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER));
    expect(result.current.data).toBe(false);
  });

  it('is invalid without reading when an address is malformed', () => {
    read({});
    const { result } = renderHook(() => useIsValidVoteDelegate('0x1234', OWNER));
    expect(result.current.data).toBe(false);
    expect((useReadContracts as Mock).mock.calls[0][0].query.enabled).toBe(false);
  });

  it('is undecided while loading and when the read fails', () => {
    read({ isLoading: true });
    expect(renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER)).result.current).toMatchObject({
      data: undefined,
      loading: true
    });

    const error = new Error('rpc unavailable');
    read({ error });
    expect(renderHook(() => useIsValidVoteDelegate(VOTE_DELEGATE, OWNER)).result.current).toMatchObject({
      data: undefined,
      loading: false,
      error
    });
  });
});
