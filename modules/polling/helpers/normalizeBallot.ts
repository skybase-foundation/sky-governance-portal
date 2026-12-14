/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Poll, PollListItem } from '../types';

type PollDefinition = Pick<Poll | PollListItem, 'options' | 'parameters'>;

// The polling contracts accept any option id and anyone can vote on-chain directly, while a
// poll's options only exist in its off-chain metadata. A ballot therefore has to be checked
// against the poll definition before it is counted or displayed.
//  - ids that are not options of the poll are dropped
//  - abstain is exclusive: a ballot that abstains and also picks other options is an abstain
// The order of the remaining options is kept, since ranked-choice polls depend on it.
export function normalizeBallot(ballot: number[], poll: PollDefinition): number[] {
  const validOptions = ballot.filter(optionId =>
    Object.prototype.hasOwnProperty.call(poll.options, optionId)
  );

  const abstain = poll.parameters.inputFormat.abstain ? poll.parameters.inputFormat.abstain : [0];
  const abstainOption = validOptions.find(optionId => abstain.indexOf(optionId) !== -1);

  return abstainOption !== undefined ? [abstainOption] : validOptions;
}
