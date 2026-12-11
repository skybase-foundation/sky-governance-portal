/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { ExternalLink } from 'modules/app/components/ExternalLink';
import { Box, Text, ThemeUIStyleObject } from 'theme-ui';
import { CHAIN_INFO, SupportedNetworks } from '../constants/networks';
import { getBlockExplorerName, networkNameToChainId } from '../helpers/chain';
import { getEtherscanLink } from '../helpers/getEtherscanLink';
import Icon from 'modules/app/components/Icon';
import { formatAddress } from 'lib/utils';
import React from 'react';
import { getAddress, isAddress } from 'viem';

export default function EtherscanLink({
  network,
  hash,
  type,
  showAddress = false,
  showFullAddress = false,
  showBlockExplorerName = true,
  prefix = 'View on ',
  suffix = '',
  styles
}: {
  network: SupportedNetworks;
  hash: string;
  type: 'transaction' | 'address';
  showAddress?: boolean;
  // Shows the whole checksummed address instead of the shortened one. Use it wherever the
  // address identifies what the user is about to sign: the shortened form can be matched by
  // a look-alike address.
  showFullAddress?: boolean;
  showBlockExplorerName?: boolean;
  prefix?: string;
  suffix?: string;
  styles?: ThemeUIStyleObject;
}): React.ReactElement {
  const blockExplorerName = getBlockExplorerName(network);
  const chainId = networkNameToChainId(network);
  const isGasless = CHAIN_INFO[chainId]?.type === 'gasless';

  return (
    <Box sx={{ color: 'accentBlue' }}>
      <ExternalLink href={getEtherscanLink(network, hash, type)} title={`View on ${blockExplorerName}`}>
        <Text
          sx={{ color: 'inherit', display: 'flex', alignItems: 'center', width: '100%', ...(styles || {}) }}
        >
          {showAddress && !showFullAddress && formatAddress(hash)}
          {showAddress && showFullAddress && (
            <Text as="span" sx={{ wordBreak: 'break-all' }}>
              {isAddress(hash, { strict: false }) ? getAddress(hash) : hash}
            </Text>
          )}
          {!showAddress && (
            <React.Fragment>
              {isGasless && <Icon name="lightningBolt" color="primary" sx={{ size: 3, mr: 1 }} />}
              {prefix}
              {showBlockExplorerName ? blockExplorerName : ''}
              {suffix}
            </React.Fragment>
          )}
          <Icon name="arrowTopRight" sx={{ size: 2, ml: 1 }} color="inherit" />
        </Text>
      </ExternalLink>
    </Box>
  );
}
