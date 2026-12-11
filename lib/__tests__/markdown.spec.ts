/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import { vi } from 'vitest';
import { markdownToHtml } from '../markdown';
import { stripLeadingHeading } from '../stripLeadingHeading';

// The global test setup stubs the markdown libraries; this suite needs the real pipeline
vi.unmock('unified');
vi.unmock('remark-parse');
vi.unmock('remark-gfm');
vi.unmock('remark-rehype');
vi.unmock('rehype-sanitize');
vi.unmock('rehype-stringify');

// The elements a browser builds from the HTML, as "tag" or "tag[attribute names]"
const elementsOf = (html: string): string[] => {
  const container = document.createElement('div');
  container.innerHTML = html;
  return [...container.querySelectorAll('*')].map(element => {
    const attributes = element.getAttributeNames().sort();
    return attributes.length
      ? `${element.tagName.toLowerCase()}[${attributes.join(',')}]`
      : element.tagName.toLowerCase();
  });
};

describe('markdownToHtml', () => {
  it('opens links in a new tab without access to the opener', async () => {
    const html = await markdownToHtml('[Sky](https://sky.money)');

    expect(html).toEqual(
      '<p><a href="https://sky.money" target="_blank" rel="noopener noreferrer">Sky</a></p>'
    );
  });

  it('does so in limited mode too', async () => {
    const html = await markdownToHtml('# Title\n\n[Sky](https://sky.money)', true);

    expect(elementsOf(html)).toEqual(['a[href,rel,target]']);
  });

  it('still drops what the sanitizer drops', async () => {
    const html = await markdownToHtml(
      '<script>alert(1)</script>\n\n<meta http-equiv="refresh" content="0;url=//evil.example">\n\n[x](javascript:alert(1))'
    );

    expect(html).not.toMatch(/<script|<meta|javascript:/);
  });

  // Regression (APP-704): link attributes used to be added by rewriting "<a href" in the
  // serialized HTML. The same text inside an attribute value was rewritten too, and the quote
  // that was inserted closed the attribute, turning the rest of it into live markup.
  describe('text that looks like markup inside attribute values', () => {
    it.each([
      [
        'an image alt containing "<a href"',
        '![x <a href><style>*{display:none}</style>](https://e.com/a.png)',
        ['p', 'img[alt,src]']
      ],
      [
        'a link title containing "<a href"',
        '[t](https://e.com "x <a href y <meta http-equiv=refresh content=0;url=//evil.example>")',
        ['p', 'a[href,rel,target,title]']
      ],
      [
        'an image alt containing "<img" next to a real image',
        '![<img src=x onerror=alert(1)>](https://e.com/a.png) ![b](https://e.com/b.png)',
        ['p', 'img[alt,src]', 'img[alt,src]']
      ]
    ])('keeps %s inside the attribute', async (_name, markdown, expected) => {
      const html = await markdownToHtml(markdown);

      expect(elementsOf(html)).toEqual(expected);
    });
  });
});

describe('stripLeadingHeading', () => {
  it('removes a leading h1 or h2', () => {
    expect(stripLeadingHeading('<h1>Title</h1>\n<p>Body</p>')).toEqual('\n<p>Body</p>');
    expect(stripLeadingHeading('<h2>Title</h2>\n<p>Body</p>')).toEqual('\n<p>Body</p>');
  });

  it('leaves headings that are not at the start', () => {
    const html = '<p>Body</p>\n<h1>Title</h1>';

    expect(stripLeadingHeading(html)).toEqual(html);
  });

  it('removes only the first heading', () => {
    expect(stripLeadingHeading('<h1>One</h1><h1>Two</h1>')).toEqual('<h1>Two</h1>');
  });

  it('leaves a heading that is never closed', () => {
    expect(stripLeadingHeading('<h1>Title <img alt="</h1>">')).toEqual('<h1>Title <img alt="</h1>">');
  });

  it.each([
    ['inline code', '# Rate change for `ETH-A`'],
    ['emphasis', '# **Bold** title'],
    ['a link', '# Title with a [link](https://sky.money "a > b")'],
    ['an autolink', '# See www.example.com'],
    ['an image', '# Title ![logo](https://e.com/a.png)']
  ])('removes a leading heading that holds %s', async (_name, heading) => {
    const html = await markdownToHtml(`${heading}\n\nBody`);

    expect(stripLeadingHeading(html)).toEqual('\n<p>Body</p>');
  });

  // Regression (APP-704): the first pattern matched up to a "</h1>" found inside an image alt,
  // which removed the start of the <img> tag and left the rest of the alt as live markup.
  it.each([
    [
      'a closing tag',
      'x ![</h1>\n<meta http-equiv=refresh content=0;url=//evil.example>](a.png)\n===\n\nbody'
    ],
    [
      'a quote and a closing tag',
      'x ![a" </h1><style>*{display:none}</style>](a.png "t\\" </h1><meta>")\n===\n\nbody'
    ]
  ])('removes the whole heading when an attribute in it contains %s', async (_name, markdown) => {
    const html = await markdownToHtml(markdown);

    expect(elementsOf(html)).toEqual(['h1', expect.stringMatching(/^img\[/), 'p']);
    expect(elementsOf(stripLeadingHeading(html))).toEqual(['p']);
  });
});
