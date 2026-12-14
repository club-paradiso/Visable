// Only the production landing page coalesces styles. The raw, individually
// addressable sources are still copied by Vite and used by every other page.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import postcss from 'postcss';

// Restrict formatting edits to trivia between nodes, never text inside a
// selector, declaration value, custom property, function or quoted string.
// Preserve licences and file-level directives that require their own sheet.
function readSheet(file) {
  const css = postcss.parse(readFileSync(file, 'utf8'), { from: file });
  let separate = false;
  css.walkAtRules((rule) => {
    if (/^(charset|namespace|import)$/i.test(rule.name)) separate = true;
  });
  if (separate) return null;
  css.walk((node) => {
    if (node.type === 'comment' && !/^!|@preserve|copyright|licen[cs]e/i.test(node.text)) {
      node.remove();
      return;
    }
    if (!node.raws.before?.trim()) node.raws.before = '';
    if (node.nodes && !node.raws.after?.trim()) node.raws.after = '';
    if (node.nodes && !node.raws.between?.trim()) node.raws.between = '';
    if (node.type === 'decl' && !node.prop.startsWith('--') && /^\s*:\s*$/.test(node.raws.between)) {
      node.raws.between = ':';
    }
  });
  return css.toString().trim();
}

// Accept only plain local links in the parsed DOM. Non-plain links (integrity,
// media, handlers), inline styles, scripts and all other markup are barriers.
// Outputs sit beside the inputs so relative url() references stay correct.
export function bundleLandingStyles(out) {
  const file = join(out, 'index.html');
  const html = readFileSync(file, 'utf8');
  const dom = new JSDOM(html, { includeNodeLocations: true });
  const groups = [];
  let previous;
  try {
    for (const link of dom.window.document.querySelectorAll('link[rel="stylesheet"][href]')) {
      const local = /^assets\/css\/([\w-]+\.css)(?:\?[\w=.-]+)?$/.exec(link.getAttribute('href'));
      if (!local || link.attributes.length !== 2) continue;
      const css = readSheet(join(out, 'assets/css', local[1]));
      if (!css) continue;
      let sibling = link.previousSibling;
      while (sibling && (sibling.nodeType === 8 || (sibling.nodeType === 3 && !sibling.data.trim()))) {
        sibling = sibling.previousSibling;
      }
      const { startOffset: start, endOffset: end } = dom.nodeLocation(link);
      if (sibling !== previous || !previous) groups.push([]);
      previous = link;
      groups.at(-1).push({ css, start, end });
    }
  } finally {
    dom.window.close();
  }
  let result = '',
    cursor = 0;
  for (const group of groups) {
    if (group.length < 2) continue;
    const css = group.map((sheet) => sheet.css).join('\n');
    const digest = createHash('sha256').update(css).digest('hex').slice(0, 16);
    const name = `assets/css/landing-${digest}.css`;
    writeFileSync(join(out, name), css);
    for (const sheet of group) {
      result += html.slice(cursor, sheet.start);
      if (sheet === group[0]) result += `<link rel="stylesheet" href="${name}">`;
      cursor = sheet.end;
    }
  }
  if (cursor) writeFileSync(file, result + html.slice(cursor));
}
