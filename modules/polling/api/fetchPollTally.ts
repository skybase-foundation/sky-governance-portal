/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedNetworks } from 'modules/web3/constants/networks';
import { Poll, PollTally, PollTallyOption, PollTallyVote, VictoryCondition } from 'modules/polling/types';
import { extractWinnerPlurality } from './victory_conditions/plurality';
import { PollVictoryConditions } from '../polling.constants';
import { extractWinnerApproval } from './victory_conditions/approval';
import { extractWinnerMajority } from './victory_conditions/majority';
import { extractWinnerInstantRunoff } from './victory_conditions/instantRunoff';
import { extractWinnerDefault } from './victory_conditions/default';
import { InstantRunoffResults } from '../types/instantRunoff';
import { extractSatisfiesComparison } from './victory_conditions/comparison';
import { hasVictoryConditionInstantRunOff, isInputFormatSingleChoice } from '../helpers/utils';
import { normalizeBallot } from '../helpers/normalizeBallot';
import { getPollOptionLabel } from '../helpers/getPollOptionLabel';
import { fetchVotesByAddressForPoll } from './fetchVotesByAddress';
import { calculatePercentage } from 'lib/utils';
import { formatEther, parseEther } from 'viem';
import { fetchDelegateAddresses } from 'modules/delegates/api/fetchDelegateAddresses';

type WinnerOption = { winner: number | null; results: InstantRunoffResults | null };

export function findWinner(condition: VictoryCondition, votes: PollTallyVote[], poll: Poll): WinnerOption {
  let results: InstantRunoffResults | null = null;

  switch (condition.type) {
    case PollVictoryConditions.approval:
      return {
        winner: extractWinnerApproval(votes),
        results
      };
    case PollVictoryConditions.majority:
      return { winner: extractWinnerMajority(votes, condition.percent), results };
    case PollVictoryConditions.plurality:
      return { winner: extractWinnerPlurality(votes), results };
    case PollVictoryConditions.instantRunoff:
      results = extractWinnerInstantRunoff(votes);
      return { winner: results ? results.winner : null, results };
    case PollVictoryConditions.default:
      return { winner: extractWinnerDefault(poll, condition.value), results };
    // In case comparison is set on the top level instead of inside a AND logic.
    // Inside of an AND logic, comparison is set as a filter to be complied with
    // on the top level we would take the first option that passes this condition and declare it a winner
    case PollVictoryConditions.comparison:
      return {
        winner:
          extractSatisfiesComparison(votes, condition.comparator, condition.value).length > 0
            ? extractSatisfiesComparison(votes, condition.comparator, condition.value)[0]
            : null,
        results
      };
    default:
      return {
        winner: null,
        results
      };
  }
}

// The name is left undefined for a winner the poll does not define (a default victory condition
// pointing at a missing option), as before, so that no placeholder is announced as the winner.
function winningOptionName(poll: Poll, winner: number | null): string {
  if (winner === null) return 'None found';
  return poll.options[winner] === undefined ? poll.options[winner] : getPollOptionLabel(poll, winner);
}

export async function fetchPollTally(poll: Poll, network: SupportedNetworks): Promise<PollTally> {
  const allDelegates = await fetchDelegateAddresses(network);

  // Create a mapping from owner addresses to delegate addresses
  const ownerToDelegateMap: Record<string, string> = {};
  allDelegates.forEach(delegate => {
    if (delegate.voteDelegate && delegate.delegate) {
      ownerToDelegateMap[delegate.delegate.toLowerCase()] = delegate.voteDelegate.toLowerCase();
    }
  });

  // Fetch votes for the poll
  const rawVotesByAddress = await fetchVotesByAddressForPoll(poll.pollId, ownerToDelegateMap, network);

  // Cardinality guard: a single-choice poll must carry exactly one option per ballot.
  // Ballots that decode to a different number of options are malformed for this format
  // and are discarded rather than counted, so a voter cannot split or multiply their
  // weight across options. Together with the deduplication in parseRawOptionId this
  // closes the vote-amplification vector (Immunefi #82775). Other formats (ranked-choice,
  // approval) legitimately carry multiple distinct options and are left untouched.
  // isInputFormatSingleChoice also handles the legacy string-shaped inputFormat.
  const wellFormedVotes = isInputFormatSingleChoice(poll.parameters)
    ? rawVotesByAddress.filter(vote => vote.ballot.length === 1)
    : rawVotesByAddress;

  // Membership guard: the chain accepts any option id, so each ballot is checked against the
  // poll definition. A ballot left with no valid option is not a vote on this poll and is
  // discarded, so it counts towards neither the voters nor the participation. The normalized
  // ballots are the only ones used from here on, for the winner and for the displayed support.
  const votesByAddress = wellFormedVotes
    .map(vote => ({ ...vote, ballot: normalizeBallot(vote.ballot, poll) }))
    .filter(vote => vote.ballot.length > 0);

  // Abstain
  const abstain = poll.parameters.inputFormat.abstain ? poll.parameters.inputFormat.abstain : [0];

  let totalSkyParticipation = 0n;
  let totalSkyActiveParticipation = 0n;

  // Remove all the votes that voted "Abstain" in any option. (It should only be 1 abstain option)
  const filteredVotes = votesByAddress.filter(vote => {
    // Store the total SKY
    totalSkyParticipation = totalSkyParticipation + parseEther(vote.skySupport.toString());
    if (vote.ballot.filter(i => abstain.indexOf(i) !== -1).length > 0) {
      return false;
    }

    totalSkyActiveParticipation = totalSkyActiveParticipation + parseEther(vote.skySupport.toString());

    return true;
  });

  let winnerOption: WinnerOption = { winner: null, results: null };

  let victoryConditionMatched: number | null = null;

  // Victory conditions work like an "if-else", if the first does not find a winner, we move to the next one
  poll.parameters.victoryConditions.forEach((victoryGroup, index) => {
    // A winner has been found, skip.
    if (winnerOption.winner !== null) {
      return;
    }

    if (victoryGroup.type === PollVictoryConditions.and) {
      // If all the winners are the same, and a winner is found, declare this the winner.
      let allTheSame = true;
      let allWinners = true;

      let andWinner: WinnerOption | null = null;

      victoryGroup.conditions.forEach(condition => {
        // Comparison is a filter
        if (condition.type === PollVictoryConditions.comparison) {
          // Comparison returns an array of options that satisfy the condition
          const satisfiesConditions = extractSatisfiesComparison(
            filteredVotes,
            condition.comparator,
            condition.value
          );
          if (satisfiesConditions.length === 0) {
            allWinners = false;
          }

          if (andWinner === null || andWinner.winner === null) {
            andWinner = {
              winner: satisfiesConditions.length > 0 ? satisfiesConditions[0] : null,
              results: null
            };
          } else {
            // There's no winner that satisfies conditions
            if (satisfiesConditions.indexOf(andWinner.winner) === -1) {
              allTheSame = false;
            }
          }
          return;
        }

        // For all the other conditions except comparison, we find the winner and compare.
        const winnerOptionAnd = findWinner(condition, filteredVotes, poll);
        if (winnerOptionAnd.winner === null) {
          allWinners = false;
          return;
        }

        if (andWinner && andWinner.winner !== winnerOptionAnd.winner) {
          allTheSame = false;
          return;
        }

        if (!andWinner) {
          andWinner = winnerOptionAnd;
        }
      });

      if (allTheSame && allWinners && andWinner) {
        winnerOption = andWinner;
        victoryConditionMatched = index;
      }
    } else {
      const winnerGroup = findWinner(victoryGroup, filteredVotes, poll);
      if (winnerGroup.winner !== null) {
        winnerOption = winnerGroup;
        victoryConditionMatched = index;
      }
    }
  });

  // Format results
  const votesInfo: { [key: number]: bigint } = {};

  // needs to consider IRV without comparator threshold met when aggregating SKY
  const isIrv = hasVictoryConditionInstantRunOff(poll.parameters.victoryConditions);

  // Aggregate the SKY support
  votesByAddress.forEach(vote => {
    // if IRV and no winner, only consider weight from first ballot option
    if (isIrv && !winnerOption.results) {
      if (votesInfo[vote.ballot[0]]) {
        votesInfo[vote.ballot[0]] = votesInfo[vote.ballot[0]] + parseEther(vote.skySupport.toString());
      } else {
        votesInfo[vote.ballot[0]] = parseEther(vote.skySupport.toString());
      }
    } else {
      // otherwise aggregate all votes
      vote.ballot.forEach(votedOption => {
        if (votesInfo[votedOption]) {
          votesInfo[votedOption] = votesInfo[votedOption] + parseEther(vote.skySupport.toString());
        } else {
          votesInfo[votedOption] = parseEther(vote.skySupport.toString());
        }
      });
    }
  });

  // Form the results structure
  const results: PollTallyOption[] = Object.keys(poll.options)
    .map(key => {
      const optionId = parseInt(key);
      const instantRunoffOption = winnerOption.results?.options[optionId];

      // To get the real SKY support we need to get the one extracted from the ranked results, for instant-runoff, since
      // it will count the firstChoice SKY support based on the algorithm. Except for abstain
      // for other algorithms we just use the accumulated SKY

      const isAbstainOption = (poll?.parameters?.inputFormat?.abstain || [0]).indexOf(parseInt(key)) !== -1;

      const skySupport =
        winnerOption.results && !isAbstainOption
          ? instantRunoffOption?.skySupport || 0n
          : votesInfo[optionId] || 0n;

      const firstPct =
        totalSkyParticipation > 0n ? calculatePercentage(skySupport, totalSkyParticipation, 4) : 0;
      const transferPct =
        totalSkyParticipation > 0n && instantRunoffOption?.transfer
          ? calculatePercentage(instantRunoffOption.transfer, totalSkyParticipation, 4)
          : 0;

      return {
        optionId,
        winner: winnerOption.winner === optionId,
        skySupport: formatEther(skySupport).toString(),
        optionName: getPollOptionLabel(poll, optionId),
        eliminated: instantRunoffOption?.eliminated,
        transfer: formatEther(instantRunoffOption?.transfer || 0n).toString(),
        firstPct,
        transferPct
      };
    })
    .sort((a, b) => {
      const valueA = parseEther(a.skySupport) + parseEther((a.transfer || 0).toString());
      const valueB = parseEther(b.skySupport) + parseEther((b.transfer || 0).toString());
      if (valueA === valueB) return a.optionName > b.optionName ? 1 : -1;
      return valueA > valueB ? -1 : 1;
    });

  const tally: PollTally = {
    parameters: poll.parameters,
    winner: winnerOption.winner,
    victoryConditionMatched,
    numVoters: votesByAddress.length,
    totalSkyParticipation: formatEther(totalSkyParticipation).toString(),
    totalSkyActiveParticipation: formatEther(totalSkyActiveParticipation).toString(),
    winningOptionName: winningOptionName(poll, winnerOption.winner),
    results,
    rounds: winnerOption.results?.rounds,
    votesByAddress
  };

  return tally;
}
