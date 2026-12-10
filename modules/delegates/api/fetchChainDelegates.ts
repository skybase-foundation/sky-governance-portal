/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedNetworks } from 'modules/web3/constants/networks';
import { DelegateContractInformation } from '../types';
import { fetchAllDelegates } from './fetchAllDelegates';
import { networkNameToChainId } from 'modules/web3/helpers/chain';
import { formatEther } from 'viem';
import { filterVerifiedVoteDelegates } from './filterVerifiedVoteDelegates';

export async function fetchChainDelegates(
  network: SupportedNetworks
): Promise<DelegateContractInformation[]> {
  const chainId = networkNameToChainId(network);
  // The indexer rows are only trusted once the factory confirms it created each contract
  const delegates: any = await filterVerifiedVoteDelegates(
    network,
    await fetchAllDelegates(chainId),
    d => d.address
  );

  return delegates.map(d => {
    // Ensure blockTimestamp is a valid number
    const blockTimestamp = d.blockTimestamp ? Number(d.blockTimestamp) : 0;
    // Use the totalDelegated field from subgraph instead of manually calculating
    const totalDelegated = d.totalDelegated || '0';
    return {
      blockTimestamp,
      address: d.ownerAddress,
      voteDelegateAddress: d.address,
      skyDelegated: formatEther(BigInt(totalDelegated)),
      lastVoteDate: d.voter?.lastVotedTimestamp ? Number(d.voter.lastVotedTimestamp) : null
    };
  });
}
