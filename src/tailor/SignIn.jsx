import { BrandMark, Wordmark } from '../shared/Brand.jsx';
import { useState } from 'react';
import { signInCheck } from '../shared/settings.js';

// Demo sign-in against sample accounts. In production the PIN is checked by the
// server, which also limits wrong attempts; nothing secret lives in the browser.
export default function SignIn({ tr, lang, onLang, onSignIn }) {
  const [id, setId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    const tailor = signInCheck('tailor', id, pin);
    if (!tailor) { setError(tr('wrongPin')); return; }
    if (tailor.error) { setError(tr(tailor.error)); return; }
    onSignIn(tailor.id);
  }

  return (
    <div className="tp-signin">
      <div className="tp-brand">
        <BrandMark size={64} onDark={false} />
        <h1 aria-label="TOWEL PRO"><Wordmark height={22} color="var(--tp-navy)" /></h1>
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
