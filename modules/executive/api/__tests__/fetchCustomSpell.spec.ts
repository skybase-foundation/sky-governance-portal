/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { SupportedNetworks } from 'modules/web3/constants/networks';
import { Mock, vi } from 'vitest';
import { analyzeSpell } from '../analyzeSpell';
import { fetchCustomSpell } from '../fetchCustomSpell';
import { getGithubExecutives } from '../fetchExecutives';

vi.mock('../analyzeSpell');
vi.mock('../fetchExecutives');
vi.mock('lib/logger');

const SPELL = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const OTHER_SPELL = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359';

const published = [{ address: SPELL, title: 'Published spell', key: 'published-spell' }];

describe('fetchCustomSpell', () => {
  beforeEach(() => {
    (analyzeSpell as Mock).mockResolvedValue({ executiveHash: '0xhash', hasBeenCast: false });
    (getGithubExecutives as Mock).mockResolvedValue(published);
  });

  it.each([undefined, '', 'not-an-address', '0x1234', `${SPELL}00`, ['a', 'b']])(
    'rejects %j without looking anything up',
    async param => {
      (analyzeSpell as Mock).mockClear();

      expect(await fetchCustomSpell(param, SupportedNetworks.MAINNET)).toEqual(null);
      expect(analyzeSpell).not.toHaveBeenCalled();
    }
  );

  it('returns the checksummed address whatever the case of the url', async () => {
    const result = await fetchCustomSpell(SPELL.toLowerCase(), SupportedNetworks.MAINNET);

    expect(result?.spellAddress).toEqual(SPELL);
    expect(analyzeSpell).toHaveBeenCalledWith(SPELL, SupportedNetworks.MAINNET);
  });

  it('returns the title of the published proposal the address belongs to', async () => {
    const result = await fetchCustomSpell(SPELL.toLowerCase(), SupportedNetworks.MAINNET);

    expect(result?.publishedTitle).toEqual('Published spell');
  });

  it('returns no title for an address that is not a published proposal', async () => {
    const result = await fetchCustomSpell(OTHER_SPELL, SupportedNetworks.MAINNET);

    expect(result).toEqual(expect.objectContaining({ spellAddress: OTHER_SPELL, publishedTitle: null }));
  });

  it('treats the address as unpublished when the published list cannot be fetched', async () => {
    (getGithubExecutives as Mock).mockRejectedValue(new Error('github down'));

    const result = await fetchCustomSpell(SPELL, SupportedNetworks.MAINNET);

    expect(result).toEqual(expect.objectContaining({ spellAddress: SPELL, publishedTitle: null }));
  });

  it('returns no spell details for an address that does not answer as a spell', async () => {
    (analyzeSpell as Mock).mockResolvedValue({ executiveHash: undefined });

    const result = await fetchCustomSpell(SPELL, SupportedNetworks.MAINNET);

    expect(result?.spellDetails).toEqual(null);
  });
});
