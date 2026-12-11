/*

SPDX-FileCopyrightText: © 2023 Dai Foundation <www.daifoundation.org>

SPDX-License-Identifier: AGPL-3.0-or-later

*/

import remarkGfm from 'remark-gfm';

import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import remarkRehype from 'remark-rehype';
import rehypeSanitize from 'rehype-sanitize';

// The HTML these helpers return is rendered with dangerouslySetInnerHTML, and rehype-sanitize
// is what makes that safe. Nothing may edit the serialized string in a way that can land
// inside an attribute value: the serializer leaves "<" and ">" unescaped there, so a pattern
// such as "<a href" or "</h1>" can match text that an author put in an image alt or a link
// title, and the edit then breaks out of the attribute after sanitization already ran.
// Changes to the markup are made on the tree, before it is serialized.

type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

function openLinksInNewTab(node: HastNode): void {
  if (node.type === 'element' && node.tagName === 'a' && node.properties?.href !== undefined) {
    node.properties.target = '_blank';
    node.properties.rel = ['noopener', 'noreferrer'];
  }
  node.children?.forEach(openLinksInNewTab);
}

// Runs after the sanitizer, so the attributes it sets are not subject to the sanitize schema
function rehypeOpenLinksInNewTab() {
  return (tree: HastNode): void => openLinksInNewTab(tree);
}

export async function markdownToHtml(markdown: string, limited?: boolean): Promise<string> {
  const optionsSanitize = limited ? { tagNames: ['a', 'ul', 'li', 'strong', 'em', 'b'] } : {};
  const result = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeSanitize, optionsSanitize)
    .use(rehypeOpenLinksInNewTab)
    .use(rehypeStringify)
    .process(markdown);
  return result.toString();
}
