import { useState } from 'react';
import { PackageCheck, Truck, CheckCircle2, ClipboardCheck, AlertTriangle } from 'lucide-react';
import Sheet from './Sheet.jsx';
import { JOB_ORDERS, handoverFlow, validateReady, validateDispatch, validateCount, validateDamage, DAMAGE_REASONS } from './stage2.js';
import { people } from '../shared/settings.js';
import { formatTime } from '../tailor/rules.js';

// Production Handover (S-13 to S-15): for each job order, arrival → stitching → to complete →
// ready to dispatch → dispatched. The supervisor marks packed pieces ready, and records dispatches.
export default function Handover({ ctx, floor, now, handover, actions, jobs = JOB_ORDERS }) {
  const { tr, lang } = ctx;
  const [billNo, setBillNo] = useState((jobs.find((j) => j.active) ?? jobs[0]).billNo);
  const [sheet, setSheet] = useState(null); // 'ready' | 'dispatch' | 'count' | 'damage'
  const job = jobs.find((j) => j.billNo === billNo) ?? jobs[0];
  const flow = handoverFlow(job, floor, now, handover);
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const fmt = (n) => n.toLocaleString(loc);
  const date = (t) => new Date(t).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
  const T = flow.totals;
  const steps = [
    ['arrival', T.received, T.received !== T.quantity ? tr('billVsCounted', { b: fmt(T.quantity), n: fmt(T.quantity - T.received) }) : tr('received', { d: date(new Date(`${job.received}T00:00`)) })],
    ['stitching', T.stitched, `${tr('approved')} ${fmt(T.approved)}${T.damaged ? ` · ${tr('damagedN', { n: fmt(T.damaged) })}` : ''}`],
    ['toComplete', T.toComplete, ''],
    ['readyToDispatch', T.ready, ''],
    ['dispatched', T.dispatched, ''],
  ];

  return (
    <>
      <section className="tp-section">
        <h2>{tr('handover')}</h2>
        <div className="sv-chips" role="group" aria-label={tr('billNo')}>
          {jobs.map((j) => (
            <button key={j.billNo} className={billNo === j.billNo ? 'on' : ''} aria-pressed={billNo === j.billNo} onClick={() => setBillNo(j.billNo)}>
              {tr('bill')} {j.billNo} · {j.active ? tr('activeOrder') : j.queued ? tr('queuedOrder') : handoverFlow(j, floor, now, handover).complete ? tr('completeOrder') : tr('stitchingDone')}
            </button>
          ))}
        </div>
        <p className="sv-job-head"><b>{tr('bill')} {job.billNo}</b> · {job.company}</p>

        <ol className="sv-flow">
          {steps.map(([k, n, sub]) => (
            <li key={k} className={`is-${k}`}>
              <span>{tr(k)}</span>
              <b>{fmt(n)}</b>
              <small>{sub || '\u00a0'}</small>
              <i style={{ width: `${Math.min(100, (n / T.quantity) * 100)}%` }} aria-hidden="true" />
            </li>
          ))}
        </ol>

        <div className="sv-sheet-actions sv-qc-actions">
          <button className="tp-outline" onClick={() => setSheet('count')}><ClipboardCheck size={18} aria-hidden="true" /> {tr('countArrival')}</button>
          <button className="tp-outline" disabled={!flow.items.some((i) => i.canDamage > 0)} onClick={() => setSheet('damage')}><AlertTriangle size={18} aria-hidden="true" /> {tr('recordDamage')}</button>
        </div>
        {flow.complete ? (
          <p className="sv-complete" role="status"><CheckCircle2 size={20} aria-hidden="true" /> {tr('jobComplete')}</p>
        ) : (
          <div className="sv-sheet-actions sv-hand-actions">
            <button className="tp-outline" disabled={!flow.items.some((i) => i.canMarkReady > 0)} onClick={() => setSheet('ready')}>
              <PackageCheck size={18} aria-hidden="true" /> {tr('markReady')}
            </button>
            <button className="tp-primary" disabled={!flow.items.some((i) => i.canDispatch > 0)} onClick={() => setSheet('dispatch')}>
              <Truck size={18} aria-hidden="true" /> {tr('recordDispatch')}
            </button>
          </div>
        )}
      </section>

      <section className="tp-section">
        <div className="sv-scroll">
          <table className="sv-items">
            <thead>
              <tr><th>{tr('item')}</th><th>{tr('orderedShort')}</th><th>{tr('countedShort')}</th><th>{tr('stitchedShort')}</th><th>{tr('approved')}</th><th>{tr('damaged')}</th><th>{tr('toComplete')}</th><th>{tr('readyToDispatch')}</th><th>{tr('dispatched')}</th></tr>
            </thead>
            <tbody>
              {flow.items.map((it) => (
                <tr key={it.id}>
                  <th scope="row">{it.towelType}<small>{it.dimensions}{it.sides ? ` · ${tr(`sides_${it.sides}`)}` : ''}{it.design ? ` · ${it.design}` : ''}</small></th>
                  <td>{fmt(it.quantity)}</td>
                  <td className={it.shortage > 0 ? 'bad' : ''}>{it.count ? fmt(it.count.counted) : '—'}{it.shortage > 0 && <small>{tr('shortN', { n: fmt(it.shortage) })}</small>}</td>
                  <td>{fmt(it.stitched)}</td><td className="ok">{fmt(it.approved)}</td><td className={it.damaged ? 'bad' : ''}>{it.damaged ? fmt(it.damaged) : '—'}</td>
                  <td>{fmt(it.toComplete)}</td><td>{fmt(it.ready)}</td><td>{fmt(it.dispatched)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {(flow.damages.length > 0 || flow.items.some((i) => i.count)) && (
        <section className="tp-section">
          <h2>{tr('qcRecords')}</h2>
          <ul className="sv-hist">
            {flow.items.filter((i) => i.count).map((i) => (
              <li key={`c-${i.id}`}>
                <span className="sv-hist-when">{date(i.count.at)}</span>
                <span>{tr('countLine', { item: i.towelType, n: fmt(i.count.counted), b: fmt(i.quantity), by: i.count.checkedBy })}{i.count.was && <small className="sv-edited">{tr('recountWas', { n: fmt(i.count.was.counted) })}</small>}</span>
              </li>
            ))}
            {flow.damages.map((d) => {
              const it = flow.items.find((i) => i.id === d.itemId);
              return (
                <li key={d.id} className="is-repair">
                  <span className="sv-hist-when">{date(d.at)}</span>
                  <span>{tr('damageLine', { n: fmt(d.pieces), item: it?.towelType ?? d.itemId, r: tr(`reason_${d.reason}`), by: d.checkedBy })}{d.tailorId && ` · ${d.tailorId}`}{d.note && <small> · {d.note}</small>}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="tp-section">
        <h2>{tr('dispatchHistory')}</h2>
        <ul className="sv-hist">
          {flow.dispatches.map((d) => (
            <li key={d.id}>
              <span className="sv-hist-when">{d.date ? date(new Date(`${d.date}T00:00`)) : date(d.at)}</span>
              <span><b>{tr('piecesN', { n: fmt(Object.values(d.items).reduce((a, b) => a + b, 0)) })}</b> · {tr('receivedBy')}: {d.receivedBy}
                <small>{Object.entries(d.items).map(([id, n]) => `${job.items.find((i) => i.id === id)?.dimensions} × ${fmt(n)}`).join(', ')}{d.by ? ` · ${d.by}` : ''}</small></span>
            </li>
          ))}
        </ul>
        {flow.readyRecords.length > 0 && (
          <>
            <h3 className="sv-h3">{tr('readyRecords')}</h3>
            <ul className="sv-hist">
              {flow.readyRecords.slice().reverse().map((r) => (
                <li key={r.id}>
                  <span className="sv-hist-when">{date(r.at)} {formatTime(r.at)}</span>
                  <span><b>{tr('piecesN', { n: fmt(Object.values(r.items).reduce((a, b) => a + b, 0)) })}</b> · {r.by}
                    <small>{Object.entries(r.items).map(([id, n]) => `${job.items.find((i) => i.id === id)?.dimensions} × ${fmt(n)}`).join(', ')}</small></span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="tp-muted sv-small">{tr('sampleOrders')}</p>
      </section>

      {sheet === 'count' && <CountSheet ctx={ctx} flow={flow} onClose={() => setSheet(null)} onSave={(v, by) => { actions.recordCount(flow, v, by); setSheet(null); }} />}
      {sheet === 'damage' && <DamageSheet ctx={ctx} flow={flow} floor={floor} onClose={() => setSheet(null)} onSave={(f) => { actions.recordDamage(flow, f); setSheet(null); }} />}
      {sheet === 'ready' && <ReadySheet ctx={ctx} flow={flow} onClose={() => setSheet(null)}
        onSave={(entries) => { actions.markReady(flow, entries); setSheet(null); }} />}
      {sheet === 'dispatch' && <DispatchSheet ctx={ctx} flow={flow} now={now} onClose={() => setSheet(null)}
        onSave={(form) => { actions.dispatch(flow, form); setSheet(null); }} />}
    </>
  );
}

function QtyRows({ ctx, flow, limitKey, values, setValues, errors }) {
  const { tr, lang } = ctx;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  return (
    <ul className="sv-qtyrows">
      {flow.items.map((it) => (
        <li key={it.id}>
          <label htmlFor={`q-${it.id}`}><b>{it.towelType}</b> {it.dimensions}<small>{tr('canMark', { n: fmt(it[limitKey]) })}</small></label>
          <input id={`q-${it.id}`} inputMode="numeric" value={values[it.id] ?? ''} disabled={it[limitKey] === 0} placeholder="0"
            aria-invalid={!!errors[it.id]} onChange={(e) => setValues({ ...values, [it.id]: e.target.value.replace(/\D/g, '') })} />
          {errors[it.id] && <p className="tp-error" role="alert">{tr(errors[it.id])}</p>}
        </li>
      ))}
    </ul>
  );
}

function ReadySheet({ ctx, flow, onSave, onClose }) {
  const { tr } = ctx;
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  function save() {
    const e = validateReady(values, flow);
    if (Object.keys(e).length) { setErrors(e); return; }
    onSave(values);
  }
  return (
    <Sheet title={tr('markReady')} sub={tr('readyHelp')} onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <QtyRows ctx={ctx} flow={flow} limitKey="canMarkReady" values={values} setValues={(v) => { setValues(v); setErrors({}); }} errors={errors} />
      {errors._ && <p className="tp-error" role="alert">{tr(errors._)}</p>}
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
        <button type="submit" className="tp-primary">{tr('markReady')}</button>
      </div>
    </Sheet>
  );
}

const isoDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function DispatchSheet({ ctx, flow, now, onSave, onClose }) {
  const { tr } = ctx;
  const [date, setDate] = useState(isoDay(now));
  const [receivedBy, setReceivedBy] = useState('');
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  function save() {
    const form = { date, receivedBy, items: values };
    const e = validateDispatch(form, flow, now);
    if (Object.keys(e).length) { setErrors(e); return; }
    onSave(form);
  }
  return (
    <Sheet title={tr('recordDispatch')} sub={tr('dispatchHelp')} onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <div className="tp-form sv-form sv-form2">
        <label>{tr('dispatchDate')}
          <input type="date" value={date} max={isoDay(now)} aria-invalid={!!errors.date} onChange={(e) => { setDate(e.target.value); setErrors({}); }} />
          {errors.date && <span className="tp-error" role="alert">{tr(errors.date)}</span>}
        </label>
        <label>{tr('receivedBy')}
          <input value={receivedBy} maxLength={60} placeholder={tr('receivedByPh')} aria-invalid={!!errors.receivedBy}
            onChange={(e) => { setReceivedBy(e.target.value); setErrors({}); }} />
          {errors.receivedBy && <span className="tp-error" role="alert">{tr(errors.receivedBy)}</span>}
        </label>
      </div>
      <QtyRows ctx={ctx} flow={flow} limitKey="canDispatch" values={values} setValues={(v) => { setValues(v); setErrors({}); }} errors={errors} />
      {errors._ && <p className="tp-error" role="alert">{tr(errors._)}</p>}
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
        <button type="submit" className="tp-primary">{tr('recordDispatch')}</button>
      </div>
    </Sheet>
  );
}

// Count on arrival: pieces actually received per item vs the bill (shortage, counting mistakes).
function CountSheet({ ctx, flow, onSave, onClose }) {
  const { tr, lang } = ctx;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const [values, setValues] = useState(() => Object.fromEntries(flow.items.filter((i) => i.count).map((i) => [i.id, String(i.count.counted)])));
  const [by, setBy] = useState('');
  const [errors, setErrors] = useState({});
  function save() {
    const e = validateCount(values, flow, by);
    if (Object.keys(e).length) { setErrors(e); return; }
    onSave(values, by);
  }
  return (
    <Sheet title={tr('countArrival')} sub={tr('countHelp')} onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <ul className="sv-qtyrows">
        {flow.items.map((it) => {
          const v = values[it.id];
          const diff = v !== undefined && v !== '' ? Number(v) - it.quantity : 0;
          return (
            <li key={it.id}>
              <label htmlFor={`c-${it.id}`}><b>{it.towelType}</b> {it.dimensions}<small>{tr('onBill', { n: fmt(it.quantity) })}</small></label>
              <input id={`c-${it.id}`} inputMode="numeric" value={v ?? ''} placeholder={String(it.quantity)} aria-invalid={!!errors[it.id]}
                onChange={(e) => { setValues({ ...values, [it.id]: e.target.value.replace(/\D/g, '') }); setErrors({}); }} />
              {diff !== 0 && <p className={diff < 0 ? 'tp-error' : 'tp-hint'}>{diff < 0 ? tr('shortN', { n: fmt(-diff) }) : tr('extraN', { n: fmt(diff) })}</p>}
              {errors[it.id] && <p className="tp-error" role="alert">{tr(`e_${errors[it.id]}`)}</p>}
            </li>
          );
        })}
      </ul>
      <CheckedBy ctx={ctx} value={by} onChange={(x) => { setBy(x); setErrors({}); }} error={errors.checkedBy} />
      {errors._ && <p className="tp-error" role="alert">{tr(errors._)}</p>}
      <div className="sv-sheet-actions">
        <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
        <button type="submit" className="tp-primary">{tr('saveCount')}</button>
      </div>
    </Sheet>
  );
}

// Damaged pieces found while checking or finishing: not good pieces, so they are not dispatched.
function DamageSheet({ ctx, flow, floor, onSave, onClose }) {
  const { tr, lang } = ctx;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const first = flow.items.find((i) => i.canDamage > 0);
  const [f, setF] = useState({ itemId: first?.id ?? '', pieces: '', reason: '', checkedBy: '', tailorId: '', note: '' });
  const [errors, setErrors] = useState({});
  const set = (patch) => { setF({ ...f, ...patch }); setErrors({}); };
  const it = flow.items.find((i) => i.id === f.itemId);
  function save() {
    const e = validateDamage(f, flow);
    if (Object.keys(e).length) { setErrors(e); return; }
    onSave(f);
  }
  return (
    <Sheet title={tr('recordDamage')} sub={tr('damageHelp')} onClose={onClose} onSubmit={save} closeLabel={tr('close')}>
      <div className="ad-form">
        <label>{tr('item')}
          <select value={f.itemId} onChange={(e) => set({ itemId: e.target.value })} aria-invalid={!!errors.itemId}>
            {flow.items.map((i) => <option key={i.id} value={i.id} disabled={i.canDamage === 0}>{i.towelType} · {i.dimensions}</option>)}
          </select>
          {it && <small>{tr('goodNotPacked', { n: fmt(it.canDamage) })}</small>}
        </label>
        <label>{tr('damagedPieces')}
          <input inputMode="numeric" value={f.pieces} onChange={(e) => set({ pieces: e.target.value.replace(/\D/g, '') })} aria-invalid={!!errors.pieces} />
          {errors.pieces && <span className="tp-error">{tr(`e_${errors.pieces}`)}</span>}
        </label>
        <fieldset className="ad-colours">
          <legend>{tr('damageReason')}</legend>
          {DAMAGE_REASONS.map((r) => <button key={r} type="button" aria-pressed={f.reason === r} className={f.reason === r ? 'on' : ''} onClick={() => set({ reason: r })}>{tr(`reason_${r}`)}</button>)}
          {errors.reason && <span className="tp-error">{tr('pickReason')}</span>}
        </fieldset>
        <label>{tr('tailorOptional')}
          <select value={f.tailorId} onChange={(e) => set({ tailorId: e.target.value })}>
            <option value="">—</option>
            {floor.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.id}</option>)}
          </select>
        </label>
        <CheckedBy ctx={ctx} value={f.checkedBy} onChange={(v) => set({ checkedBy: v })} error={errors.checkedBy} />
        <label>{tr('noteLabel')} <small>({tr('optional')})</small>
          <input value={f.note} maxLength={120} onChange={(e) => set({ note: e.target.value })} />
        </label>
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('saveDamage')}</button>
        </div>
      </div>
    </Sheet>
  );
}

// The person who physically checked (usually a helper or supervisor): pick or type a name.
function CheckedBy({ ctx, value, onChange, error }) {
  const { tr } = ctx;
  const names = people().filter((p) => p.active && p.role !== 'tailor').map((p) => p.name);
  return (
    <label className="sv-checkedby">{tr('checkedBy')}
      <input list="sv-checkers" value={value} onChange={(e) => onChange(e.target.value.slice(0, 40))} aria-invalid={!!error} />
      <datalist id="sv-checkers">{names.map((n) => <option key={n} value={n} />)}</datalist>
      {error && <span className="tp-error">{tr(error)}</span>}
    </label>
  );
}
