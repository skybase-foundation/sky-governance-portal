/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { useState, useEffect } from 'react';
import { Box, Button, Flex, Text } from 'theme-ui';
import { useSkyBalance } from 'modules/sky/hooks/useSkyBalance';
import { Delegate, DelegateInfo, DelegatePaginated } from '../../types';
import { BoxWithClose } from 'modules/app/components/BoxWithClose';
import { InputDelegateSky } from './InputDelegateSky';
import { ApprovalContent } from './Approval';
import { TxDisplay } from './TxDisplay';
import { ConfirmContent } from './Confirm';
import { DelegateContractDetails } from './DelegateContractDetails';
import { useTokenAllowance } from 'modules/web3/hooks/useTokenAllowance';
import { useDelegateLock } from 'modules/delegates/hooks/useDelegateLock';
import { useApproveToken } from 'modules/web3/hooks/useApproveToken';
import { useIsValidVoteDelegate } from 'modules/delegates/hooks/useIsValidVoteDelegate';
import { useAccount } from 'modules/app/hooks/useAccount';
import { Tokens } from 'modules/web3/constants/tokens';
import { formatValue } from 'lib/string';
import DelegateAvatarName from '../DelegateAvatarName';
import { DialogContent, DialogOverlay } from 'modules/app/components/Dialog';
import { TxStatus } from 'modules/web3/constants/transaction';
import { formatEther } from 'viem';

type Props = {
  isOpen: boolean;
  onDismiss: () => void;
  delegate: Delegate | DelegatePaginated | DelegateInfo;
  mutateTotalStaked: (amount?: bigint) => void;
  mutateSkyDelegated: () => void;
  title?: string;
  refetchOnDelegation?: boolean;
};

export const DelegateModal = ({
  isOpen,
  onDismiss,
  delegate,
  mutateTotalStaked,
  mutateSkyDelegated,
  title = 'Deposit into delegate contract',
  refetchOnDelegation = true
}: Props): JSX.Element => {
  const { account } = useAccount();

  const voteDelegateAddress = delegate.voteDelegateAddress;
  const [skyToDeposit, setSkyToDeposit] = useState(0n);
  const [confirmStep, setConfirmStep] = useState(false);
  const [txStatus, setTxStatus] = useState<TxStatus>(TxStatus.IDLE);
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>();

  const { data: skyBalance, mutate: mutateSkyBalance } = useSkyBalance(account);

  // The delegate comes from the indexer: nothing is approved or locked until the factory confirms on-chain
  // that it created this contract. A failed check counts as unverified.
  const {
    data: isValidVoteDelegate,
    loading: isVerifying,
    mutate: retryVerification
  } = useIsValidVoteDelegate(voteDelegateAddress, delegate.address);
  const isVerified = isValidVoteDelegate === true;

  const {
    allowance: skyAllowance,
    error: allowanceError,
    mutate: mutateTokenAllowance
  } = useTokenAllowance(Tokens.SKY, 0n, account, isVerified ? voteDelegateAddress : undefined);

  // VoteDelegate.lock pulls exactly the locked amount, so an allowance equal to it is enough
  const hasAllowance = skyAllowance !== undefined && skyToDeposit > 0n && skyAllowance >= skyToDeposit;
  const needsApproval = skyAllowance !== undefined && skyToDeposit > 0n && skyAllowance < skyToDeposit;

  const approve = useApproveToken({
    name: Tokens.SKY,
    addressToApprove: voteDelegateAddress,
    amount: skyToDeposit,
    onStart: (hash: `0x${string}`) => {
      setTxHash(hash);
      setTxStatus(TxStatus.LOADING);
    },
    onSuccess: async () => {
      // Read the new allowance before leaving the pending screen, so the approval step is not shown again
      await mutateTokenAllowance();
      // Once the approval is successful, return to tx idle so we can lock
      setTxStatus(TxStatus.IDLE);
      setTxHash(undefined);
      lock.retryPrepare();
    },
    onError: () => {
      setTxStatus(TxStatus.ERROR);
    },
    enabled: isVerified && confirmStep && needsApproval
  });

  const lock = useDelegateLock({
    voteDelegateAddress,
    skyToDeposit,
    onStart: (hash: `0x${string}`) => {
      setTxHash(hash);
      setTxStatus(TxStatus.LOADING);
    },
    onSuccess: (hash: `0x${string}`) => {
      setTxHash(hash);
      setTxStatus(TxStatus.SUCCESS);
      refetchOnDelegation ? mutateTotalStaked() : mutateTotalStaked(skyToDeposit);
      mutateSkyDelegated();
      mutateSkyBalance();
      mutateTokenAllowance();
    },
    onError: () => {
      setTxStatus(TxStatus.ERROR);
    },
    enabled: isVerified && hasAllowance
  });

  const onClose = () => {
    setTxStatus(TxStatus.IDLE);
    setTxHash(undefined);
    onDismiss();
  };

  const onBack = () => {
    // The amount input starts empty again, so the amount it reported is dropped with it
    setSkyToDeposit(0n);
    setConfirmStep(false);
  };

  useEffect(() => {
    // Reset the confirmation step
    setConfirmStep(false);
  }, [isOpen]);

  const renderStep = () => {
    if (!isVerified && !isVerifying) {
      // Either the factory denied the contract, or it could not be asked: fail closed in both cases
      const denied = isValidVoteDelegate === false;
      return (
        <Flex sx={{ flexDirection: 'column', textAlign: 'center' }} data-testid="delegate-verification-error">
          <Text variant="microHeading">
            {denied ? 'Delegate contract not recognized' : 'Unable to verify delegate contract'}
          </Text>
          <Text sx={{ color: 'error', mt: 3 }}>
            {denied
              ? 'This address was not created by the Sky delegate factory, so delegating to it is disabled. Do not approve or send tokens to it.'
              : 'The delegate contract could not be checked against the Sky delegate factory, so delegating is disabled for now. Please check your connection and try again.'}
          </Text>
          <DelegateContractDetails name={delegate.name} address={voteDelegateAddress} />
          {!denied && (
            <Button onClick={retryVerification} variant="outline" sx={{ mt: 3 }}>
              Try again
            </Button>
          )}
        </Flex>
      );
    }

    if (!isVerified || !confirmStep) {
      return (
        <InputDelegateSky
          title={title}
          description={
            isVerified
              ? 'Input the amount of SKY to deposit into the delegate contract.'
              : 'Verifying the delegate contract...'
          }
          onChange={setSkyToDeposit}
          balance={skyBalance}
          buttonLabel="Delegate SKY"
          onClick={() => setConfirmStep(true)}
          disabled={!isVerified}
          showAlert={true}
        />
      );
    }

    if (hasAllowance) {
      return (
        <ConfirmContent
          skyToDeposit={skyToDeposit}
          delegate={delegate}
          onClick={() => {
            setTxStatus(TxStatus.INITIALIZED);
            lock.execute();
          }}
          disabled={
            skyToDeposit === 0n || skyToDeposit > (skyBalance || 0n) || lock.isLoading || !lock.prepared
          }
          onBack={onBack}
          prepareError={lock.prepareError}
        />
      );
    }

    // The full-precision amount, since this is exactly what the wallet will be asked to approve
    const amountLabel = `${formatEther(skyToDeposit)} SKY`;
    return (
      <ApprovalContent
        onClick={() => {
          setTxStatus(TxStatus.INITIALIZED);
          approve.execute();
        }}
        disabled={!needsApproval || approve.isLoading || !approve.prepared}
        title={'Approve Delegate Contract'}
        buttonLabel={`Approve ${amountLabel}`}
        description={
          allowanceError
            ? 'Your current SKY allowance could not be read. Please go back and try again.'
            : skyAllowance === undefined
            ? 'Checking your current SKY allowance...'
            : `Approve the delegate contract to transfer exactly ${amountLabel} from your wallet. This allowance is used up by the deposit that follows.`
        }
        spenderName={delegate.name}
        spenderAddress={voteDelegateAddress}
        onBack={onBack}
        prepareError={approve.prepareError}
      />
    );
  };

  return (
    <>
      <DialogOverlay isOpen={isOpen} onDismiss={onClose}>
        <DialogContent ariaLabel="Delegate modal" widthDesktop="580px">
          <BoxWithClose close={onClose}>
            <Box>
              {txStatus !== TxStatus.IDLE ? (
                <TxDisplay
                  txStatus={txStatus}
                  setTxStatus={setTxStatus}
                  txHash={txHash}
                  setTxHash={setTxHash}
                  onDismiss={onClose}
                  title={`Delegating to ${delegate.name}`}
                  description={`You delegated ${formatValue(skyToDeposit, 'wad', 6)} SKY to ${
                    delegate.name
                  }.`}
                >
                  <Box sx={{ textAlign: 'left', margin: '0 auto', p: 3 }}>
                    <DelegateAvatarName delegate={delegate} />
                  </Box>
                </TxDisplay>
              ) : (
                renderStep()
              )}
            </Box>
          </BoxWithClose>
        </DialogContent>
      </DialogOverlay>
    </>
  );
};
