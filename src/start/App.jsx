import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark, Wordmark } from '../shared/Brand.jsx';
import { readJSON, writeJSON } from '../shared/bus.js';
import { people } from '../shared/settings.js';
import { signInLimited, askPinReset, recoverOwner, startSession, openSessions, openMode, ADMINS, START_LANG_KEY } from '../shared/session.js';
import { MAX_TRIES, LOCK_MINUTES } from '../shared/pin.js';
import { formatTime } from '../tailor/rules.js';
import { USES_SERVER, serverSignIn, serverAskPinReset, serverRecoverAdmin } from '../shared/api.js';

// One sign-in for owner, supervisor and tailor (client's request 21 Dec 2026): one link for everyone;
// the ID + PIN decide which screens open. Anyone already signed in on this device can continue.
const T = {
  title: ['Sign in to TOWEL PRO', 'TOWEL PRO-வில் உள்நுழையவும்'],
  employeeId: ['Employee ID', 'பணியாளர் எண்'],
  pin: ['PIN', 'PIN எண்'],
  signIn: ['Sign in', 'உள்நுழை'],
  wrongPin: ['Employee ID or PIN is wrong. Check and try again.', 'பணியாளர் எண் அல்லது PIN தவறு. சரிபார்த்து மீண்டும் முயலவும்.'],
  notOnFactoryNetwork: ['Connect to the factory Wi-Fi to sign in.', 'உள்நுழைய தொழிற்சாலை Wi-Fi-இல் இணையவும்.'],
  noAccess: ['Helpers do not sign in. The supervisor marks your attendance.', 'உதவியாளர்கள் உள்நுழைய வேண்டியதில்லை. மேற்பார்வையாளர் உங்கள் வருகையைக் குறிப்பார்.'],
  offline: ['The TOWEL PRO server is not answering. Check the Wi-Fi, then try again.', 'TOWEL PRO சர்வர் பதிலளிக்கவில்லை. Wi-Fi-ஐச் சரிபார்த்து மீண்டும் முயலவும்.'],
  serverError: ['Something went wrong on the server. Try again; if it happens again, tell the admin.', 'சர்வரில் பிழை. மீண்டும் முயலவும்; மீண்டும் நடந்தால் நிர்வாகியிடம் சொல்லவும்.'],
  badRequest: ['Something went wrong on the server. Try again; if it happens again, tell the admin.', 'சர்வரில் பிழை. மீண்டும் முயலவும்; மீண்டும் நடந்தால் நிர்வாகியிடம் சொல்லவும்.'],
  triesLeft: ['Tries left before a {m}-minute lock: {n}', '{m} நிமிடப் பூட்டுக்கு முன் மீதமுள்ள முயற்சிகள்: {n}'],
  locked: ['Too many wrong PINs for this ID. Try again after {time}, or tap "Forgot PIN?".', 'இந்த எண்ணுக்குப் பல முறை தவறான PIN. {time}-க்குப் பிறகு முயலவும், அல்லது "PIN மறந்துவிட்டதா?" அழுத்தவும்.'],
  forgot: ['Forgot PIN?', 'PIN மறந்துவிட்டதா?'],
  forgotTitle: ['Ask the admin for a new PIN', 'புதிய PIN-க்கு நிர்வாகியிடம் கேளுங்கள்'],
  forgotHelp: ['Enter your employee ID. The admin sees your request and decides. If approved, the admin gives you a new PIN in person.', 'உங்கள் பணியாளர் எண்ணை உள்ளிடவும். நிர்வாகி உங்கள் கோரிக்கையைப் பார்த்து முடிவு செய்வார். ஒப்புக்கொண்டால் புதிய PIN-ஐ நேரில் தருவார்.'],
  sendRequest: ['Send request to admin', 'நிர்வாகிக்குக் கோரிக்கை அனுப்பு'],
  back: ['Back to sign in', 'உள்நுழைவுக்குத் திரும்பு'],
  needId: ['Enter your employee ID first.', 'முதலில் உங்கள் பணியாளர் எண்ணை உள்ளிடவும்.'],
  sent: ['Request sent. The admin will decide and, if approved, give you a new PIN in person.', 'கோரிக்கை அனுப்பப்பட்டது. நிர்வாகி முடிவு செய்து, ஒப்புக்கொண்டால் புதிய PIN-ஐ நேரில் தருவார்.'],
  ownerTitle: ['Admin: use the recovery code', 'நிர்வாகி: மீட்புக் குறியீட்டைப் பயன்படுத்தவும்'],
  ownerHelp: ['Take the printed recovery code from the office safe. It works once.', 'அலுவலகப் பெட்டகத்திலுள்ள அச்சிட்ட மீட்புக் குறியீட்டை எடுக்கவும். அது ஒரு முறை மட்டுமே வேலை செய்யும்.'],
  code: ['Recovery code', 'மீட்புக் குறியீடு'],
  newPin: ['New PIN (6 digits)', 'புதிய PIN (6 எண்கள்)'],
  againPin: ['New PIN again', 'புதிய PIN மீண்டும்'],
  setPin: ['Set new PIN', 'புதிய PIN அமை'],
  mismatch: ['The two PINs are different.', 'இரண்டு PIN-களும் வேறுபடுகின்றன.'],
  pinFormat: ['The new PIN must be exactly 6 digits.', 'புதிய PIN சரியாக 6 எண்களாக இருக்க வேண்டும்.'],
  pinWeak: ['Too easy to guess (like 111111 or 123456). Choose another.', 'எளிதில் ஊகிக்கலாம் (111111, 123456 போல). வேறு எண் தேர்வு செய்யவும்.'],
  wrongCode: ['That recovery code is wrong. Check the printed sheet and try again.', 'மீட்புக் குறியீடு தவறு. அச்சிட்ட தாளைச் சரிபார்த்து மீண்டும் முயலவும்.'],
  noCode: ['No recovery code is ready (none printed, or it was already used). Contact your TOWEL PRO support person.', 'மீட்புக் குறியீடு இல்லை (அச்சிடப்படவில்லை, அல்லது ஏற்கனவே பயன்படுத்தப்பட்டது). உங்கள் TOWEL PRO உதவியாளரைத் தொடர்புகொள்ளவும்.'],
  codeLocked: ['Too many wrong codes. Try again after {time}.', 'பல முறை தவறான குறியீடு. {time}-க்குப் பிறகு முயலவும்.'],
  recovered: ['New PIN set. The recovery code is now used up: sign in, then print a new one in Settings.', 'புதிய PIN அமைக்கப்பட்டது. மீட்புக் குறியீடு இனி வேலை செய்யாது: உள்நுழைந்து அமைப்புகளில் புதியதை அச்சிடவும்.'],
  noMachine: ['You have no machine yet. Ask your supervisor to assign one.', 'உங்களுக்கு இன்னும் இயந்திரம் ஒதுக்கப்படவில்லை. மேற்பார்வையாளரிடம் கேட்கவும்.'],
  continueAs: ['Continue as', 'தொடர'],
  role_admin: ['Admin', 'நிர்வாகி'],
  role_supervisor: ['Supervisor', 'மேற்பார்வையாளர்'],
  role_tailor: ['Tailor', 'தைப்பவர்'],
  orSignIn: ['Or sign in with another ID', 'அல்லது வேறு எண்ணுடன் உள்நுழையவும்'],
  demoHint: ['Demo: admin A01 / 258036 · supervisor S01 / 567809 · tailor T07 / 124680', 'டெமோ: நிர்வாகி A01 / 258036 · மேற்பார்வையாளர் S01 / 567809 · தைப்பவர் T07 / 124680'],
};

export default function App() {
  const [lang, setLang] = useState(() => readJSON(START_LANG_KEY, 'en'));
  const tr = (k, v = {}) => (T[k] ?? T.serverError)[lang === 'ta' ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [forgot, setForgot] = useState(false);
  const [asked, setAsked] = useState('');
  const [rec, setRec] = useState({ code: '', pin: '', again: '' });
  const [recMsg, setRecMsg] = useState(null);
  async function recover(e) {
    e.preventDefault();
    const r = USES_SERVER ? await serverRecoverAdmin(id, rec.code, rec.pin, rec.again) : await recoverOwner(id, rec.code, rec.pin, rec.again);
    if (r === 'done') { setRecMsg({ ok: true, text: tr('recovered') }); setRec({ code: '', pin: '', again: '' }); setPin(''); return; }
    setRecMsg({ ok: false, text: r.error === 'locked' ? tr('codeLocked', { time: formatTime(r.until) }) : tr(r.error) });
  }
  const pinInput = (k) => ({ value: rec[k], type: 'password', inputMode: 'numeric', autoComplete: 'new-password', placeholder: '••••••', maxLength: 6,
    onChange: (e) => { setRec({ ...rec, [k]: e.target.value.replace(/\D/g, '').slice(0, 6) }); setRecMsg(null); } });
  const backToSignIn = () => { setForgot(false); setAsked(''); setRecMsg(null); setRec({ code: '', pin: '', again: '' }); };
  useEffect(() => { document.documentElement.lang = lang; writeJSON(START_LANG_KEY, lang); }, [lang]);
  const nameOf = (s) => (s.role === 'admin' ? ADMINS.find((a) => a.id === s.id)?.name : people().find((p) => p.id === s.id)?.name) ?? s.id;
  const open = openSessions();

  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    // Factory build: the server checks the PIN; the demo checks it in the browser.
    const r = USES_SERVER ? await serverSignIn(id, pin) : signInLimited(id, pin);
    setBusy(false);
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
      {forgot && asked === 'owner' ? (
        <form key="owner" className="tp-form" noValidate onSubmit={recover}>
          <h2 className="tp-forgot-title">{tr('ownerTitle')} · {id.trim().toUpperCase()}</h2>
          <p className="tp-hint">{tr('ownerHelp')}</p>
          {!recMsg?.ok && <>
            <label>{tr('code')}
              <input value={rec.code} onChange={(e) => { setRec({ ...rec, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) }); setRecMsg(null); }}
                autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} placeholder="XXXX-XXXX-XXXX" />
            </label>
            <label>{tr('newPin')}<input {...pinInput('pin')} /></label>
            <label>{tr('againPin')}<input {...pinInput('again')} /></label>
          </>}
          {recMsg && <p className={recMsg.ok ? 'tp-ok' : 'tp-error'} role={recMsg.ok ? 'status' : 'alert'}>{recMsg.text}</p>}
          {!recMsg?.ok && <button className="tp-primary tp-wide" type="submit">{tr('setPin')}</button>}
          <button type="button" className="tp-link" onClick={backToSignIn}>{tr('back')}</button>
        </form>
      ) : forgot ? (
        <form key="forgot" className="tp-form" noValidate onSubmit={async (e) => { e.preventDefault(); setAsked(USES_SERVER ? await serverAskPinReset(id) : askPinReset(id)); }}>
          <h2 className="tp-forgot-title">{tr('forgotTitle')}</h2>
          <p className="tp-hint">{tr('forgotHelp')}</p>
          <label>{tr('employeeId')}
            <input value={id} onChange={(e) => { setId(e.target.value); setAsked(''); }} autoCapitalize="characters" autoComplete="username" placeholder="T07" />
          </label>
          {asked && <p className={asked === 'sent' ? 'tp-ok' : 'tp-error'} role={asked === 'sent' ? 'status' : 'alert'}>{tr(asked)}</p>}
          {asked !== 'sent' && <button className="tp-primary tp-wide" type="submit">{tr('sendRequest')}</button>}
          <button type="button" className="tp-link" onClick={backToSignIn}>{tr('back')}</button>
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
        <button className="tp-primary tp-wide" type="submit" disabled={busy} aria-busy={busy}>{tr('signIn')}</button>
        <button type="button" className="tp-link" onClick={() => { setForgot(true); setError(''); setNote(''); }}>{tr('forgot')}</button>
        {!USES_SERVER && <p className="tp-hint">{tr('demoHint')}</p>}
      </form>
      )}
      <button className="tp-link" onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>
        {lang === 'en' ? 'தமிழில் காட்டு' : 'Show in English'}
      </button>
    </div>
  );
}
