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
};

// Resolves the address of the custom spell page. The address comes straight from the URL and
// ends up as the target of the vote, so anything that is not an address is rejected (null).
export async function fetchCustomSpell(
  addressParam: unknown,
  network: SupportedNetworks
): Promise<CustomSpell | null> {
  if (typeof addressParam !== 'string' || !isAddress(addressParam, { strict: false })) {
    return null;
  }

  const spellAddress = getAddress(addressParam);

  const [data, publishedTitle] = await Promise.all([
    analyzeSpell(spellAddress, network),
    getGithubExecutives(network)
      .then(
        proposals =>
          proposals.find(proposal => proposal.address?.toLowerCase() === spellAddress.toLowerCase())?.title ??
          null
      )
      .catch(err => {
        // Without the list the address cannot be confirmed, so it is treated as unpublished
        logger.error('fetchCustomSpell: could not fetch the published executives', err);
        return null;
      })
  ]);

  return {
    spellAddress,
    spellDetails: data && data.executiveHash === undefined ? null : data,
    publishedTitle
  };
}
