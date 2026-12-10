/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { getAddress, isAddress } from 'viem';
import logger from 'lib/logger';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { SpellData } from '../types';
import { analyzeSpell } from './analyzeSpell';
import { getGithubExecutives } from './fetchExecutives';

export type CustomSpell = {
  // Checksummed address
  spellAddress: string;
  // null when the address does not answer as a spell
  spellDetails: SpellData | null;
  // Title of the published executive proposal this address belongs to, if any
  publishedTitle: string | null;
  // false when the published list could not be read, so a missing title says nothing
  publishedListChecked: boolean;
};

// The checksum of a mixed-case address is there to catch a mistyped or altered character, so
// it has to hold. Only an address written in a single case, which carries no checksum, is
// accepted without one.
function isAcceptableAddress(address: string): boolean {
  if (!isAddress(address, { strict: false })) return false;

  const hex = address.slice(2);
  return hex === hex.toLowerCase() || hex === hex.toUpperCase() || isAddress(address);
}

// Resolves the address of the custom spell page. The address comes straight from the URL and
// ends up as the target of the vote, so anything that is not an address is rejected (null).
export async function fetchCustomSpell(
  addressParam: unknown,
  network: SupportedNetworks
): Promise<CustomSpell | null> {
  if (typeof addressParam !== 'string' || !isAcceptableAddress(addressParam)) {
    return null;
  }

  const spellAddress = getAddress(addressParam);

  const [data, published] = await Promise.all([
    analyzeSpell(spellAddress, network),
    // getGithubExecutives answers with an empty list when it cannot read the index, and only
    // keeps the most recent proposals
    getGithubExecutives(network).catch(err => {
      logger.error('fetchCustomSpell: could not fetch the published executives', err);
      return [];
    })
  ]);

  return {
    spellAddress,
    spellDetails: data && data.executiveHash === undefined ? null : data,
    publishedTitle:
      published.find(proposal => proposal.address?.toLowerCase() === spellAddress.toLowerCase())?.title ||
      null,
    publishedListChecked: published.length > 0
  };
}
