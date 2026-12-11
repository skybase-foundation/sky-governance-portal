/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedNetworks } from 'modules/web3/constants/networks';
import { fetchAllCurrentVotes } from 'modules/polling/api/fetchAllCurrentVotes';
import { getPollList } from 'modules/polling/api/fetchPolls';
import { getCountedBallot } from 'modules/polling/helpers/utils';
import logger from 'lib/logger';
import { networkNameToChainId } from 'modules/web3/helpers/chain';
import { getDelegateContractAddress } from 'modules/delegates/helpers/getDelegateContractAddress';

export async function ballotIncludesAlreadyVoted(
  voter: string,
  network: SupportedNetworks,
  pollIds: string[]
): Promise<boolean> {
  try {
    const chainId = networkNameToChainId(network);

    const voteDelegateAddress = await getDelegateContractAddress(voter, chainId);

    const addressToUseAsVoter = voteDelegateAddress ? voteDelegateAddress : voter;

    const voteHistory = await fetchAllCurrentVotes(addressToUseAsVoter, network);
    const requestedPollIds = pollIds.map(pollId => parseInt(pollId));
    const votesOnRequestedPolls = voteHistory.filter(vote => requestedPollIds.includes(vote.pollId));
    if (votesOnRequestedPolls.length === 0) return false;

    // Only a ballot the tally counts is a vote: one it discards (option ids the poll does not
    // define, or the wrong number of options for a single-choice poll) leaves the poll unvoted.
    // A poll missing from the list cannot be checked, so a vote on it still counts as voted.
    const polls = await getPollList(network);

    return votesOnRequestedPolls.some(vote => {
      const poll = polls.find(p => p.pollId === vote.pollId);
      return !poll || getCountedBallot(vote.ballot, poll).length > 0;
    });
  } catch (err) {
    logger.error(err);

    // something went wrong, fail the check
    return true;
  }
}
