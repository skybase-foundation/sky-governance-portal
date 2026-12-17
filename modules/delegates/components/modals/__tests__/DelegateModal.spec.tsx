/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import React from 'react';
import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { getAddress, parseEther } from 'viem';
import { useIsValidVoteDelegate } from 'modules/delegates/hooks/useIsValidVoteDelegate';
import { useDelegateLock } from 'modules/delegates/hooks/useDelegateLock';
import { useApproveToken } from 'modules/web3/hooks/useApproveToken';
import { useTokenAllowance } from 'modules/web3/hooks/useTokenAllowance';
import { DelegateStatusEnum } from 'modules/delegates/delegates.constants';
import { DelegateInfo } from 'modules/delegates/types';
import { DelegateModal } from '../DelegateModal';

const ACCOUNT = '0x00000000000000000000000000000000000000dd';
const VOTE_DELEGATE = '0xaf8aa6846539033eaf0c3ca4c9c7373e370e039b';
const OWNER = '0x00000000000000000000000000000000000000bb';

vi.mock('modules/delegates/hooks/useIsValidVoteDelegate', () => ({ useIsValidVoteDelegate: vi.fn() }));
vi.mock('modules/delegates/hooks/useDelegateLock', () => ({ useDelegateLock: vi.fn() }));
vi.mock('modules/web3/hooks/useApproveToken', () => ({ useApproveToken: vi.fn() }));
vi.mock('modules/web3/hooks/useTokenAllowance', () => ({ useTokenAllowance: vi.fn() }));
vi.mock('modules/sky/hooks/useSkyBalance', () => ({
  useSkyBalance: () => ({ data: 1000n * 10n ** 18n, mutate: vi.fn() })
}));
vi.mock('modules/app/hooks/useAccount', () => ({ useAccount: () => ({ account: ACCOUNT }) }));
vi.mock('modules/app/hooks/useNetwork', () => ({ useNetwork: () => 'mainnet' }));
vi.mock('modules/app/components/Dialog', () => ({
  DialogOverlay: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));
vi.mock('../../DelegateAvatarName', () => ({ default: () => <div /> }));
vi.mock('../TxDisplay', () => ({ TxDisplay: () => <div data-testid="tx-display" /> }));
// Stands in for the amount input: one button reports an amount, the other moves on to the next step
vi.mock('../InputDelegateSky', () => ({
  InputDelegateSky: ({ onChange, onClick, disabled }) => (
    <div data-testid="input-step">
      {['10', '50'].map(amount => (
        <button key={amount} onClick={() => onChange(parseEther(amount))}>{`enter ${amount}`}</button>
      ))}
      <button onClick={onClick} disabled={disabled}>
        Delegate SKY
      </button>
    </div>
  )
}));

const delegate: DelegateInfo = {
  name: 'Flop Flap Delegate',
  address: OWNER,
  voteDelegateAddress: VOTE_DELEGATE,
  status: DelegateStatusEnum.aligned,
  blockTimestamp: new Date(0)
};

const writeHook = () => ({
  data: undefined,
  error: null,
  isLoading: false,
  execute: vi.fn(),
  retryPrepare: vi.fn(),
  prepareError: null,
  prepared: true
});

let approveHook: ReturnType<typeof writeHook>;
let lockHook: ReturnType<typeof writeHook>;
let allowance: bigint | undefined;
const mutateAllowance = vi.fn();

const verification = (result: { data?: boolean; loading?: boolean; error?: Error | null }) =>
  (useIsValidVoteDelegate as Mock).mockReturnValue({
    data: undefined,
    loading: false,
    error: null,
    mutate: vi.fn(),
    ...result
  });

const lastParams = (hook: unknown) => (hook as Mock).mock.calls.at(-1)?.[0];
const everEnabled = (hook: unknown) => (hook as Mock).mock.calls.some(([params]) => params.enabled);

const renderModal = () =>
  render(
    <DelegateModal
      isOpen
      onDismiss={vi.fn()}
      delegate={delegate}
      mutateTotalStaked={vi.fn()}
      mutateSkyDelegated={vi.fn()}
    />
  );

const enterAmount = (amount: string) => {
  fireEvent.click(screen.getByText(`enter ${amount}`));
  fireEvent.click(screen.getByText('Delegate SKY'));
};

describe('DelegateModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    approveHook = writeHook();
    lockHook = writeHook();
    allowance = 0n;
    (useApproveToken as Mock).mockImplementation(() => approveHook);
    (useDelegateLock as Mock).mockImplementation(() => lockHook);
    (useTokenAllowance as Mock).mockImplementation(() => ({
      data: undefined,
      allowance,
      loading: false,
      error: null,
      mutate: mutateAllowance
    }));
    mutateAllowance.mockResolvedValue(undefined);
  });

  describe('when the factory did not create the delegate contract', () => {
    beforeEach(() => verification({ data: false }));

    it('shows an error instead of the delegation steps', () => {
      renderModal();

      expect(screen.getByTestId('delegate-verification-error')).toHaveTextContent(
        'Delegate contract not recognized'
      );
      expect(screen.queryByTestId('input-step')).not.toBeInTheDocument();
      expect(screen.queryByText(/^Approve/)).not.toBeInTheDocument();
      expect(screen.queryByText('Confirm Transaction')).not.toBeInTheDocument();
    });

    it('never enables the approval or the lock, nor reads the allowance for that spender', () => {
      // Even with an allowance that would otherwise let the lock be prepared
      allowance = parseEther('1000');
      renderModal();

      expect(everEnabled(useApproveToken)).toBe(false);
      expect(everEnabled(useDelegateLock)).toBe(false);
      expect((useTokenAllowance as Mock).mock.calls.every(([, , , spender]) => spender === undefined)).toBe(
        true
      );
    });
  });

  it('fails closed when the verification read errors', () => {
    verification({ error: new Error('rpc unavailable') });
    allowance = parseEther('1000');
    renderModal();

    expect(screen.getByTestId('delegate-verification-error')).toHaveTextContent(
      'Unable to verify delegate contract'
    );
    expect(screen.getByText('Try again')).toBeInTheDocument();
    expect(everEnabled(useApproveToken)).toBe(false);
    expect(everEnabled(useDelegateLock)).toBe(false);
  });

  it('keeps the flow disabled while the verification is loading', () => {
    verification({ loading: true });
    allowance = parseEther('1000');
    renderModal();

    fireEvent.click(screen.getByText('enter 10'));

    expect(screen.getByText('Delegate SKY')).toBeDisabled();
    expect(everEnabled(useApproveToken)).toBe(false);
    expect(everEnabled(useDelegateLock)).toBe(false);
  });

  describe('when the delegate contract is verified', () => {
    beforeEach(() => verification({ data: true }));

    it('asks for the amount first, then approves exactly that amount to the full spender address', () => {
      renderModal();

      expect(screen.getByTestId('input-step')).toBeInTheDocument();
      expect(everEnabled(useApproveToken)).toBe(false);

      enterAmount('10');

      expect(screen.getByText('Approve Delegate Contract')).toBeInTheDocument();
      expect(screen.getByText('Approve 10 SKY')).toBeEnabled();
      expect(screen.getByTestId('delegate-contract-address')).toHaveTextContent(getAddress(VOTE_DELEGATE));
      expect(screen.getByTestId('delegate-contract-name')).toHaveTextContent('Flop Flap Delegate');
      expect(lastParams(useApproveToken)).toMatchObject({
        addressToApprove: VOTE_DELEGATE,
        amount: parseEther('10'),
        enabled: true
      });
      // The lock cannot be prepared before the allowance covers it
      expect(everEnabled(useDelegateLock)).toBe(false);

      fireEvent.click(screen.getByText('Approve 10 SKY'));
      expect(approveHook.execute).toHaveBeenCalledTimes(1);
    });

    it('moves on to the confirmation once the approval is mined and the allowance covers the amount', async () => {
      const { rerender } = renderModal();
      enterAmount('10');
      fireEvent.click(screen.getByText('Approve 10 SKY'));

      mutateAllowance.mockImplementation(async () => {
        allowance = parseEther('10');
      });
      await act(async () => {
        await lastParams(useApproveToken).onSuccess('0xhash');
      });
      rerender(
        <DelegateModal
          isOpen
          onDismiss={vi.fn()}
          delegate={delegate}
          mutateTotalStaked={vi.fn()}
          mutateSkyDelegated={vi.fn()}
        />
      );

      expect(mutateAllowance).toHaveBeenCalled();
      expect(lockHook.retryPrepare).toHaveBeenCalled();
      expect(screen.getByText(/You are delegating/)).toBeInTheDocument();
      expect(screen.getByTestId('delegate-contract-address')).toHaveTextContent(getAddress(VOTE_DELEGATE));
      expect(lastParams(useDelegateLock)).toMatchObject({
        voteDelegateAddress: VOTE_DELEGATE,
        skyToDeposit: parseEther('10'),
        enabled: true
      });
      expect(lastParams(useApproveToken).enabled).toBe(false);
    });

    it('skips the approval when the allowance equals the amount', () => {
      allowance = parseEther('10');
      renderModal();
      enterAmount('10');

      expect(screen.queryByText('Approve Delegate Contract')).not.toBeInTheDocument();
      expect(screen.getByText(/You are delegating/)).toBeInTheDocument();
      expect(lastParams(useDelegateLock).enabled).toBe(true);
      expect(everEnabled(useApproveToken)).toBe(false);
    });

    it('asks for a new approval when the amount is raised above the allowance', () => {
      allowance = parseEther('10');
      renderModal();
      enterAmount('10');
      expect(screen.getByText(/You are delegating/)).toBeInTheDocument();

      fireEvent.click(screen.getByText('Back'));
      expect(lastParams(useDelegateLock).enabled).toBe(false);
      enterAmount('50');

      expect(screen.getByText('Approve 50 SKY')).toBeInTheDocument();
      expect(lastParams(useApproveToken)).toMatchObject({ amount: parseEther('50'), enabled: true });
      expect(lastParams(useDelegateLock).enabled).toBe(false);
    });
  });
});
