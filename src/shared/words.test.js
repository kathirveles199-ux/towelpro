// The Tamil wording the client chose (words sheet, 23 Dec 2026). Old words must not come back.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const FILES = ['src/start/App.jsx', 'src/tailor/i18n.js', 'src/supervisor/i18n.js', 'src/admin/i18n.js'];
const OLD = {
  தையல்கார: 'தைப்பவர் (tailor, without gender)', தையலர்: 'தைப்பவர்', உரிமையாள: 'நிர்வாகி (admin)', ஷிஃப்ட்: 'ஷிப்ட்',
  அனுப்புதல்: 'டெலிவரி (delivery)', பணியை: 'ஷிப்டை (shift)', மணியை: 'மணி நேரத்தை (hour)', மணியில்: 'மணி நேரத்தில்',
};
describe('wording', () => {
  it.each(FILES)('%s uses the chosen Tamil words', (f) => {
    const text = readFileSync(f, 'utf8');
    expect(Object.keys(OLD).filter((w) => text.includes(w)).map((w) => `${w} → ${OLD[w]}`)).toEqual([]);
  });
  it.each(FILES.slice(1))('%s has each key once, and the same {values} in both languages', (f) => {
    const rows = [...readFileSync(f, 'utf8').matchAll(/(?:^ {2}|\], )(\w+): \['((?:[^'\\]|\\.)*)', '((?:[^'\\]|\\.)*)'/gm)];
    const seen = new Set(); const twice = []; const odd = [];
    for (const [, k, en, ta] of rows) {
      if (seen.has(k)) twice.push(k); seen.add(k);
      const v = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
      if (v(en) !== v(ta)) odd.push(k);
    }
    expect({ twice, odd }).toEqual({ twice: [], odd: [] });
  });
});
