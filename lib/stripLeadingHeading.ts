/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

// Kept apart from lib/markdown so pages can use it without bundling the markdown parser.
//
// Removes the h1/h2 that opens a document rendered by markdownToHtml, for pages that already
// show the title themselves. It only matches a heading made of plain text: with no "<" between
// the tags the match cannot start or end inside an attribute value, so what is removed is
// always one whole element. A leading heading with inline markup (a link, an image, code) is
// left in place.
export function stripLeadingHeading(html: string): string {
  return html.replace(/^<h1>[^<]*<\/h1>|^<h2>[^<]*<\/h2>/, '');
}
