import { useState } from 'react';
import { PackageCheck, Truck, CheckCircle2 } from 'lucide-react';
import Sheet from './Sheet.jsx';
import { JOB_ORDERS, handoverFlow, validateReady, validateDispatch } from './stage2.js';
import { formatTime } from '../tailor/rules.js';

// Production Handover (S-13 to S-15): for each job order, arrival → stitching → to complete →
// ready to dispatch → dispatched. The supervisor marks packed pieces ready, and records dispatches.
export default function Handover({ ctx, floor, now, handover, actions, jobs = JOB_ORDERS }) {
  const { tr, lang } = ctx;
  const [billNo, setBillNo] = useState((jobs.find((j) => j.active) ?? jobs[0]).billNo);
  const [sheet, setSheet] = useState(null); // 'ready' | 'dispatch'
  const job = jobs.find((j) => j.billNo === billNo) ?? jobs[0];
  const flow = handoverFlow(job, floor, now, handover);
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const fmt = (n) => n.toLocaleString(loc);
  const date = (t) => new Date(t).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
  const T = flow.totals;
  const steps = [
    ['arrival', T.quantity, tr('received', { d: date(new Date(`${job.received}T00:00`)) })],
    ['stitching', T.stitched, `${tr('approved')} ${fmt(T.approved)}`],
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
              <tr><th>{tr('item')}</th><th>{tr('orderedShort')}</th><th>{tr('stitchedShort')}</th><th>{tr('approved')}</th><th>{tr('toComplete')}</th><th>{tr('readyToDispatch')}</th><th>{tr('dispatched')}</th></tr>
            </thead>
            <tbody>
              {flow.items.map((it) => (
                <tr key={it.id}>
                  <th scope="row">{it.towelType}<small>{it.dimensions}</small></th>
                  <td>{fmt(it.quantity)}</td><td>{fmt(it.stitched)}</td><td className="ok">{fmt(it.approved)}</td>
                  <td>{fmt(it.toComplete)}</td><td>{fmt(it.ready)}</td><td>{fmt(it.dispatched)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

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
