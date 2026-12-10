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

  // One digit changed while the casing, and so the checksum, was left as it was
  const ALTERED_SPELL = `${SPELL.slice(0, -1)}e`;

  // Each row is wrapped so that it.each passes the array case as one argument
  it.each([[undefined], [''], ['not-an-address'], ['0x1234'], [`${SPELL}00`], [['a', 'b']], [ALTERED_SPELL]])(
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

  it('says the list was checked when it was', async () => {
    expect((await fetchCustomSpell(SPELL, SupportedNetworks.MAINNET))?.publishedListChecked).toEqual(true);
    expect((await fetchCustomSpell(OTHER_SPELL, SupportedNetworks.MAINNET))?.publishedListChecked).toEqual(
      true
    );
  });

  // getGithubExecutives answers with an empty list when it cannot read the index
  it.each([
    ['is empty', () => (getGithubExecutives as Mock).mockResolvedValue([])],
    ['cannot be fetched', () => (getGithubExecutives as Mock).mockRejectedValue(new Error('github down'))]
  ])('reports the list as not checked when it %s', async (_name, arrange) => {
    arrange();

    const result = await fetchCustomSpell(SPELL, SupportedNetworks.MAINNET);

    expect(result).toEqual(
      expect.objectContaining({ spellAddress: SPELL, publishedTitle: null, publishedListChecked: false })
    );
  });

  it.each([
    ['lowercase', SPELL.toLowerCase()],
    ['uppercase', `0x${SPELL.slice(2).toUpperCase()}`]
  ])('accepts a %s address, which carries no checksum', async (_name, address) => {
    expect((await fetchCustomSpell(address, SupportedNetworks.MAINNET))?.spellAddress).toEqual(SPELL);
  });

  it('returns no spell details for an address that does not answer as a spell', async () => {
    (analyzeSpell as Mock).mockResolvedValue({ executiveHash: undefined });

    const result = await fetchCustomSpell(SPELL, SupportedNetworks.MAINNET);

    expect(result?.spellDetails).toEqual(null);
  });
});
