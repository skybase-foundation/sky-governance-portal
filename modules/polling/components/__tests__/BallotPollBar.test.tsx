/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { render, screen } from '@testing-library/react';
import { describe, expect, Mock, test, vi } from 'vitest';
import BallotPollBar from 'modules/polling/components/BallotPollBar';
import { BallotContext } from 'modules/polling/context/BallotContext';
import { useAllUserVotes } from 'modules/polling/hooks/useAllUserVotes';
import { PollInputFormat } from 'modules/polling/polling.constants';
import { PollListItem } from 'modules/polling/types';

vi.mock('modules/polling/hooks/useAllUserVotes');
vi.mock('modules/app/hooks/useAccount', () => ({ useAccount: () => ({ account: '0xaa' }) }));
vi.mock('modules/polling/context/BallotContext', async () => {
  const { createContext } = await import('react');
  return { BallotContext: createContext({}) };
});

const pollOf = (pollId: number) =>
  ({
    pollId,
    options: { '0': 'Abstain', '1': 'Yes', '2': 'No' },
    parameters: { inputFormat: { type: PollInputFormat.singleChoice, abstain: [0], options: [] } }
  } as any as PollListItem);

const renderBar = (votes: { pollId: number; ballot: number[] }[], polls: PollListItem[]) => {
  (useAllUserVotes as Mock).mockReturnValue({ data: votes });
  render(
    <BallotContext.Provider value={{ ballot: {}, ballotCount: 0, previousBallot: {} } as any}>
      <BallotPollBar activePollCount={3} activePollIds={[1, 2, 3]} polls={polls} />
    </BallotContext.Provider>
  );
};

describe('BallotPollBar', () => {
  test('does not count a poll as voted when the tally discards the ballot', () => {
    renderBar(
      [
        { pollId: 1, ballot: [200] },
        { pollId: 2, ballot: [0, 1] },
        { pollId: 3, ballot: [1] }
      ],
      [pollOf(1), pollOf(2), pollOf(3)]
    );

    expect(screen.getByText('0 of 2 available polls added to ballot')).toBeInTheDocument();
  });

  test('takes the on-chain ballot as is for a poll that is not loaded on the page', () => {
    renderBar(
      [
        { pollId: 1, ballot: [200] },
        { pollId: 3, ballot: [1] }
      ],
      [pollOf(3)]
    );

    expect(screen.getByText('0 of 1 available poll added to ballot')).toBeInTheDocument();
  });
});
