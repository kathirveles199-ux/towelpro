import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { STYLE_NAMES, getStyle, setStyle, play } from './sounds.js';

const L = {
  title: ['Sound style', 'ஒலி வகை'],
  help: ['Each event has its own sound. Pick a style; it plays a sample.', 'ஒவ்வொரு நிகழ்வுக்கும் தனி ஒலி. வகையைத் தேர்வுசெய்யவும்; மாதிரி ஒலிக்கும்.'],
  factory: ['Factory floor', 'தொழிற்சாலை ஒலி'], modern: ['Modern', 'நவீனம்'], nature: ['Nature', 'இயற்கை'],
  bell: ['Bell', 'மணி'], glass: ['Glass chime', 'கண்ணாடி மணி'], musicbox: ['Music box', 'இசைப் பெட்டி'], temple: ['Temple bell', 'கோயில் மணி'],
  vibraphone: ['Vibraphone', 'வைப்ராஃபோன்'], kalimba: ['Kalimba', 'கலிம்பா'], marimba: ['Marimba', 'மரிம்பா'], steeldrum: ['Steel drum', 'ஸ்டீல் டிரம்'],
  off: ['Off', 'அணை'],
};

// Choose the sound style for this device. Will move to Settings when the admin screens are built.
export default function SoundPicker({ lang }) {
  const [style, set] = useState(getStyle);
  const tr = (k) => L[k][lang === 'ta' ? 1 : 0];
  return (
    <details className="tp-demo tp-soundpick">
      <summary><Volume2 size={18} aria-hidden="true" /> {tr('title')}: {tr(style)}</summary>
      <p className="tp-muted">{tr('help')}</p>
      <div className="tp-demo-row" role="radiogroup" aria-label={tr('title')}>
        {STYLE_NAMES.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={style === s} className={`tp-outline${style === s ? ' on' : ''}`}
            onClick={() => { set(s); setStyle(s); play('hourEnd', s); }}>{tr(s)}</button>
        ))}
      </div>
    </details>
  );
}
