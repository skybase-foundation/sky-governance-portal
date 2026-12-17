/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { useState } from 'react';
import { Button, Flex, Text, Box, Link, ButtonProps } from 'theme-ui';
import { DialogOverlay, DialogContent } from 'modules/app/components/Dialog';

import Stack from 'modules/app/components/layout/layouts/Stack';
import { SkyTokenInput } from './SkyTokenInput';
import TxIndicators from 'modules/app/components/TxIndicators';
import { BoxWithClose } from 'modules/app/components/BoxWithClose';
import { useApproveToken } from 'modules/web3/hooks/useApproveToken';
import { useAccount } from 'modules/app/hooks/useAccount';
import { useTokenAllowance } from 'modules/web3/hooks/useTokenAllowance';
import { useLockSky } from '../hooks/useLockSky';
import { Tokens } from 'modules/web3/constants/tokens';
import { useChainId } from 'wagmi';
import { formatEther } from 'viem';
import { chiefAddress } from 'modules/contracts/generated';
import { TxStatus } from 'modules/web3/constants/transaction';
import { useSkyBalance } from '../hooks/useSkyBalance';

const ModalContent = ({
  close,
  mutateLockedSky
}: {
  close: () => void;
  mutateLockedSky?: () => void;
}): React.ReactElement => {
  const [skyToDeposit, setSkyToDeposit] = useState(0n);
  const [txStatus, setTxStatus] = useState<TxStatus>(TxStatus.IDLE);

  const { account } = useAccount();
  const chainId = useChainId();
  const { data: skyBalance } = useSkyBalance(account);

  const { allowance: chiefAllowance, mutate: mutateTokenAllowance } = useTokenAllowance(
    Tokens.SKY,
    0n,
    account,
    chiefAddress[chainId]
  );

  // Chief.lock pulls exactly the locked amount, so only that amount is approved
  const hasAllowance = chiefAllowance !== undefined && skyToDeposit > 0n && chiefAllowance >= skyToDeposit;
  const needsApproval = chiefAllowance !== undefined && skyToDeposit > 0n && chiefAllowance < skyToDeposit;

  const approve = useApproveToken({
    name: Tokens.SKY,
    addressToApprove: chiefAddress[chainId],
    amount: skyToDeposit,
    onStart: () => {
      setTxStatus(TxStatus.LOADING);
    },
    onSuccess: async () => {
      // Read the new allowance before leaving the pending screen, so the approve button is not shown again
      await mutateTokenAllowance();
      // Once the approval is successful, return to tx idle so we can lock
      setTxStatus(TxStatus.IDLE);
      lock.retryPrepare();
    },
    onError: () => {
      setTxStatus(TxStatus.ERROR);
    },
    enabled: needsApproval
  });

  const lock = useLockSky({
    skyToDeposit,
    onStart: () => {
      setTxStatus(TxStatus.LOADING);
    },
    onSuccess: () => {
      setTxStatus(TxStatus.SUCCESS);
      mutateLockedSky?.();
      mutateTokenAllowance();
    },
    onError: () => {
      setTxStatus(TxStatus.ERROR);
    },
    enabled: hasAllowance
  });

  return (
    <BoxWithClose close={close}>
      <Box>
        {txStatus !== TxStatus.IDLE && (
          <Stack sx={{ textAlign: 'center' }}>
            <Text as="p" variant="microHeading">
              {txStatus === TxStatus.LOADING
                ? 'Transaction Pending'
                : txStatus === TxStatus.SUCCESS
                ? 'Transaction Successful'
                : txStatus === TxStatus.ERROR
                ? 'Transaction Error'
                : 'Confirm Transaction'}
            </Text>

            <Flex sx={{ justifyContent: 'center' }}>
              {txStatus === TxStatus.SUCCESS ? (
                <TxIndicators.Success sx={{ width: 6 }} />
              ) : txStatus === TxStatus.ERROR ? (
                <TxIndicators.Failed sx={{ width: 6 }} />
              ) : (
                <TxIndicators.Pending sx={{ width: 6 }} />
              )}
            </Flex>

            {txStatus === TxStatus.SUCCESS && (
              <Button variant="outline" onClick={close} sx={{ mt: 3 }}>
                Close
              </Button>
            )}

            {txStatus === TxStatus.INITIALIZED && (
              <Box>
                <Text sx={{ color: 'secondaryEmphasis', fontSize: 3 }}>
                  Please use your wallet to confirm this transaction.
                </Text>
                <Text
                  as="p"
                  sx={{ color: 'secondary', cursor: 'pointer', fontSize: 2, mt: 2 }}
                  onClick={() => setTxStatus(TxStatus.IDLE)}
                >
                  Cancel
                </Text>
              </Box>
            )}
          </Stack>
        )}
        {txStatus === TxStatus.IDLE && (
          <Stack gap={2}>
            <Box sx={{ textAlign: 'center' }}>
              <Text as="p" variant="microHeading">
                Deposit into voting contract
              </Text>
              <Text as="p" sx={{ color: 'secondaryEmphasis', fontSize: 3, mt: 3 }}>
                {needsApproval
                  ? `Approve the voting contract to transfer exactly ${formatEther(
                      skyToDeposit
                    )} SKY from your wallet, then deposit it.`
                  : 'Input the amount of SKY to deposit into the voting contract.'}
              </Text>
            </Box>

            <Box>
              <SkyTokenInput value={skyToDeposit} onChange={setSkyToDeposit} balance={skyBalance} />
            </Box>

            {needsApproval ? (
              <Button
                sx={{ flexDirection: 'column', width: '100%', alignItems: 'center' }}
                disabled={skyToDeposit > (skyBalance || 0n) || approve.isLoading || !approve.prepared}
                onClick={() => {
                  setTxStatus(TxStatus.INITIALIZED);
                  approve.execute();
                }}
                data-testid="deposit-approve-button"
              >
                Approve {formatEther(skyToDeposit)} SKY
              </Button>
            ) : (
              <Button
                data-testid="button-deposit-sky"
                sx={{ flexDirection: 'column', width: '100%', alignItems: 'center' }}
                disabled={
                  !hasAllowance || skyToDeposit > (skyBalance || 0n) || lock.isLoading || !lock.prepared
                }
                onClick={() => {
                  setTxStatus(TxStatus.INITIALIZED);
                  lock.execute();
                }}
              >
                Deposit SKY
              </Button>
            )}
          </Stack>
        )}
      </Box>
    </BoxWithClose>
  );
};

const Deposit = ({
  link,
  mutateLockedSky,
  ...props
}: {
  link?: string;
  mutateLockedSky?: () => void;
  sx?: ButtonProps['sx'];
}): JSX.Element => {
  const [showDialog, setShowDialog] = useState(false);

  const open = () => {
    setShowDialog(true);
  };

  return (
    <>
      <DialogOverlay isOpen={showDialog} onDismiss={() => setShowDialog(false)}>
        <DialogContent ariaLabel="Executive Vote" widthDesktop="520px">
          <ModalContent close={() => setShowDialog(false)} mutateLockedSky={mutateLockedSky} />
        </DialogContent>
      </DialogOverlay>
      {link ? (
        <Link
          onClick={() => {
            open();
          }}
          sx={{ textDecoration: 'underline', cursor: 'pointer' }}
        >
          {link}
        </Link>
      ) : (
        <Button
          variant="mutedOutline"
          onClick={() => {
            open();
          }}
          {...props}
          data-testid="deposit-button"
        >
          Deposit
        </Button>
      )}
    </>
  );
};

export default Deposit;
