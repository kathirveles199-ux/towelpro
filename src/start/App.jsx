import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark, Wordmark } from '../shared/Brand.jsx';
import { readJSON, writeJSON } from '../shared/bus.js';
import { people } from '../shared/settings.js';
import { signInLimited, askPinReset, startSession, openSessions, openMode, ADMINS, START_LANG_KEY } from '../shared/session.js';
import { MAX_TRIES, LOCK_MINUTES } from '../shared/pin.js';
import { formatTime } from '../tailor/rules.js';

// One sign-in for owner, supervisor and tailor (client's request 21 Dec 2026): one link for everyone;
// the ID + PIN decide which screens open. Anyone already signed in on this device can continue.
const T = {
  title: ['Sign in to TOWEL PRO', 'TOWEL PRO-வில் உள்நுழையவும்'],
  employeeId: ['Employee ID', 'பணியாளர் எண்'],
  pin: ['PIN', 'PIN எண்'],
  signIn: ['Sign in', 'உள்நுழை'],
  wrongPin: ['Employee ID or PIN is wrong. Check and try again.', 'பணியாளர் எண் அல்லது PIN தவறு. சரிபார்த்து மீண்டும் முயலவும்.'],
  triesLeft: ['Tries left before a {m}-minute lock: {n}', '{m} நிமிடப் பூட்டுக்கு முன் மீதமுள்ள முயற்சிகள்: {n}'],
  locked: ['Too many wrong PINs for this ID. Try again after {time}, or tap "Forgot PIN?".', 'இந்த எண்ணுக்குப் பல முறை தவறான PIN. {time}-க்குப் பிறகு முயலவும், அல்லது "PIN மறந்துவிட்டதா?" அழுத்தவும்.'],
  forgot: ['Forgot PIN?', 'PIN மறந்துவிட்டதா?'],
  forgotTitle: ['Ask the owner for a new PIN', 'புதிய PIN-க்கு உரிமையாளரிடம் கேளுங்கள்'],
  forgotHelp: ['Enter your employee ID. The owner sees your request and decides. If approved, the owner gives you a new PIN in person.', 'உங்கள் பணியாளர் எண்ணை உள்ளிடவும். உரிமையாளர் உங்கள் கோரிக்கையைப் பார்த்து முடிவு செய்வார். ஒப்புக்கொண்டால் புதிய PIN-ஐ நேரில் தருவார்.'],
  sendRequest: ['Send request to owner', 'உரிமையாளருக்குக் கோரிக்கை அனுப்பு'],
  back: ['Back to sign in', 'உள்நுழைவுக்குத் திரும்பு'],
  needId: ['Enter your employee ID first.', 'முதலில் உங்கள் பணியாளர் எண்ணை உள்ளிடவும்.'],
  sent: ['Request sent. The owner will decide and, if approved, give you a new PIN in person.', 'கோரிக்கை அனுப்பப்பட்டது. உரிமையாளர் முடிவு செய்து, ஒப்புக்கொண்டால் புதிய PIN-ஐ நேரில் தருவார்.'],
  owner: ["The owner's PIN cannot be reset from here. Contact your TOWEL PRO support person.", 'உரிமையாளரின் PIN-ஐ இங்கிருந்து மீட்டமைக்க முடியாது. உங்கள் TOWEL PRO உதவியாளரைத் தொடர்புகொள்ளவும்.'],
  noMachine: ['You have no machine yet. Ask your supervisor to assign one.', 'உங்களுக்கு இன்னும் இயந்திரம் ஒதுக்கப்படவில்லை. மேற்பார்வையாளரிடம் கேட்கவும்.'],
  continueAs: ['Continue as', 'தொடர'],
  role_admin: ['Owner', 'உரிமையாளர்'],
  role_supervisor: ['Supervisor', 'மேற்பார்வையாளர்'],
  role_tailor: ['Tailor', 'தையல்காரர்'],
  orSignIn: ['Or sign in with another ID', 'அல்லது வேறு எண்ணுடன் உள்நுழையவும்'],
  demoHint: ['Demo: owner A01 / 258036 · supervisor S01 / 567809 · tailor T07 / 124680', 'டெமோ: உரிமையாளர் A01 / 258036 · மேற்பார்வையாளர் S01 / 567809 · தையல்காரர் T07 / 124680'],
};

export default function App() {
  const [lang, setLang] = useState(() => readJSON(START_LANG_KEY, 'en'));
  const tr = (k, v = {}) => T[k][lang === 'ta' ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [forgot, setForgot] = useState(false);
  const [asked, setAsked] = useState('');
  useEffect(() => { document.documentElement.lang = lang; writeJSON(START_LANG_KEY, lang); }, [lang]);
  const nameOf = (s) => (s.role === 'admin' ? ADMINS.find((a) => a.id === s.id)?.name : people().find((p) => p.id === s.id)?.name) ?? s.id;
  const open = openSessions();

  function submit(e) {
    e.preventDefault();
    const r = signInLimited(id, pin);
    if (r.error === 'locked') { setError(tr('locked', { time: formatTime(r.until) })); setNote(''); return; }
    if (r.error === 'wrongPin') { setError(tr('wrongPin')); setNote(r.left <= MAX_TRIES - 2 ? tr('triesLeft', { n: r.left, m: LOCK_MINUTES }) : ''); return; }
    if (r.error) { setError(tr(r.error)); setNote(''); return; }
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
      {forgot ? (
        <form key="forgot" className="tp-form" noValidate onSubmit={(e) => { e.preventDefault(); setAsked(askPinReset(id)); }}>
          <h2 className="tp-forgot-title">{tr('forgotTitle')}</h2>
          <p className="tp-hint">{tr('forgotHelp')}</p>
          <label>{tr('employeeId')}
            <input value={id} onChange={(e) => { setId(e.target.value); setAsked(''); }} autoCapitalize="characters" autoComplete="username" placeholder="T07" />
          </label>
          {asked && <p className={asked === 'sent' ? 'tp-ok' : 'tp-error'} role={asked === 'sent' ? 'status' : 'alert'}>{tr(asked)}</p>}
          {asked !== 'sent' && <button className="tp-primary tp-wide" type="submit">{tr('sendRequest')}</button>}
          <button type="button" className="tp-link" onClick={() => { setForgot(false); setAsked(''); }}>{tr('back')}</button>
        </form>
      ) : (
      <form key="signin" onSubmit={submit} className="tp-form" noValidate>
        <label>{tr('employeeId')}
          <input value={id} onChange={(e) => { setId(e.target.value); setError(''); setNote(''); }} autoCapitalize="characters" autoComplete="username" placeholder="T07" />
        </label>
        <label>{tr('pin')}
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            type="password" inputMode="numeric" autoComplete="current-password" placeholder="••••••" maxLength={6} />
        </label>
        {error && <p className="tp-error" role="alert">{error}{note && <><br />{note}</>}</p>}
        <button className="tp-primary tp-wide" type="submit">{tr('signIn')}</button>
        <button type="button" className="tp-link" onClick={() => { setForgot(true); setError(''); setNote(''); }}>{tr('forgot')}</button>
        <p className="tp-hint">{tr('demoHint')}</p>
      </form>
      )}
      <button className="tp-link" onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>
        {lang === 'en' ? 'தமிழில் காட்டு' : 'Show in English'}
      </button>
    </div>
  );
}
