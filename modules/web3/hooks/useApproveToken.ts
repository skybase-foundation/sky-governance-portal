/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { TokenName } from '../types/tokens';
import { useChainId } from 'wagmi';
import { useWriteContractFlow } from './useWriteContractFlow';
import { tokenNameToConfig } from '../helpers/tokenNameToConfig';
import { WriteHook, WriteHookParams } from '../types/hooks';

// Approves a spender for an exact amount of a token, instead of the unlimited allowance of useApproveUnlimitedToken
export const useApproveToken = ({
  name,
  addressToApprove,
  amount,
  gas,
  enabled: paramEnabled = true,
  onSuccess,
  onError,
  onStart
}: WriteHookParams & {
  name: TokenName;
  addressToApprove: string;
  amount: bigint;
}): WriteHook => {
  const chainId = useChainId();
  const tokenConfig = tokenNameToConfig(name);

  return useWriteContractFlow({
    address: tokenConfig?.address[chainId],
    abi: tokenConfig?.abi,
    functionName: 'approve',
    args: [addressToApprove as `0x${string}`, amount],
    chainId,
    enabled: paramEnabled,
    gas,
    onSuccess,
    onError,
    onStart
  });
};
