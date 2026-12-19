import { useState } from 'react';
import Sheet from './Sheet.jsx';
import PartLines from './PartLines.jsx';
import { parseCost } from './stage2.js';
import { linesValid, linesTotalPaise, partsList } from '../shared/parts.js';
import { liveStore } from '../shared/settings.js';
import { formatTime, formatRupees } from '../tailor/rules.js';

// Marking a repair done (BR-05): parts replaced or repaired, each with the price paid, plus the
// mechanic's labour charge and a note (S-08). Service cost = labour + parts.
export default function FixSheet({ ctx, alert, onSave, onClose, now = Date.now() }) {
  const { tr, lang } = ctx;
  const [labour, setLabour] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState([]);
  const [error, setError] = useState(null);
  const [tried, setTried] = useState(false);
  const partsPaise = linesTotalPaise(lines);
  const labourPaise = parseCost(labour.trim()).paise ?? 0;
  function save() {
    setTried(true);
    const { paise, error: e } = parseCost(labour.trim());
    if (e) { setError(e); return; }
    if (!linesValid(lines, partsList(liveStore()))) return;
    onSave({ costPaise: paise + partsPaise, labourPaise: paise, note, parts: lines, machine: alert.machine });
  }
  return (
    <Sheet title={tr('markFixedTitle', { m: alert.machine })} sub={`${alert.tailorName} · ${tr('repairAlert')} · ${tr('since', { t: formatTime(alert.at) })}`}
      onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <div className="tp-form sv-form">
        <h3 className="sv-h3">{tr('partsChanged')} <small className="tp-muted">({tr('optional')})</small></h3>
        <PartLines ctx={ctx} lines={lines} onChange={setLines} now={now} showErrors={tried} />
        <label>{tr('labourLabel')}
          <input value={labour} inputMode="decimal" placeholder="0" aria-invalid={!!error} aria-describedby="fx-help"
            onChange={(e) => { setLabour(e.target.value.replace(/[^\d.]/g, '')); setError(null); }} />
        </label>
        {error ? <p className="tp-error" id="fx-help" role="alert">{tr(error)}</p> : <p className="tp-hint" id="fx-help">{tr('optional')}</p>}
        <label>{tr('noteLabel')}
          <input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        </label>
        <p className="sv-fix-total">{tr('serviceTotal')} <b>{formatRupees(labourPaise + partsPaise, lang)}</b></p>
      </div>
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
        <button type="submit" className="tp-primary">{tr('markFixed')}</button>
      </div>
    </Sheet>
  );
}
