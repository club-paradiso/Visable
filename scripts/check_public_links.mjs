// Resolve known public URL builders without evaluating application code. Match a
// builder at the occurrence, not the basename: a literal href="ko.json" must fail.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function resolveCandidate(file, text, at, name) {
  const before = text.slice(0, at);
  const after = text.slice(at + name.length + 2);
  const prefix = pattern => text.match(pattern)?.[1]?.replace(/^\.\//, '');
  const withBase = base => base ? [base + name] : null;

  switch (file) {
    case 'index.html':
      if (/\bfiles:\s*\{[^}]*:\s*$/.test(before))
        return withBase(prefix(/const I18N_BASE_PATH = '([^']+)'/));
      break;
    case 'assets/js/pages/ai-main.js':
      if (name === 'ko.json' && /(?:\{ ko: |files\.ko \|\| )$/.test(before))
        return withBase(prefix(/fetchJson\('([^']+)' \+ \(files\.ko/));
      break;
    case 'assets/js/f4-route-guide.js':
      if (/var FILES = \{[^}]*:\s*$/.test(before))
        return withBase(prefix(/var DATA_BASE = '([^']+)'/));
      break;
    case 'assets/js/form-documents.js':
      // Suggested download filename. The link target is a generated Blob.
      if (name === 'attachments.txt' && before.endsWith("download:") &&
          text.includes('manifestUrl = URL.createObjectURL(new Blob(') &&
          text.includes('manifest.href = manifestUrl;')) return [];
      break;
    case 'assets/js/manual-reader.js':
      if (before.endsWith('fetchJson(BASE + ')) return withBase(prefix(/const BASE = '([^']+)'/));
      break;
    case 'assets/js/immigration-checklists.js':
      if (/var files = \[[^\]]*$/.test(before)) return withBase(prefix(/var base = '([^']+)'/));
      if (before.endsWith('exportFile(state.procedure + ')) return []; // generated download name
      break;
    case 'assets/js/preparation-app.js': {
      const dir = before.match(/fetch\('([^']+)'\s*\+\s*task\.procedure\s*\+\s*$/)?.[1];
      if (dir) return ['extension', 'registration'].map(procedure => dir + procedure + name);
      break;
    }
    case 'assets/js/hikorea-reservation-helper.js':
      if (before.endsWith('file: ')) {
        if (/^, available: false\b/.test(after) && text.includes('if (!shot.available) return')) return [];
        if (/^, available: true\b/.test(after)) return withBase(prefix(/var SHOT_DIR = '([^']+)'/));
      }
      break;
    case 'assets/js/preparation-offline.js': {
      const coin = text.match(/\.\.\.\[([^\]]+)\]\.map\(n => '([^']+)' \+ n\)/);
      if (coin && at >= coin.index && at < coin.index + coin[0].length)
        return name === coin[2] ? [] : [coin[2] + name];
      break;
    }
  }
  return null; // unclassified literals remain required paths
}

// Include absolute-root links and Vite-generated filenames on the built pages.
// JSDOM's default mode does not execute code or load resources.
export function htmlPaths(dir, pages) {
  const paths = new Set();
  const site = 'https://visable.invalid';
  for (const page of pages) {
    const { window } = new JSDOM(readFileSync(join(dir, page), 'utf8'), { url: site + '/' + page });
    for (const attr of ['href', 'src', 'poster', 'action']) {
      for (const el of window.document.querySelectorAll('[' + attr + ']')) {
        const url = new URL(el.getAttribute(attr), window.document.baseURI);
        if (url.origin === site) paths.add(url.pathname);
      }
    }
    window.close();
  }
  return paths;
}
