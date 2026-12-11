/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Box, Text } from 'theme-ui';
import { getAddress, isAddress } from 'viem';
import { ExternalLink } from 'modules/app/components/ExternalLink';
import { useNetwork } from 'modules/app/hooks/useNetwork';
import { getEtherscanLink } from 'modules/web3/helpers/getEtherscanLink';
import { getBlockExplorerName } from 'modules/web3/helpers/chain';

type Props = {
  name: string;
  address: string;
};

// Shows who is about to receive the SKY: the delegate's name and the full, checksummed address of its
// contract, so it can be compared with what the wallet displays before signing.
export const DelegateContractDetails = ({ name, address }: Props): JSX.Element => {
  const network = useNetwork();
  const checksummed = isAddress(address, { strict: false }) ? getAddress(address) : address;

  return (
    <Box
      sx={{
        mt: 3,
        p: 3,
        border: '1px solid',
        borderColor: 'secondaryMuted',
        borderRadius: 'small',
        textAlign: 'left'
      }}
    >
      <Text as="p" variant="caps" sx={{ color: 'secondaryEmphasis', fontSize: 1 }}>
        Delegate
      </Text>
      <Text as="p" sx={{ fontWeight: 'semiBold' }} data-testid="delegate-contract-name">
        {name}
      </Text>
      <Text as="p" variant="caps" sx={{ color: 'secondaryEmphasis', fontSize: 1, mt: 2 }}>
        Delegate contract address
      </Text>
      <ExternalLink
        href={getEtherscanLink(network, checksummed, 'address')}
        title={`View on ${getBlockExplorerName(network)}`}
      >
        <Text
          as="p"
          sx={{ fontFamily: 'monospace', fontSize: 2, wordBreak: 'break-all', color: 'accentBlue' }}
          data-testid="delegate-contract-address"
        >
          {checksummed}
        </Text>
      </ExternalLink>
    </Box>
  );
};
