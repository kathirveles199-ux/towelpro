import { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { soundOn, setSoundOn, play } from './sounds.js';

const L = { on: ['Sound on', 'ஒலி இயக்கத்தில்'], off: ['Sound off', 'ஒலி அணைக்கப்பட்டது'] };

// Sound on/off for this device. Will move to Settings when the admin screens are built.
export default function SoundPicker({ lang }) {
  const [on, set] = useState(soundOn);
  const tr = (k) => L[k][lang === 'ta' ? 1 : 0];
  return (
    <button type="button" className="tp-outline tp-sound-toggle" aria-pressed={on}
      onClick={() => { const next = !on; set(next); setSoundOn(next); if (next) play('saved', true); }}>
      {on ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />} {tr(on ? 'on' : 'off')}
    </button>
  );
}
