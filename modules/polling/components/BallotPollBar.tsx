/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Box, Text, Flex } from 'theme-ui';
import isEqual from 'lodash/isEqual';

import { useAllUserVotes } from 'modules/polling/hooks/useAllUserVotes';
import { useAccount } from 'modules/app/hooks/useAccount';
import { useContext } from 'react';
import { BallotContext } from '../context/BallotContext';
import SkeletonThemed from 'modules/app/components/SkeletonThemed';
import { extractCurrentPollVote } from '../helpers/utils';
import { PollListItem } from '../types';

type Props = {
  activePollCount: number;
  activePollIds: number[];
  // Definitions of the polls shown on the page, used to tell which on-chain votes count
  polls: PollListItem[];
  voted?: boolean;
};

export default function BallotPollBar({
  activePollCount,
  activePollIds,
  polls,
  voted,
  ...props
}: Props): JSX.Element {
  const { account, voteDelegateContractAddress } = useAccount();
  const { ballot, ballotCount, previousBallot } = useContext(BallotContext);
  const { data: allUserVotes } = useAllUserVotes(
    voteDelegateContractAddress ? voteDelegateContractAddress : account
  );

  const ballotToPick = voted ? previousBallot : ballot;
  const ballotLength = voted ? Object.keys(previousBallot).length : ballotCount;

  // The user's vote on a poll as the tally counts it, the same one the voting badge and QuickVote
  // show: a ballot the tally discards leaves the poll available. Without the poll definition
  // (an active poll that is not loaded on the page) the on-chain ballot is taken as is.
  const currentVoteOf = (pollId: number): number[] | null => {
    const poll = polls.find(p => p.pollId === pollId);
    if (poll) return extractCurrentPollVote(poll, allUserVotes);
    return allUserVotes?.find(vote => vote.pollId === pollId)?.ballot || null;
  };

  const allUserVotesActiveCount = activePollIds.filter(pollId => currentVoteOf(pollId) !== null).length;

  const availablePollsLength = activePollCount - allUserVotesActiveCount;

  const edits = Object.keys(ballotToPick).filter(pollId => {
    const existingVote = currentVoteOf(parseInt(pollId));
    if (existingVote) {
      return isEqual(existingVote, ballotToPick[pollId].option);
    }
    return false;
  }).length;

  return availablePollsLength > 0 || edits > 0 ? (
    <Box p={3} sx={{ borderBottom: '1px solid secondaryMuted' }} {...props}>
      {!allUserVotes ? (
        <SkeletonThemed />
      ) : (
        <>
          <Text sx={{ color: 'textSecondary', fontSize: 3 }}>
            {voted
              ? `You voted on ${ballotLength} poll${ballotLength > 1 ? 's' : ''}`
              : `${ballotLength - edits} of ${availablePollsLength} available poll${
                  availablePollsLength > 1 ? 's' : ''
                } added to ballot`}
          </Text>
          <Flex
            sx={{
              width: '100%',
              height: 2,
              backgroundColor: 'secondary',
              mt: 2,
              flexDirection: 'row',
              borderRadius: 'small'
            }}
          >
            {Array(availablePollsLength)
              .fill(null)
              .map((_, index) => (
                <Box
                  key={index}
                  backgroundColor="secondary"
                  sx={{
                    flex: 1,
                    borderLeft: index === 0 ? undefined : '1px solid white',
                    borderTopLeftRadius: index === 0 ? 'small' : undefined,
                    borderBottomLeftRadius: index === 0 ? 'small' : undefined,
                    borderTopRightRadius: index === availablePollsLength - 1 ? 'small' : undefined,
                    borderBottomRightRadius: index === availablePollsLength - 1 ? 'small' : undefined,
                    backgroundColor:
                      index < (voted ? ballotLength : ballotLength - edits) ? 'primary' : undefined
                  }}
                />
              ))}
          </Flex>
          {edits > 0 && !voted && (
            <Box mt={2} mb={-2}>
              <Text sx={{ color: 'textSecondary' }}>
                <Text as="span" sx={{ color: 'text', fontWeight: 'bold' }}>
                  and {edits}
                </Text>{' '}
                vote edit
                {edits > 1 && 's'} added to ballot.
              </Text>
            </Box>
          )}
        </>
      )}
    </Box>
  ) : (
    <Box pt={3} px={3} pb={2} sx={{ color: 'primary' }}>
      All polls complete
    </Box>
  );
}
