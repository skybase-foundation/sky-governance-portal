/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { isAddress } from 'viem';
import logger from 'lib/logger';
import { cacheGet, cacheSet } from 'modules/cache/cache';
import { ONE_DAY_IN_MS } from 'modules/app/constants/time';
import { voteDelegateFactoryAbi, voteDelegateFactoryAddress } from 'modules/contracts/generated';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { networkNameToChainId } from 'modules/web3/helpers/chain';
import { getPublicClient } from 'modules/web3/helpers/getPublicClient';

// `created[voteDelegate]` is only ever set by the factory and never unset, so a verified address stays
// verified forever. Only positive results are stored: a rejected address is checked again on every request.
export const verifiedVoteDelegatesCacheKey = 'verified-vote-delegates';
const VERIFIED_CACHE_EXPIRY_MS = 30 * ONE_DAY_IN_MS;

const verifiedInMemory: Record<string, Set<string>> = {};

async function getKnownVerified(network: SupportedNetworks): Promise<Set<string>> {
  const known = (verifiedInMemory[network] ??= new Set<string>());
  try {
    const cached = await cacheGet(verifiedVoteDelegatesCacheKey, network, VERIFIED_CACHE_EXPIRY_MS);
    if (cached) {
      for (const address of JSON.parse(cached)) {
        if (typeof address === 'string') known.add(address.toLowerCase());
      }
    }
  } catch (e) {
    logger.error('filterVerifiedVoteDelegates: could not read the verified cache', (e as Error).message);
  }
  return known;
}

/**
 * Drops the indexer rows whose vote delegate address was not created by the VoteDelegateFactory.
 *
 * The indexer is not trusted to say which contracts are delegates: users approve SKY to these addresses,
 * so each one is checked against `created(address)` on the factory, in a single multicall for the
 * addresses that are not already known to be verified.
 *
 * If the RPC call fails, the addresses that could not be checked are kept and the failure is logged:
 * the delegate modal runs the same check in the browser and refuses to prepare a transaction without it,
 * so the listing stays available while the RPC is down. Nothing unchecked is ever written to the cache.
 */
export async function filterVerifiedVoteDelegates<T>(
  network: SupportedNetworks,
  rows: T[],
  getVoteDelegateAddress: (row: T) => string | undefined | null
): Promise<T[]> {
  if (rows.length === 0) return rows;

  const addressOf = (row: T): string => (getVoteDelegateAddress(row) || '').toLowerCase();

  const known = verifiedInMemory[network] ?? new Set<string>();
  const isPending = (address: string) => isAddress(address) && !known.has(address);

  let pending = [...new Set(rows.map(addressOf).filter(isPending))];
  let verified = known;
  if (pending.length > 0) {
    verified = await getKnownVerified(network);
    pending = pending.filter(address => !verified.has(address));
  }

  const rejected = new Set<string>();
  const unchecked = new Set<string>();

  if (pending.length > 0) {
    const chainId = networkNameToChainId(network);
    try {
      const results = await getPublicClient(chainId).multicall({
        contracts: pending.map(address => ({
          address: voteDelegateFactoryAddress[chainId] as `0x${string}`,
          abi: voteDelegateFactoryAbi,
          functionName: 'created' as const,
          args: [address as `0x${string}`] as const
        }))
      });

      let newlyVerified = false;
      results.forEach((result, i) => {
        if (result.status !== 'success') {
          unchecked.add(pending[i]);
        } else if ((result.result as bigint) > 0n) {
          verified.add(pending[i]);
          newlyVerified = true;
        } else {
          rejected.add(pending[i]);
        }
      });

      if (newlyVerified) {
        cacheSet(
          verifiedVoteDelegatesCacheKey,
          JSON.stringify([...verified]),
          network,
          VERIFIED_CACHE_EXPIRY_MS
        );
      }
    } catch (e) {
      pending.forEach(address => unchecked.add(address));
      logger.error(
        `filterVerifiedVoteDelegates: factory check failed on ${network}, serving ${pending.length} unchecked delegate addresses`,
        (e as Error).message
      );
    }

    if (rejected.size > 0) {
      logger.error(
        `filterVerifiedVoteDelegates: dropped ${rejected.size} indexer rows on ${network} that the VoteDelegateFactory did not create`,
        [...rejected].join(', ')
      );
    }
  }

  return rows.filter(row => {
    const address = addressOf(row);
    return verified.has(address) || unchecked.has(address);
  });
}

// Only for tests: forget the addresses verified by this process
export function resetVerifiedVoteDelegates(): void {
  Object.keys(verifiedInMemory).forEach(network => delete verifiedInMemory[network]);
}
