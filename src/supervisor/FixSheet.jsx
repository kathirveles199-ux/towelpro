import { useState } from 'react';
import Sheet from './Sheet.jsx';
import { parseCost } from './stage2.js';
import { formatTime } from '../tailor/rules.js';

// Marking a repair done (BR-05), with the optional service cost and a note (S-08).
export default function FixSheet({ ctx, alert, onSave, onClose }) {
  const { tr } = ctx;
  const [cost, setCost] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  function save() {
    const { paise, error: e } = parseCost(cost.trim());
    if (e) { setError(e); return; }
    onSave({ costPaise: paise, note });
  }
  return (
    <Sheet title={tr('markFixedTitle', { m: alert.machine })} sub={`${alert.tailorName} · ${tr('repairAlert')} · ${tr('since', { t: formatTime(alert.at) })}`}
      onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <div className="tp-form sv-form">
        <label>{tr('serviceCostLabel')}
          <input value={cost} inputMode="decimal" placeholder="0" aria-invalid={!!error} aria-describedby="fx-help"
            onChange={(e) => { setCost(e.target.value.replace(/[^\d.]/g, '')); setError(null); }} />
        </label>
        {error ? <p className="tp-error" id="fx-help" role="alert">{tr(error)}</p> : <p className="tp-hint" id="fx-help">{tr('optional')}</p>}
        <label>{tr('noteLabel')}
          <input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
        <button type="submit" className="tp-primary">{tr('markFixed')}</button>
      </div>
    </Sheet>
  );
}
