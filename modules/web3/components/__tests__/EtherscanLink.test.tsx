/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { render, screen } from '@testing-library/react';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { describe, expect, test } from 'vitest';
import EtherscanLink from '../EtherscanLink';

const ADDRESS = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';

describe('Etherscan link', () => {
  test('shortens the address by default', () => {
    render(<EtherscanLink hash={ADDRESS} type="address" network={SupportedNetworks.MAINNET} showAddress />);

    expect(screen.getByText('0x5aAeb...eAed')).toBeInTheDocument();
    expect(screen.queryByText(ADDRESS)).not.toBeInTheDocument();
  });

  test('shows the whole checksummed address when asked to', () => {
    render(
      <EtherscanLink
        hash={ADDRESS.toLowerCase()}
        type="address"
        network={SupportedNetworks.MAINNET}
        showAddress
        showFullAddress
      />
    );

    expect(screen.getByText(ADDRESS)).toBeInTheDocument();
  });
});
