/*

SPDX-FileCopyrightText: © 2026 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Mock, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupportedNetworks } from 'modules/web3/constants/networks';
import { PollInputFormat, PollVictoryConditions } from 'modules/polling/polling.constants';
import { PollListItem, PollTallyVote } from 'modules/polling/types';
import { extractCurrentPollVote, getCountedBallot } from 'modules/polling/helpers/utils';
import { ballotIncludesAlreadyVoted } from 'modules/polling/helpers/ballotIncludesAlreadyVoted';
import { parseRawOptionId } from 'modules/polling/helpers/parseRawOptionId';
import { fetchAddressPollVoteHistory } from '../fetchAddressPollVoteHistory';
import { fetchAllCurrentVotes } from '../fetchAllCurrentVotes';
import { getPollList } from '../fetchPolls';

vi.mock('../fetchAllCurrentVotes');
vi.mock('../fetchPolls');
vi.mock('modules/delegates/helpers/getDelegateContractAddress', () => ({
  getDelegateContractAddress: vi.fn().mockResolvedValue(undefined)
}));

const ADDRESS = '0x00000000000000000000000000000000000000aa';

const pollOf = (pollId: number, type: PollInputFormat) =>
  ({
    pollId,
    options: { '0': 'Abstain', '1': 'Yes', '2': 'No' },
    parameters: {
      inputFormat: { type, abstain: [0], options: [] },
      victoryConditions: [{ type: PollVictoryConditions.plurality }]
    }
  } as any as PollListItem);

const SINGLE_CHOICE = pollOf(1, PollInputFormat.singleChoice);
const SINGLE_CHOICE_2 = pollOf(2, PollInputFormat.singleChoice);
const SINGLE_CHOICE_3 = pollOf(3, PollInputFormat.singleChoice);
const RANKED = pollOf(4, PollInputFormat.rankFree);

const voteOf = (pollId: number, ballot: number[]) =>
  ({
    pollId,
    ballot,
    voter: ADDRESS,
    skySupport: 10,
    chainId: 1,
    blockTimestamp: 0,
    hash: '0x'
  } as PollTallyVote);

// vote(pollId, 256) on-chain: the raw option id 256 decodes to options 0 and 1
const ABSTAIN_AND_YES = parseRawOptionId('256');

const mockVotes = (votes: PollTallyVote[]) => (fetchAllCurrentVotes as Mock).mockResolvedValue(votes);

beforeEach(() => {
  vi.clearAllMocks();
  (getPollList as Mock).mockResolvedValue([SINGLE_CHOICE, SINGLE_CHOICE_2, SINGLE_CHOICE_3, RANKED]);
});

describe('getCountedBallot', () => {
  it('decodes the raw option id 256 to two options', () => {
    expect([...ABSTAIN_AND_YES].sort()).toEqual([0, 1]);
  });

  it('keeps a well-formed ballot', () => {
    expect(getCountedBallot([1], SINGLE_CHOICE)).toEqual([1]);
    expect(getCountedBallot([2, 1], RANKED)).toEqual([2, 1]);
  });

  it('discards a single-choice ballot that does not carry exactly one option', () => {
    expect(getCountedBallot(ABSTAIN_AND_YES, SINGLE_CHOICE)).toEqual([]);
    expect(getCountedBallot([], SINGLE_CHOICE)).toEqual([]);
  });

  it('discards a ballot with no option the poll defines', () => {
    expect(getCountedBallot([200], SINGLE_CHOICE)).toEqual([]);
    expect(getCountedBallot([200, 201], RANKED)).toEqual([]);
  });

  it('normalizes a multiple-option ballot the same way the tally does', () => {
    expect(getCountedBallot([2, 200, 1], RANKED)).toEqual([2, 1]);
    expect(getCountedBallot([1, 0], RANKED)).toEqual([0]);
  });
});

describe('fetchAddressPollVoteHistory', () => {
  it('leaves out the votes the tally does not count', async () => {
    mockVotes([voteOf(1, [200]), voteOf(2, ABSTAIN_AND_YES), voteOf(3, [1]), voteOf(4, [2, 200, 1])]);

    const history = await fetchAddressPollVoteHistory(ADDRESS, SupportedNetworks.MAINNET);

    expect(history.map(vote => vote.pollId)).toEqual([3, 4]);
    expect(history[0].ballot).toEqual([1]);
    expect(history[0].optionValue).toEqual(['Yes']);
    expect(history[1].ballot).toEqual([2, 1]);
    expect(history[1].optionValue).toEqual(['No', 'Yes']);
  });

  it('never returns a vote that counts as more than one of yes, no and abstain', async () => {
    mockVotes([voteOf(1, ABSTAIN_AND_YES), voteOf(4, [0, 1])]);

    const history = await fetchAddressPollVoteHistory(ADDRESS, SupportedNetworks.MAINNET);

    expect(history).toHaveLength(1);
    expect(history[0].ballot).toEqual([0]);
  });
});

describe('ballotIncludesAlreadyVoted', () => {
  it('is true for a poll with a counted vote', async () => {
    mockVotes([voteOf(1, [1])]);

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['1'])).toBe(true);
  });

  it('is false when the only votes on the polls are ones the tally does not count', async () => {
    mockVotes([voteOf(1, [200]), voteOf(2, ABSTAIN_AND_YES)]);

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['1', '2'])).toBe(false);
  });

  it('is true when any of the polls has a counted vote', async () => {
    mockVotes([voteOf(1, [200]), voteOf(3, [2])]);

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['1', '3'])).toBe(true);
  });

  it('is false for polls the address has not voted on, without loading the poll list', async () => {
    mockVotes([voteOf(3, [2])]);

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['1'])).toBe(false);
    expect(getPollList).not.toHaveBeenCalled();
  });

  it('counts a vote on a poll missing from the poll list as voted', async () => {
    mockVotes([voteOf(99, [200])]);

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['99'])).toBe(true);
  });

  it('fails closed when the poll list cannot be loaded', async () => {
    mockVotes([voteOf(1, [200])]);
    (getPollList as Mock).mockRejectedValue(new Error('down'));

    expect(await ballotIncludesAlreadyVoted(ADDRESS, SupportedNetworks.MAINNET, ['1'])).toBe(true);
  });
});

describe('extractCurrentPollVote', () => {
  it('returns the counted ballot of the poll', () => {
    expect(extractCurrentPollVote(RANKED, [voteOf(4, [2, 200, 1])])).toEqual([2, 1]);
  });

  it('returns null when the vote on the poll is not counted or there is none', () => {
    expect(extractCurrentPollVote(SINGLE_CHOICE, [voteOf(1, [200])])).toBeNull();
    expect(extractCurrentPollVote(SINGLE_CHOICE, [voteOf(1, ABSTAIN_AND_YES)])).toBeNull();
    expect(extractCurrentPollVote(SINGLE_CHOICE, [voteOf(3, [1])])).toBeNull();
    expect(extractCurrentPollVote(SINGLE_CHOICE, undefined)).toBeNull();
  });
});
