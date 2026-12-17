/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedChain } from '../types/chain';
import { SupportedChainId } from './chainID';

import { INDEXER_URL } from 'modules/gql/gql.constants';

export enum SupportedConnectors {
  GNOSIS_SAFE = 'Gnosis Safe'
}

export enum SupportedNetworks {
  MAINNET = 'mainnet',
  ARBITRUMTESTNET = 'sepolia',
  ARBITRUM = 'arbitrum',
  TENDERLY = 'tenderly'
}

type ChainInfo = {
  [key in SupportedChainId]: SupportedChain;
};

const TENDERLY_CONTAINER_ID = 'da404f7a-d40d-4c75-928f-308835f9e0e3';

// Constants for API URLs
export const URL_BA_LABS_API_MAINNET = 'https://info-sky.blockanalitica.com/api/v1';

//todo: change name to SUPPORTED_CHAIN_INFO
export const CHAIN_INFO: ChainInfo = {
  [SupportedChainId.MAINNET]: {
    blockExplorerUrl: 'etherscan.io',
    blockExplorerName: 'Etherscan',
    chainId: SupportedChainId.MAINNET,
    label: 'Mainnet',
    type: 'normal',
    network: SupportedNetworks.MAINNET,
    subgraphUrl: INDEXER_URL,
    showInProduction: true
  },
  [SupportedChainId.ARBITRUMTESTNET]: {
    blockExplorerUrl: 'sepolia.arbiscan.io',
    blockExplorerName: 'Arbiscan',
    chainId: SupportedChainId.ARBITRUMTESTNET,
    label: 'ArbitrumTestnet',
    type: 'gasless',
    network: SupportedNetworks.ARBITRUMTESTNET,
    subgraphUrl: INDEXER_URL,
    showInProduction: false
  },
  [SupportedChainId.ARBITRUM]: {
    blockExplorerUrl: 'arbiscan.io',
    blockExplorerName: 'Arbiscan',
    chainId: SupportedChainId.ARBITRUM,
    label: 'Arbitrum',
    type: 'gasless',
    network: SupportedNetworks.ARBITRUM,
    subgraphUrl: INDEXER_URL,
    showInProduction: false
  },
  [SupportedChainId.TENDERLY]: {
    blockExplorerUrl: `dashboard.tenderly.co/pullup-labs/endgame-0/testnet/${TENDERLY_CONTAINER_ID}`,
    blockExplorerName: 'Etherscan',
    chainId: SupportedChainId.TENDERLY,
    label: 'Tenderly',
    type: 'normal',
    network: SupportedNetworks.TENDERLY,
    subgraphUrl: INDEXER_URL,
    showInProduction: false
  }
};

export const DEFAULT_NETWORK = CHAIN_INFO[SupportedChainId.MAINNET];
