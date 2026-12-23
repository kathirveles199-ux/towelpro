import { useState } from 'react';
import Sheet from './Sheet.jsx';
import PartLines, { linesReady } from './PartLines.jsx';
import { parseCost } from './stage2.js';
import { linesTotalPaise } from '../shared/parts.js';
import { USES_SERVER } from '../shared/api.js';
import { formatTime, formatRupees } from '../tailor/rules.js';

// Marking a repair done (BR-05): parts replaced or repaired, each with the price paid, plus the
// mechanic's labour charge and a note (S-08). Service cost = labour + parts.
// stock / onReceive: parts in stock, and "Received now" for a part bought on the spot (see PartLines).
export default function FixSheet({ ctx, alert, onSave, onClose, stock, onReceive }) {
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
    if (!linesReady(lines, stock)) return;
    onSave({ costPaise: paise + partsPaise, labourPaise: paise, note, parts: lines, machine: alert.machine });
  }
  return (
    <Sheet title={tr('markFixedTitle', { m: alert.machine })} sub={`${alert.tailorName} · ${tr('repairAlert')} · ${tr('since', { t: formatTime(alert.at) })}`}
      onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <div className="tp-form sv-form">
        {/* Factory build: stock is not on the server yet, so parts are not asked (they would not be saved). */}
        {!USES_SERVER && <>
          <h3 className="sv-h3">{tr('partsChanged')} <small className="tp-muted">({tr('optional')})</small></h3>
          <PartLines ctx={ctx} lines={lines} onChange={setLines} showErrors={tried} stock={stock} onReceive={onReceive} machine={alert.machine} />
        </>}
        <label>{tr('labourLabel')}
          <input value={labour} inputMode="decimal" placeholder="0" aria-invalid={!!error} aria-describedby="fx-help"
            onChange={(e) => { setLabour(e.target.value.replace(/[^\d.]/g, '')); setError(null); }} />
        </label>
        {error ? <p className="tp-error" id="fx-help" role="alert">{tr(error)}</p> : <p className="tp-hint" id="fx-help">{tr('costOptional')}</p>}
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
