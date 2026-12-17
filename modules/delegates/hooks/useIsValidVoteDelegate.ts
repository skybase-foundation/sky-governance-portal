/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { isAddress } from 'viem';
import { useChainId, useReadContracts } from 'wagmi';
import { voteDelegateFactoryAbi, voteDelegateFactoryAddress } from 'modules/contracts/generated';

type IsValidVoteDelegateResponse = {
  // true only once the factory has confirmed the contract; false when it has denied it or the input is malformed
  data?: boolean;
  loading: boolean;
  error: Error | null;
  mutate: () => void;
};

// Checks on-chain that a vote delegate contract was created by the VoteDelegateFactory for the given owner.
// The addresses come from the indexer, so nothing should be approved or locked into the contract until this
// returns true. A failed read leaves `data` undefined: callers must treat anything but `true` as unverified.
export const useIsValidVoteDelegate = (
  voteDelegateAddress?: string,
  ownerAddress?: string
): IsValidVoteDelegateResponse => {
  const chainId = useChainId();

  // Not strict: the indexer does not always return checksummed addresses
  const wellFormed =
    !!voteDelegateAddress &&
    !!ownerAddress &&
    isAddress(voteDelegateAddress, { strict: false }) &&
    isAddress(ownerAddress, { strict: false });

  const factory = {
    address: voteDelegateFactoryAddress[chainId],
    abi: voteDelegateFactoryAbi,
    chainId
  } as const;

  const { data, isLoading, error, refetch } = useReadContracts({
    allowFailure: false,
    contracts: [
      { ...factory, functionName: 'created', args: [voteDelegateAddress as `0x${string}`] },
      { ...factory, functionName: 'delegates', args: [ownerAddress as `0x${string}`] }
    ],
    scopeKey: `${voteDelegateAddress}/${ownerAddress}/is-valid-vote-delegate`,
    query: {
      enabled: wellFormed
    }
  });

  const isValid = !wellFormed
    ? false
    : data
    ? data[0] > 0n && data[1].toLowerCase() === (voteDelegateAddress as string).toLowerCase()
    : undefined;

  return {
    data: isValid,
    loading: wellFormed && isLoading,
    error,
    mutate: () => {
      refetch();
    }
  };
};
