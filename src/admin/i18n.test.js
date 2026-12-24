import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

// Admin wording falls back to the supervisor's, and admin screens reuse supervisor pop-ups.
// A shared key with different {blanks} would show the blank itself on screen ("Due {d}").
const keys = (file) => Object.fromEntries([...fs.readFileSync(file, 'utf8').matchAll(/^\s*(\w+): \['((?:[^'\\]|\\.)*)'/gm)].map((m) => [m[1], (m[2].match(/\{\w+\}/g) ?? []).sort().join()]));

describe('admin and supervisor wording', () => {
  it('shared keys take the same blanks', () => {
    const admin = keys('src/admin/i18n.js');
    const sup = keys('src/supervisor/i18n.js');
    expect(Object.keys(admin).filter((k) => k in sup && admin[k] !== sup[k])).toEqual([]);
  });
});
