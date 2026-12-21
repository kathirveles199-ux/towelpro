import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark, Wordmark } from '../shared/Brand.jsx';
import { readJSON, writeJSON } from '../shared/bus.js';
import { people } from '../shared/settings.js';
import { signInAny, startSession, openSessions, openMode, ADMINS, START_LANG_KEY } from '../shared/session.js';

// One sign-in for owner, supervisor and tailor (client's request 21 Dec 2026): one link for everyone;
// the ID + PIN decide which screens open. Anyone already signed in on this device can continue.
const T = {
  title: ['Sign in to TOWEL PRO', 'TOWEL PRO-வில் உள்நுழையவும்'],
  employeeId: ['Employee ID', 'பணியாளர் எண்'],
  pin: ['PIN', 'PIN எண்'],
  signIn: ['Sign in', 'உள்நுழை'],
  wrongPin: ['Employee ID or PIN is wrong. Check and try again.', 'பணியாளர் எண் அல்லது PIN தவறு. சரிபார்த்து மீண்டும் முயலவும்.'],
  noMachine: ['You have no machine yet. Ask your supervisor to assign one.', 'உங்களுக்கு இன்னும் இயந்திரம் ஒதுக்கப்படவில்லை. மேற்பார்வையாளரிடம் கேட்கவும்.'],
  continueAs: ['Continue as', 'தொடர'],
  role_admin: ['Owner', 'உரிமையாளர்'],
  role_supervisor: ['Supervisor', 'மேற்பார்வையாளர்'],
  role_tailor: ['Tailor', 'தையல்காரர்'],
  orSignIn: ['Or sign in with another ID', 'அல்லது வேறு எண்ணுடன் உள்நுழையவும்'],
  demoHint: ['Demo: owner A01 / 2580 · supervisor S01 / 5678 · tailor T07 / 1234', 'டெமோ: உரிமையாளர் A01 / 2580 · மேற்பார்வையாளர் S01 / 5678 · தையல்காரர் T07 / 1234'],
};

export default function App() {
  const [lang, setLang] = useState(() => readJSON(START_LANG_KEY, 'en'));
  const tr = (k) => T[k][lang === 'ta' ? 1 : 0];
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { document.documentElement.lang = lang; writeJSON(START_LANG_KEY, lang); }, [lang]);
  const nameOf = (s) => (s.role === 'admin' ? ADMINS.find((a) => a.id === s.id)?.name : people().find((p) => p.id === s.id)?.name) ?? s.id;
  const open = openSessions();

  function submit(e) {
    e.preventDefault();
    const r = signInAny(id, pin);
    if (r.error) { setError(tr(r.error)); return; }
    startSession(r.role, r.id, lang);
    openMode(r.role);
  }

  return (
    <div className="tp-signin">
      <div className="tp-brand">
        <BrandMark size={64} onDark={false} />
        <h1 aria-label="TOWEL PRO"><Wordmark height={22} color="var(--tp-navy)" /></h1>
        <p>{tr('title')}</p>
      </div>
      {open.length > 0 && (
        <ul className="tp-continue">
          {open.map((s) => (
            <li key={s.role}>
              <button className="tp-outline tp-wide" onClick={() => openMode(s.role)}>
                <span>{tr('continueAs')} <b>{nameOf(s)}</b> <small>{s.id} · {tr(`role_${s.role}`)}</small></span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
          <li className="tp-hint">{tr('orSignIn')}</li>
        </ul>
      )}
      <form onSubmit={submit} className="tp-form" noValidate>
        <label>{tr('employeeId')}
          <input value={id} onChange={(e) => { setId(e.target.value); setError(''); }} autoCapitalize="characters" autoComplete="username" placeholder="T07" />
        </label>
        <label>{tr('pin')}
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            type="password" inputMode="numeric" autoComplete="current-password" placeholder="••••" />
        </label>
        {error && <p className="tp-error" role="alert">{error}</p>}
        <button className="tp-primary tp-wide" type="submit">{tr('signIn')}</button>
        <p className="tp-hint">{tr('demoHint')}</p>
      </form>
      <button className="tp-link" onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>
        {lang === 'en' ? 'தமிழில் காட்டு' : 'Show in English'}
      </button>
    </div>
  );
}
