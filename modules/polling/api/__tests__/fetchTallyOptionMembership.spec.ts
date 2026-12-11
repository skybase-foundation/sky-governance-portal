/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { PollInputFormat, PollResultDisplay, PollVictoryConditions } from 'modules/polling/polling.constants';
import { Poll } from 'modules/polling/types';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { gqlRequest } from '../../../../modules/gql/gqlRequest';
import { mockTallyIndexer } from './__helpers__/mockTallyIndexer';
import { fetchPollTally } from '../fetchPollTally';
import { Mock, vi } from 'vitest';

vi.mock('modules/gql/gqlRequest');

// The polling contracts accept any option id, and anyone can vote on them directly. These
// ballots never come from the portal UI, but the tally reads them from the chain all the same.
// Raw choices are packed one option per byte, first option in the lowest byte:
const OUT_OF_RANGE_CHOICE = '200'; // [200]
const VALID_AND_OUT_OF_RANGE_CHOICE = '51201'; // 0xC801 -> [1, 200]
const ABSTAIN_AND_YES_CHOICE = '256'; // 0x0100 -> [0, 1]

const mockVotes = (votes: { voter: string; choice: string; sky: string }[]) => {
  mockTallyIndexer(gqlRequest as Mock, {
    delegates: {},
    mainnet: { pollVotes: [] },
    arbitrum: {
      arbitrumPoll: {
        startDate: 50,
        endDate: 200,
        votes: votes.map(v => ({ voter: { id: v.voter }, choice: v.choice, blockTime: 100 }))
      }
    },
    weights: {
      voters: votes.map(v => ({
        id: v.voter,
        v2VotingPowerChanges: [{ newBalance: `${v.sky}000000000000000000` }]
      }))
    }
  });
};

const singleChoicePoll = {
  pollId: 1,
  options: { '0': 'Abstain', '1': 'Yes', '2': 'No' },
  parameters: {
    inputFormat: { type: PollInputFormat.singleChoice, abstain: [0], options: [] },
    resultDisplay: PollResultDisplay.singleVoteBreakdown,
    victoryConditions: [{ type: PollVictoryConditions.plurality }]
  }
} as any as Poll;

const approvalPoll = {
  pollId: 2,
  options: { '0': 'Abstain', '1': 'First', '2': 'Second' },
  parameters: {
    inputFormat: { type: PollInputFormat.chooseFree, abstain: [0], options: [] },
    resultDisplay: PollResultDisplay.approvalBreakdown,
    victoryConditions: [{ type: PollVictoryConditions.approval }]
  }
} as any as Poll;

const supportOf = (result: Awaited<ReturnType<typeof fetchPollTally>>, optionId: number) =>
  result.results.find(option => option.optionId === optionId)?.skySupport;

describe('Fetch tally with ballots for options the poll does not define', () => {
  it('discards a zero-weight ballot for an out-of-range option', async () => {
    mockVotes([
      { voter: '0x123', choice: '1', sky: '60' },
      { voter: '0x456', choice: '2', sky: '40' },
      { voter: '0xbad', choice: OUT_OF_RANGE_CHOICE, sky: '0' }
    ]);

    const result = await fetchPollTally(singleChoicePoll, SupportedNetworks.MAINNET);

    expect(result.numVoters).toEqual(2);
    expect(result.votesByAddress?.map(vote => vote.voter)).toEqual(expect.not.arrayContaining(['0xbad']));
    // Every ballot handed to the vote breakdown resolves to an option of the poll
    result.votesByAddress?.forEach(vote =>
      vote.ballot.forEach(optionId => expect(singleChoicePoll.options[optionId]).toBeDefined())
    );
    expect(result).toEqual(expect.objectContaining({ winner: 1, winningOptionName: 'Yes' }));
  });

  it('does not let an out-of-range option win or count as participation, whatever its weight', async () => {
    mockVotes([
      { voter: '0x123', choice: '1', sky: '60' },
      { voter: '0x456', choice: '2', sky: '40' },
      { voter: '0xbad', choice: OUT_OF_RANGE_CHOICE, sky: '1000' }
    ]);

    const result = await fetchPollTally(singleChoicePoll, SupportedNetworks.MAINNET);

    expect(result).toEqual(
      expect.objectContaining({
        winner: 1,
        winningOptionName: 'Yes',
        numVoters: 2,
        totalSkyParticipation: '100',
        totalSkyActiveParticipation: '100'
      })
    );
    expect(result.results.map(option => option.optionId).sort()).toEqual([0, 1, 2]);
  });

  it('counts only the valid options of a multi-option ballot', async () => {
    mockVotes([
      { voter: '0x123', choice: VALID_AND_OUT_OF_RANGE_CHOICE, sky: '60' },
      { voter: '0x456', choice: '2', sky: '40' }
    ]);

    const result = await fetchPollTally(approvalPoll, SupportedNetworks.MAINNET);

    expect(result.votesByAddress?.find(vote => vote.voter === '0x123')?.ballot).toEqual([1]);
    expect(supportOf(result, 1)).toEqual('60');
    expect(result).toEqual(expect.objectContaining({ winner: 1, numVoters: 2 }));
  });

  it('still discards a single-choice ballot that packs a valid and an out-of-range option', async () => {
    mockVotes([
      { voter: '0x123', choice: VALID_AND_OUT_OF_RANGE_CHOICE, sky: '1000' },
      { voter: '0x456', choice: '2', sky: '40' }
    ]);

    const result = await fetchPollTally(singleChoicePoll, SupportedNetworks.MAINNET);

    expect(result).toEqual(expect.objectContaining({ winner: 2, numVoters: 1 }));
    expect(supportOf(result, 1)).toEqual('0');
  });
});

describe('Fetch tally with a ballot that abstains and also picks an option', () => {
  it('counts the ballot as an abstain only', async () => {
    mockVotes([
      { voter: '0x123', choice: ABSTAIN_AND_YES_CHOICE, sky: '100' },
      { voter: '0x456', choice: '2', sky: '40' }
    ]);

    const result = await fetchPollTally(approvalPoll, SupportedNetworks.MAINNET);

    expect(result.votesByAddress?.find(vote => vote.voter === '0x123')?.ballot).toEqual([0]);
    // The weight shows up once, under abstain, instead of also inflating "First"
    expect(supportOf(result, 0)).toEqual('100');
    expect(supportOf(result, 1)).toEqual('0');
    expect(result).toEqual(
      expect.objectContaining({
        winner: 2,
        totalSkyParticipation: '140',
        totalSkyActiveParticipation: '40'
      })
    );
  });
});

describe('Fetch tally where no option has any SKY behind it', () => {
  it('declares no plurality winner', async () => {
    mockVotes([{ voter: '0x123', choice: '1', sky: '0' }]);

    const result = await fetchPollTally(singleChoicePoll, SupportedNetworks.MAINNET);

    expect(result).toEqual(
      expect.objectContaining({ winner: null, winningOptionName: 'None found', numVoters: 1 })
    );
  });

  it('declares no approval winner', async () => {
    mockVotes([{ voter: '0x123', choice: '1', sky: '0' }]);

    const result = await fetchPollTally(approvalPoll, SupportedNetworks.MAINNET);

    expect(result).toEqual(expect.objectContaining({ winner: null, winningOptionName: 'None found' }));
  });
});

// Option names come from the YAML of the poll, where an unquoted name such as 2024 is a number
describe('Fetch tally for a poll whose option names are numbers in the metadata', () => {
  it('returns the option names as strings', async () => {
    const poll = {
      ...singleChoicePoll,
      options: { '0': 'Abstain', '1': 2024, '2': 2025 }
    } as any as Poll;

    mockVotes([
      { voter: '0x123', choice: '1', sky: '60' },
      { voter: '0x456', choice: '2', sky: '40' }
    ]);

    const result = await fetchPollTally(poll, SupportedNetworks.MAINNET);

    expect(result.winningOptionName).toEqual('2024');
    expect(result.results.map(option => option.optionName).sort()).toEqual(['2024', '2025', 'Abstain']);
  });
});
