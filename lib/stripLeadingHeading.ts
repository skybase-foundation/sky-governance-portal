/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

// Kept apart from lib/markdown so pages can use it without bundling the markdown parser.
//
// Removes the h1/h2 that opens a document rendered by markdownToHtml, for pages that already
// show the title themselves.
//
// The heading can hold inline markup, and the serializer leaves "<" and ">" unescaped inside
// attribute values, so the end of the heading cannot be found with a pattern: a "</h1>" in an
// image alt would be taken for the closing tag and the cut would land inside the <img> tag,
// leaving the rest of the alt as live markup. The scan below follows the markup instead. It
// relies on how rehype-stringify writes HTML: a "<" in text is escaped, and attribute values
// are always wrapped in double quotes with any double quote inside them escaped.
export function stripLeadingHeading(html: string): string {
  const tagName = html.startsWith('<h1>') ? 'h1' : html.startsWith('<h2>') ? 'h2' : null;
  if (!tagName) return html;

  const closingTag = `</${tagName}>`;
  let insideTag = false;
  let insideAttributeValue = false;

  for (let i = `<${tagName}>`.length; i < html.length; i++) {
    const char = html[i];

    if (insideAttributeValue) {
      if (char === '"') insideAttributeValue = false;
    } else if (insideTag) {
      if (char === '"') insideAttributeValue = true;
      else if (char === '>') insideTag = false;
    } else if (char === '<') {
      if (html.startsWith(closingTag, i)) return html.slice(i + closingTag.length);
      insideTag = true;
    }
  }

  // No closing tag: not something markdownToHtml wrote, so it is left alone
  return html;
}
