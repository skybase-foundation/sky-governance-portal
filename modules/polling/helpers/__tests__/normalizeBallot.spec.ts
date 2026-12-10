/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { PollInputFormat } from 'modules/polling/polling.constants';
import { Poll } from 'modules/polling/types';
import { getPollOptionLabel } from '../getPollOptionLabel';
import { normalizeBallot } from '../normalizeBallot';

const pollWith = (abstain?: number[]) =>
  ({
    options: { '0': 'Abstain', '1': 'Yes', '2': 'No' },
    parameters: { inputFormat: { type: PollInputFormat.rankFree, abstain, options: [] } }
  } as any as Poll);

describe('normalizeBallot', () => {
  it('keeps a ballot whose options all belong to the poll, in order', () => {
    expect(normalizeBallot([2, 1], pollWith([0]))).toEqual([2, 1]);
  });

  it('drops option ids the poll does not define', () => {
    expect(normalizeBallot([200], pollWith([0]))).toEqual([]);
    expect(normalizeBallot([2, 200, 1], pollWith([0]))).toEqual([2, 1]);
  });

  it('does not treat inherited object properties as options', () => {
    expect(normalizeBallot(['toString' as any as number], pollWith([0]))).toEqual([]);
  });

  it('reduces a ballot that abstains and picks other options to the abstain', () => {
    expect(normalizeBallot([1, 0, 2], pollWith([0]))).toEqual([0]);
  });

  it('falls back to option 0 as the abstain when the poll does not declare one', () => {
    expect(normalizeBallot([0, 1], pollWith(undefined))).toEqual([0]);
  });

  it('has no exclusive option when the poll declares no abstain', () => {
    expect(normalizeBallot([0, 1], pollWith([]))).toEqual([0, 1]);
  });
});

describe('getPollOptionLabel', () => {
  it('returns the option name defined by the poll', () => {
    expect(getPollOptionLabel(pollWith([0]), 1)).toEqual('Yes');
  });

  it('returns a string for an option whose name is a number in the poll metadata', () => {
    const poll = { options: { '0': 'Abstain', '1': 2024 } } as any as Poll;

    expect(getPollOptionLabel(poll, 1)).toEqual('2024');
  });

  it('returns a placeholder for an option the poll does not define', () => {
    expect(getPollOptionLabel(pollWith([0]), 200)).toEqual('Option 200');
  });
});
