import { useState } from 'react';
import { SAMPLE_TAILORS } from './sampleData.js';

// Demo sign-in against sample accounts. In production the PIN is checked by the
// server, which also limits wrong attempts; nothing secret lives in the browser.
export default function SignIn({ tr, lang, onLang, onSignIn }) {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    const tailor = SAMPLE_TAILORS.find((x) => x.id === id.trim().toUpperCase() && x.pin === pin);
    if (!tailor) { setError(tr('wrongPin')); return; }
    onSignIn(tailor.id);
  }

  return (
    <div className="tp-signin">
      <div className="tp-brand">
        <svg viewBox="0 0 120 12" aria-hidden="true" className="tp-seam"><line x1="0" y1="6" x2="120" y2="6" /></svg>
        <h1>{tr('appName')}</h1>
        <p>{tr('signInTitle')}</p>
      </div>
      <form onSubmit={submit} className="tp-form" noValidate>
        <label>{tr('employeeId')}
          <input value={id} onChange={(e) => { setId(e.target.value); setError(''); }} autoCapitalize="characters"
            autoComplete="username" inputMode="text" placeholder="T07" />
        </label>
        <label>{tr('pin')}
          <input value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
            type="password" inputMode="numeric" autoComplete="current-password" placeholder="••••" />
        </label>
        {error && <p className="tp-error" role="alert">{error}</p>}
        <button className="tp-primary tp-wide" type="submit">{tr('signIn')}</button>
        <p className="tp-hint">{tr('demoHint')}</p>
      </form>
      <button className="tp-link" onClick={() => onLang(lang === 'en' ? 'ta' : 'en')}>
        {lang === 'en' ? 'தமிழில் காட்டு' : 'Show in English'}
      </button>
    </div>
  );
}
