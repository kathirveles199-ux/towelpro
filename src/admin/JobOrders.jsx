import { useState } from 'react';
import { Plus, Trash2, PlayCircle, Pencil, ListTree, Undo2, XCircle, RotateCcw, CheckCircle2, IndianRupee } from 'lucide-react';
import Sheet from '../supervisor/Sheet.jsx';
import { handoverFlow } from '../supervisor/stage2.js';
import { stitchLabel, formatRupees } from '../tailor/rules.js';
import RateTable from '../shared/RateTable.jsx';
import { lists as pickLists } from '../shared/settings.js';
import {
  STITCHES, SIDES, blankJob, blankItem, splitColours, validateJobOrder, createJobOrder, makeActive, jobStatus, jobToDraft, updateQueuedJob,
  setCustomerPrices, validatePrices, pricesText, orderValue, missingPrices, canMoveBack, moveBackToQueue, cancelJob, restoreJob, activeBillsOf, finishStitching,
} from './rules.js';

const ORDER = { active: 0, queued: 1, stitchingDone: 2, complete: 3, cancelled: 4 };
const FILTERS = ['all', 'active', 'queued', 'stitchingDone', 'complete', 'cancelled'];
const iso = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// A-03 to A-05: create job orders, queue them, make them active (several at once since 20 Dec 2026),
// finish their stitching, follow each one's progress.
export default function JobOrders({ ctx, floor, now, jobs, handover, store, save, by, onToast }) {
  const { tr, lang } = ctx;
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(null);       // { mode: 'create' | 'edit', billNo? }
  const [detail, setDetail] = useState(null);   // bill number
  const [confirm, setConfirm] = useState(null); // bill number to make active
  const [undo, setUndo] = useState(null);       // { kind: 'moveBack' | 'cancel' | 'finish', billNo }
  const [reason, setReason] = useState('');
  const [priceFor, setPriceFor] = useState(null); // bill number
  const when = (t) => `${new Date(t).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' })} ${new Date(t).toLocaleTimeString(lang === 'ta' ? 'ta-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit' })}`;
  const fmt = (n) => n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN');
  const date = (s) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

  const rows = jobs.map((j) => {
    const flow = handoverFlow(j, floor, now, handover);
    return { j, flow, status: jobStatus(j, activeBillsOf(store), flow.complete) };
  }).sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.status === 'queued' ? a.j.createdAt - b.j.createdAt : (b.j.activatedAt ?? 0) - (a.j.activatedAt ?? 0)));
  const counts = Object.fromEntries(FILTERS.map((f) => [f, f === 'all' ? rows.length : rows.filter((r) => r.status === f).length]));
  const shown = rows.filter((r) => filter === 'all' || r.status === filter);
  const activeRows = rows.filter((r) => r.status === 'active');
  const onBill = (b) => floor.filter((t) => t.billNo === b && t.present && t.status !== 'ended').length;
  const detailRow = rows.find((r) => r.j.billNo === detail);

  return (
    <>
      <section className="tp-section ad-toolbar">
        <div className="sv-chips" role="group" aria-label={tr('jobOrders')}>
          {FILTERS.map((f) => (
            <button key={f} className={filter === f ? 'on' : ''} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {tr(f === 'all' ? 'f_all' : `st_${f}`)} <span className="ad-n">{counts[f]}</span>
            </button>
          ))}
        </div>
        <button className="tp-primary" onClick={() => setForm({ mode: 'create' })}><Plus size={18} aria-hidden="true" /> {tr('createJob')}</button>
      </section>

      {shown.length === 0 ? <p className="tp-section tp-muted">{tr('emptyJobs')}</p> : (
        <ul className="ad-jobs">
          {shown.map(({ j, flow, status }) => {
            const pct = flow.totals.quantity ? Math.min(100, Math.round((flow.totals.approved / flow.totals.quantity) * 100)) : 0;
            return (
              <li key={j.billNo} className={`ad-job is-${status}`}>
                <div className="ad-job-head">
                  <h2><span className="ad-job-bill">{tr('bill')} {j.billNo}</span> <span className="ad-job-co">{j.company}</span></h2>
                  <span className={`ad-st is-${status}`}>{tr(`st_${status}`)}</span>
                </div>
                {status === 'active' && <p className="ad-job-sub">{tr('tailorsOnBill', { n: onBill(j.billNo) })}</p>}
                <p className="ad-job-meta">
                  {j.items.length === 1 ? tr('item1') : tr('itemsN', { n: j.items.length })} · {fmt(flow.totals.quantity)} {tr('pcs')} · {tr('due', { d: date(j.deadline) })}
                </p>
                <p className="ad-job-sub">{tr('receivedOn', { d: date(j.received), t: j.receivedTime || '', by: j.receivedBy })}</p>
                {j.activeSpells?.length > 0 && status === 'queued' && <p className="ad-job-sub">{tr('wasActive', { from: when(j.activeSpells.at(-1).from), to: when(j.activeSpells.at(-1).to) })}</p>}
                {status === 'cancelled' ? <p className="ad-job-sub ad-cancelled">{tr('cancelledOn', { d: when(j.cancelledAt), by: j.cancelledBy })}{j.cancelReason && <> · {j.cancelReason}</>}</p>
                : status === 'queued' ? <p className="ad-job-sub ad-queued">{tr('queuedHelp')}</p> : (
                  <div className="ad-job-prog">
                    <div className="sv-progress" role="progressbar" aria-label={tr('completedLabel')} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
                    <span>{fmt(flow.totals.approved)} / {fmt(flow.totals.quantity)} · {tr('dispatchedLabel')} {fmt(flow.totals.dispatched)}</span>
                  </div>
                )}
                <RateTable ctx={ctx} job={j} caption={tr('ratesTitle')} />
                {status !== 'cancelled' && <OrderValue ctx={ctx} job={j} />}
                <div className="ad-job-actions">
                  <button className="tp-outline" onClick={() => setDetail(j.billNo)}><ListTree size={16} aria-hidden="true" /> {tr('details')}</button>
                  {status !== 'cancelled' && <button className="tp-outline" onClick={() => setPriceFor(j.billNo)}><IndianRupee size={16} aria-hidden="true" /> {tr('customerPrice')}</button>}
                  {status === 'active' && canMoveBack(store, j.billNo) && (
                    <button className="tp-outline" onClick={() => setUndo({ kind: 'moveBack', billNo: j.billNo })}><Undo2 size={16} aria-hidden="true" /> {tr('moveBack')}</button>
                  )}
                  {status === 'active' && (
                    <button className="tp-outline" onClick={() => setUndo({ kind: 'finish', billNo: j.billNo })}><CheckCircle2 size={16} aria-hidden="true" /> {tr('finishStitching')}</button>
                  )}
                  {status === 'stitchingDone' && (
                    <button className="tp-outline" onClick={() => setConfirm(j.billNo)}><PlayCircle size={16} aria-hidden="true" /> {tr('reopen')}</button>
                  )}
                  {status === 'queued' && <>
                    <button className="tp-outline" onClick={() => setForm({ mode: 'edit', billNo: j.billNo })}><Pencil size={16} aria-hidden="true" /> {tr('edit')}</button>
                    <button className="tp-outline ad-danger" onClick={() => { setReason(''); setUndo({ kind: 'cancel', billNo: j.billNo }); }}><XCircle size={16} aria-hidden="true" /> {tr('cancelJob')}</button>
                    <button className="tp-primary" onClick={() => setConfirm(j.billNo)}><PlayCircle size={18} aria-hidden="true" /> {tr('makeActive')}</button>
                  </>}
                  {status === 'cancelled' && (
                    <button className="tp-outline" onClick={() => save(restoreJob(store, j.billNo, now, by), tr('restoredToast', { b: j.billNo }))}><RotateCcw size={16} aria-hidden="true" /> {tr('restoreJob')}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {form && (
        <JobForm ctx={ctx} store={store} now={now} editing={form.mode === 'edit' ? store.jobOrders.find((j) => j.billNo === form.billNo) : null}
          onClose={() => setForm(null)}
          onSave={(draft) => {
            if (form.mode === 'edit') save(updateQueuedJob(store, form.billNo, draft, now, by), tr('jobUpdated', { b: form.billNo }));
            else save(createJobOrder(store, draft, now, by), tr('jobSaved', { b: draft.billNo.trim() }));
            setForm(null);
          }} />
      )}
      {detailRow && <JobDetail ctx={ctx} row={detailRow} date={date} fmt={fmt} onClose={() => setDetail(null)} />}
      {priceFor && (
        <PriceSheet ctx={ctx} job={store.jobOrders.find((j) => j.billNo === priceFor)} onClose={() => setPriceFor(null)}
          onSave={(p) => { save(setCustomerPrices(store, priceFor, p, now, by), tr('priceSaved', { b: priceFor })); setPriceFor(null); }} />
      )}
      {undo?.kind === 'moveBack' && (
        <Sheet title={tr('moveBackTitle', { b: undo.billNo })} onClose={() => setUndo(null)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('moveBackBody', { b: undo.billNo })}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setUndo(null)}>{tr('cancel')}</button>
            <button className="tp-primary" onClick={() => {
              save(moveBackToQueue(store, undo.billNo, now, by), null, 'saved');
              onToast(tr('movedBackToast', { b: undo.billNo }));
              setUndo(null); setFilter('all');
            }}><Undo2 size={18} aria-hidden="true" /> {tr('moveBackOk')}</button>
          </div>
        </Sheet>
      )}
      {undo?.kind === 'finish' && (
        <Sheet title={tr('finishTitle', { b: undo.billNo })} onClose={() => setUndo(null)} closeLabel={tr('close')}>
          <p className="ad-confirm">{tr('finishBody', { b: undo.billNo })}</p>
          <div className="sv-sheet-actions">
            <button className="tp-outline" onClick={() => setUndo(null)}>{tr('cancel')}</button>
            <button className="tp-primary" onClick={() => {
              save(finishStitching(store, undo.billNo, now, by), null, 'saved');
              onToast(tr('finishedToast', { b: undo.billNo }));
              setUndo(null);
            }}><CheckCircle2 size={18} aria-hidden="true" /> {tr('finishOk')}</button>
          </div>
        </Sheet>
      )}
      {undo?.kind === 'cancel' && (
        <Sheet title={tr('cancelTitle', { b: undo.billNo })} onClose={() => setUndo(null)} closeLabel={tr('close')}
          onSubmit={() => { save(cancelJob(store, undo.billNo, reason, now, by), tr('cancelledToast', { b: undo.billNo })); setUndo(null); }}>
          <div className="ad-form">
            <p className="ad-confirm">{tr('cancelBody')}</p>
            <label>{tr('reason')} <small>({tr('optional')})</small>
              <input value={reason} onChange={(e) => setReason(e.target.value.slice(0, 120))} autoComplete="off" />
            </label>
            <div className="sv-sheet-actions">
              <button type="button" className="tp-outline" onClick={() => setUndo(null)}>{tr('keepJob')}</button>
              <button type="submit" className="tp-primary ad-danger-solid"><XCircle size={18} aria-hidden="true" /> {tr('cancelJobOk')}</button>
            </div>
          </div>
        </Sheet>
      )}
      {confirm && (() => {
        const reopen = !!store.jobOrders.find((x) => x.billNo === confirm)?.stitchingEndedAt;
        const others = activeRows.map((r) => r.j.billNo).join(', ') || '—';
        return (
          <Sheet title={tr(reopen ? 'reopenTitle' : 'makeActiveTitle', { b: confirm })} onClose={() => setConfirm(null)} closeLabel={tr('close')}>
            <p className="ad-confirm">{tr(reopen ? 'reopenBody' : 'makeActiveBody', { b: confirm, others })}</p>
            <div className="sv-sheet-actions">
              <button className="tp-outline" onClick={() => setConfirm(null)}>{tr('cancel')}</button>
              <button className="tp-primary" onClick={() => {
                save(makeActive(store, confirm, now, by), null, 'approved');
                onToast(tr(reopen ? 'reopenedToast' : 'activeToast', { b: confirm }));
                setConfirm(null); setFilter('all');
              }}><PlayCircle size={18} aria-hidden="true" /> {tr(reopen ? 'reopen' : 'makeActiveOk')}</button>
            </div>
          </Sheet>
        );
      })()}
    </>
  );
}

// A-03 + A-04: the order, its one or more items, each with a rate per stitch size.
function JobForm({ ctx, store, now, editing, onClose, onSave }) {
  const { tr } = ctx;
  const [d, setD] = useState(() => (editing ? jobToDraft(editing) : blankJob(iso(now))));
  const [errors, setErrors] = useState({});
  const [tried, setTried] = useState(false);
  const others = editing ? store.jobOrders.filter((j) => j.billNo !== editing.billNo) : store.jobOrders;
  const L = pickLists(store); // Settings → Lists

  const check = (next) => (tried ? setErrors(validateJobOrder(next, others)) : null);
  const set = (k, v) => { const next = { ...d, [k]: v }; setD(next); check(next); };
  const setItem = (i, k, v) => set('items', d.items.map((it, n) => (n === i ? { ...it, [k]: v } : it)));
  const setRate = (i, s, v) => setItem(i, 'rates', { ...d.items[i].rates, [s]: v.replace(/[^\d.]/g, '') });
  const err = (k) => errors[k] && <span className="tp-error" id={`e-${k}`}>{tr(`e_${errors[k]}`)}</span>;
  const inv = (k) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `e-${k}` : undefined });

  function submit() {
    const e = validateJobOrder(d, others);
    setTried(true); setErrors(e);
    if (Object.keys(e).length) {
      // Take the admin to the first problem.
      setTimeout(() => document.querySelector('.ad-form [aria-invalid="true"]')?.focus(), 0);
      return;
    }
    onSave(d);
  }

  return (
    <Sheet title={editing ? `${tr('editJob')} · ${editing.billNo}` : tr('createJob')} onClose={onClose} onSubmit={submit} closeLabel={tr('close')} wide>
      <div className="ad-form">
        <div className="ad-fields">
          <label>{tr('billNo')}
            <input value={d.billNo} onChange={(e) => set('billNo', e.target.value)} disabled={!!editing} autoComplete="off" {...inv('billNo')} />
            {err('billNo')}
          </label>
          <label className="ad-span2">{tr('company')}
            <Pick value={d.company} options={L.companies} onChange={(v) => set('company', v)} tr={tr} {...inv('company')} />
            {err('company')}
          </label>
          <label>{tr('gstin')} <small>({tr('optional')})</small>
            <input value={d.gstin ?? ''} onChange={(e) => set('gstin', e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15))} placeholder="33ABCDE1234F1Z5" autoComplete="off" {...inv('gstin')} />
            {err('gstin')}
          </label>
          <label>{tr('dateReceived')}
            <input type="date" value={d.received} onChange={(e) => set('received', e.target.value)} {...inv('received')} />
            {err('received')}
          </label>
          <label>{tr('timeReceived')} <small>({tr('optional')})</small>
            <input type="time" value={d.receivedTime} onChange={(e) => set('receivedTime', e.target.value)} />
          </label>
          <label>{tr('receivedBy')}
            <input value={d.receivedBy} onChange={(e) => set('receivedBy', e.target.value)} {...inv('receivedBy')} />
            {err('receivedBy')}
          </label>
          <label>{tr('deadlineLabel')}
            <input type="date" value={d.deadline} min={d.received || undefined} onChange={(e) => set('deadline', e.target.value)} {...inv('deadline')} />
            {err('deadline')}
          </label>
        </div>

        <fieldset className="ad-fs">
          <legend>{tr('itemsTitle')}</legend>
          <p className="tp-muted sv-small">{tr('addInSettings')}</p>
          {err('items')}
          <ol className="ad-items">
            {d.items.map((it, i) => (
              <li key={i}>
                <div className="ad-item-head">
                  <b>{tr('itemN', { n: i + 1 })}</b>
                  {d.items.length > 1 && !(editing?.activeSpells?.length && i < editing.items.length) && (
                    <button type="button" className="tp-link ad-remove" onClick={() => set('items', d.items.filter((_, n) => n !== i))} aria-label={tr('removeItem', { n: i + 1 })}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="ad-fields ad-item-fields">
                  <label>{tr('itemName')} <small>({tr('optional')})</small>
                    <input value={it.name} onChange={(e) => setItem(i, 'name', e.target.value)} />
                  </label>
                  <label>{tr('towelType')}
                    <Pick value={it.towelType} options={L.towelTypes} onChange={(v) => setItem(i, 'towelType', v)} tr={tr} {...inv(`items.${i}.towelType`)} />
                    {err(`items.${i}.towelType`)}
                  </label>
                  <label>{tr('dimensions')}
                    <Pick value={it.dimensions} options={L.sizes} onChange={(v) => setItem(i, 'dimensions', v)} tr={tr} {...inv(`items.${i}.dimensions`)} />
                    {err(`items.${i}.dimensions`)}
                  </label>
                  <label>{tr('quantity')}
                    <input inputMode="numeric" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value.replace(/\D/g, ''))} {...inv(`items.${i}.quantity`)} />
                    {err(`items.${i}.quantity`)}
                  </label>
                  <label>{tr('sidesLabel')}
                    <select value={it.sides ?? '4'} onChange={(e) => setItem(i, 'sides', e.target.value)} {...inv(`items.${i}.sides`)}>
                      {SIDES.map((x) => <option key={x} value={x}>{tr(`sides_${x}`)}</option>)}
                    </select>
                  </label>
                  <label>{tr('design')} <small>({tr('optional')})</small>
                    <input value={it.design ?? ''} maxLength={40} onChange={(e) => setItem(i, 'design', e.target.value)} placeholder={tr('designPh')} {...inv(`items.${i}.design`)} />
                    {err(`items.${i}.design`)}
                  </label>
                  <fieldset className="ad-span2 ad-colours" {...inv(`items.${i}.colours`)}>
                    <legend>{tr('colours')}</legend>
                    {[...new Set([...L.colours, ...splitColours(it.colours)])].map((c) => {
                      const chosen = splitColours(it.colours).includes(c);
                      return (
                        <button key={c} type="button" aria-pressed={chosen} className={chosen ? 'on' : ''}
                          onClick={() => setItem(i, 'colours', (chosen ? splitColours(it.colours).filter((x) => x !== c) : [...splitColours(it.colours), c]).join(', '))}>{c}</button>
                      );
                    })}
                    {err(`items.${i}.colours`)}
                  </fieldset>
                </div>
                <fieldset className="ad-item-rates">
                  <legend>{tr('itemRatesTitle')}</legend>
                  <div className="ad-rate-row">
                    {STITCHES.map((s) => (
                      <label key={s}>{stitchLabel(s, ctx.lang)}
                        <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={it.rates[s]} placeholder="0.00"
                          onChange={(e) => setRate(i, s, e.target.value)} {...inv(`items.${i}.rate.${s}`)} /></span>
                        {err(`items.${i}.rate.${s}`)}
                      </label>
                    ))}
                  </div>
                  {i === 0 && <p className="tp-muted sv-small">{tr('ratesHelp')}</p>}
                  {i === 0 && d.items.length > 1 && STITCHES.every((s) => it.rates[s]) && (
                    <button type="button" className="tp-link" onClick={() => set('items', d.items.map((x) => ({ ...x, rates: { ...it.rates } })))}>{tr('copyRates')}</button>
                  )}
                </fieldset>
                <PriceFields ctx={ctx} legend={<>{tr('customerPriceEach')} <small>({tr('optional')})</small></>} value={it.customerPrices} onChange={(v) => setItem(i, 'customerPrices', v)}
                  errorOf={(s) => errors[`items.${i}.price.${s}`]} help={i === 0 ? tr('customerPriceHelp') : null} />
              </li>
            ))}
          </ol>
          <button type="button" className="tp-outline" onClick={() => set('items', [...d.items, blankItem()])}><Plus size={16} aria-hidden="true" /> {tr('addItem')}</button>
        </fieldset>

        {tried && Object.keys(errors).length > 0 && <p className="tp-error" role="alert">{tr('fixErrors')}</p>}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('saveJob')}</button>
        </div>
      </div>
    </Sheet>
  );
}

// A-05: arrival → stitching → completed → remaining → ready for delivery (→ dispatched), per item.
function JobDetail({ ctx, row, date, fmt, onClose }) {
  const { tr } = ctx;
  const { j, flow, status } = row;
  const steps = [
    ['arrival', flow.totals.received], ['stitchedLabel', flow.totals.stitched], ['completedLabel', flow.totals.approved],
    ['remaining', flow.totals.toComplete], ['readyLabel', flow.totals.ready], ['dispatchedLabel', flow.totals.dispatched],
  ];
  const cols = [['received', 'countedShort'], ['stitched', 'stitchedLabel'], ['approved', 'completedLabel'], ['damaged', 'damaged'], ['toComplete', 'remaining'], ['ready', 'readyLabel'], ['dispatched', 'dispatchedLabel']];
  return (
    <Sheet title={`${tr('bill')} ${j.billNo} · ${j.company}`} sub={`${tr(`st_${status}`)} · ${tr('receivedOn', { d: date(j.received), t: j.receivedTime || '', by: j.receivedBy })} · ${tr('due', { d: date(j.deadline) })}`}
      onClose={onClose} closeLabel={tr('close')} wide>
      {j.gstin && <p className="tp-muted">{tr('gstin')}: <b>{j.gstin}</b></p>}
      <h3 className="sv-h3">{tr('flowTitle')}</h3>
      <ol className="ad-flow">
        {steps.map(([k, v]) => <li key={k}><span>{tr(k)}</span><b>{fmt(v)}</b></li>)}
      </ol>
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr><th scope="col">{tr('itemsTitle')}</th><th scope="col">{tr('ordered')}</th>{cols.map(([, l]) => <th key={l} scope="col">{tr(l)}</th>)}</tr>
          </thead>
          <tbody>
            {flow.items.map((it) => (
              <tr key={it.id}>
                <th scope="row"><b>{it.name}</b><small>{it.towelType} · {it.dimensions} · {tr(`sides_${it.sides ?? '4'}`)}{it.design ? ` · ${it.design}` : ''} · {it.colours.join(', ')}</small>{it.shortage > 0 && <small className="ad-short">{tr('shortN', { n: fmt(it.shortage) })}</small>}</th>
                <td>{fmt(it.quantity)}</td>
                {cols.map(([k]) => <td key={k}>{fmt(it[k])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="sv-h3">{tr('ratesTitle')}</h3>
      <RateTable ctx={ctx} job={j} caption={tr('ratesTitle')} />
    </Sheet>
  );
}

// Customer price for each stitch size of one item (admin only).
function PriceFields({ ctx, legend, value, onChange, errorOf, help = null }) {
  const { tr, lang } = ctx;
  return (
    <fieldset className="ad-item-rates ad-item-price">
      <legend>{legend}</legend>
      <div className="ad-rate-row">
        {STITCHES.map((s) => (
          <label key={s}>{stitchLabel(s, lang)}
            <span className="ad-money"><i aria-hidden="true">₹</i><input inputMode="decimal" value={value[s]} aria-invalid={!!errorOf(s)} onChange={(e) => onChange({ ...value, [s]: e.target.value.replace(/[^\d.]/g, '') })} /></span>
            {errorOf(s) && <span className="tp-error">{tr(`e_${errorOf(s)}`)}</span>}
          </label>
        ))}
      </div>
      {help && <p className="tp-muted sv-small">{help}</p>}
    </fieldset>
  );
}

// Order value (a range, since the bill does not split pieces by stitch size), or how many prices are missing.
function OrderValue({ ctx, job }) {
  const { tr, lang } = ctx;
  const v = orderValue(job);
  if (!v) return <p className="ad-job-sub ad-value">{tr('priceMissing', { n: missingPrices(job) })}</p>;
  return <p className="ad-job-sub ad-value">{tr('orderValue')}: <b>{formatRupees(v.low, lang)}{v.high !== v.low && ` – ${formatRupees(v.high, lang)}`}</b>{v.high !== v.low && <> ({tr('orderValueNote')})</>}</p>;
}

function PriceSheet({ ctx, job, onSave, onClose }) {
  const { tr, lang } = ctx;
  const [p, setP] = useState(() => Object.fromEntries(job.items.map((i) => [i.id, pricesText(i)])));
  const [errors, setErrors] = useState({});
  return (
    <Sheet title={`${tr('customerPrice')} · ${tr('bill')} ${job.billNo}`} sub={tr('customerPriceHelp')} onClose={onClose} closeLabel={tr('close')}
      onSubmit={() => { const e = validatePrices(p); setErrors(e); if (!Object.keys(e).length) onSave(p); }}>
      <div className="ad-form">
        {job.items.map((it) => (
          <PriceFields key={it.id} ctx={ctx} value={p[it.id]} onChange={(v) => { setP({ ...p, [it.id]: v }); setErrors({}); }} errorOf={(s) => errors[`${it.id}.${s}`]}
            legend={<>{it.towelType} {it.dimensions}{it.design ? ` · ${it.design}` : ''} <small>({it.quantity.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')} {tr('pcs')})</small></>} />
        ))}
        <div className="sv-sheet-actions">
          <button type="button" className="tp-outline" onClick={onClose}>{tr('cancel')}</button>
          <button type="submit" className="tp-primary">{tr('savePrices')}</button>
        </div>
      </div>
    </Sheet>
  );
}

// A choice from a Settings list. A value already on an older order stays selectable.
function Pick({ value, options, onChange, tr, ...rest }) {
  const all = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">{tr('pickOne')}</option>
      {all.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}
