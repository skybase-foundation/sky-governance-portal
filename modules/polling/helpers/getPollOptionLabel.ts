/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { Poll, PollListItem } from '../types';

// A ballot read from the chain can carry an option id the poll does not define, so the label
// lookup needs a fallback instead of handing `undefined` to the caller. Option names come from
// the YAML of the poll, where an unquoted name such as 2024 is a number, so the label is
// always turned into a string.
export function getPollOptionLabel(poll: Pick<Poll | PollListItem, 'options'>, optionId: number): string {
  const option = poll.options[optionId];

  return option === undefined || option === null ? `Option ${optionId}` : String(option);
}
