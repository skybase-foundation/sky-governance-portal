/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { render, screen } from '@testing-library/react';
import { PollInputFormat, PollResultDisplay, PollVictoryConditions } from 'modules/polling/polling.constants';
import { Poll } from 'modules/polling/types';
import { describe, expect, test } from 'vitest';
import { ListVoteSummary } from '../vote-summary/ListVoteSummary';

const poll = {
  pollId: 1,
  options: { '0': 'Abstain', '1': 'Yes', '2': 'No' },
  parameters: {
    inputFormat: { type: PollInputFormat.singleChoice, abstain: [0], options: [] },
    resultDisplay: PollResultDisplay.singleVoteBreakdown,
    victoryConditions: [{ type: PollVictoryConditions.plurality }]
  }
} as any as Poll;

describe('List vote summary', () => {
  test('renders the name of a voted option', () => {
    render(<ListVoteSummary choices={[1]} poll={poll} showOrdinal={false} />);

    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  test('renders an option whose name is a number in the poll metadata', () => {
    const numericPoll = { ...poll, options: { '0': 'Abstain', '1': 2024 } } as any as Poll;

    render(<ListVoteSummary choices={[1]} poll={numericPoll} showOrdinal={false} />);

    expect(screen.getByText('2024')).toBeInTheDocument();
  });

  // An on-chain ballot can carry an option id the poll does not define
  test('renders a placeholder instead of throwing for an option the poll does not define', () => {
    render(<ListVoteSummary choices={[200]} poll={poll} showOrdinal={false} />);

    expect(screen.getByText('Option 200')).toBeInTheDocument();
  });
});
