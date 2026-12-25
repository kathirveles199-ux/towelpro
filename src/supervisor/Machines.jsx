import { useMemo, useState } from 'react';
import { Wrench, Cylinder, CircleDot, Scissors, Droplet, ArrowLeftRight, Pencil } from 'lucide-react';
import Sheet from './Sheet.jsx';
import IssueForm, { stockName, BottleSheet, hasIssueItems, isOil } from './IssueForm.jsx';
import PeriodPicker from '../shared/PeriodPicker.jsx';
import { periodText } from '../shared/period.js';
import PartLines, { blankPartLine, linesReady } from './PartLines.jsx';
import { liveStore } from '../shared/settings.js';
import { partStock, stockItems, oilTopupMl, lastThreadUnit, rememberThreadUnit } from '../shared/stock.js';
import { machineTable, validateAmount, isWeighed } from './stage2.js';
import { formatRupees, formatTime, formatDuration } from '../tailor/rules.js';

const KINDS = [['thread', Cylinder], ['bobbin', CircleDot], ['needle', Scissors], ['oil', Droplet]];
const PERIODS = ['today', 'd7', 'd30'];

// Machine Management (S-08 to S-10): every machine with status, who is on it, material and service cost.
export default function Machines({ ctx, floor, now, overlay, alerts, actions, prices }) {
  const { tr, lang } = ctx;
  const [period, setPeriod] = useState('today');
  const [openM, setOpenM] = useState(null);
  const [bottle, setBottle] = useState(false);
  const rows = useMemo(() => machineTable(floor, now, period, overlay, prices),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor, period, overlay.consumableAdds, overlay.consumableEdits, overlay.partChanges, overlay.fixedAlerts, overlay.stockOuts, overlay.stockIns]);
  const money = (p) => formatRupees(p, lang);
  const total = (k) => rows.reduce((a, r) => a + r[k], 0);
  const open = rows.find((r) => r.machine === openM);

  return (
    <>
      <section className="tp-section">
        <h2>{tr('machineMgmt')}</h2>
        <PeriodPicker ctx={ctx} value={period} onChange={setPeriod} options={PERIODS} now={now} />
        <dl className="sv-sum sv-sum4">
          <div><dt>{tr('materialCost')}</dt><dd>{money(total('materialPaise'))}</dd></div>
          <div><dt>{tr('serviceCost')}</dt><dd>{money(total('servicePaise'))}</dd></div>
          <div><dt>{tr('repairs')}</dt><dd>{rows.reduce((a, r) => a + r.repairs.length, 0)}</dd></div>
          <div><dt>{tr('downtime')}</dt><dd>{formatDuration(total('downtimeMs'), lang)}</dd></div>
        </dl>
        <button type="button" className="tp-outline sv-bottle" onClick={() => setBottle(true)}><Droplet size={18} aria-hidden="true" /> {tr('bottleTitle')}</button>
        <p className="tp-muted sv-small">{tr('materialHelp')}</p>
      </section>

      <section className="tp-section">
        <div className="sv-mtable" role="table" aria-label={tr('machineMgmt')}>
          <div className="sv-mrow sv-mhead" role="row">
            <span role="columnheader">{tr('machineCol')}</span><span role="columnheader">{tr('assignedTo')}</span>
            <span role="columnheader">{tr('materialCost')}</span><span role="columnheader">{tr('serviceCost')}</span>
          </div>
          {rows.map((r) => (
            <button key={r.machine} className={`sv-mrow is-${r.status}`} role="row" onClick={() => setOpenM(r.machine)}>
              <span role="cell" className="sv-mcell-m"><b>{r.machine}</b><i className={`sv-status is-${r.status}`}>{r.status === 'repair' && <Wrench size={13} aria-hidden="true" />} {tr(`status_${r.status}`)}</i></span>
              <span role="cell" className="sv-mcell-who">{r.tailorName || tr('noTailor')}</span>
              <span role="cell" data-l={tr('materialCost')}>{money(r.materialPaise)}</span>
              <span role="cell" data-l={tr('serviceCost')}>{money(r.servicePaise)}{r.repairs.length > 0 && <small className="sv-rep" aria-label={`${tr('repairs')}: ${r.repairs.length}`}> · <Wrench size={12} aria-hidden="true" /> {r.repairs.length}</small>}</span>
            </button>
          ))}
        </div>
      </section>

      {bottle && <BottleSheet ctx={ctx} overlay={overlay} floor={floor} now={now} actions={actions} onClose={() => setBottle(false)} />}
      {open && (
        <MachineSheet ctx={ctx} row={open} period={period} now={now} alerts={alerts} actions={actions} overlay={overlay} floor={floor} onClose={() => setOpenM(null)}
          stock={partStock(liveStore(), overlay, floor, now)} />
      )}
    </>
  );
}

// stock: parts in stock (partStock), for recording parts changed.
export function MachineSheet({ ctx, row, period, alerts, actions, onClose, extra = null, now = Date.now(), stock = {}, overlay = null, floor = [] }) {
  const { tr, lang } = ctx;
  const [kind, setKind] = useState('thread');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState(null);
  const [flash, setFlash] = useState(false);
  const [editing, setEditing] = useState(null); // { id, value, error }
  const openRepair = alerts.find((a) => a.kind === 'repair' && a.machine === row.machine);
  const money = (p) => formatRupees(p, lang);
  const [picked, setPicked] = useState(null); // needle thread: kg or metres for this entry
  const thr = picked ?? lastThreadUnit();
  const unit = (k, n, u) => `${n.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')} ${tr(u === 'ml' ? 'ml' : `unit_${k}${k === 'thread' && u === 'm' ? 'M' : ''}`)}`;
  const kindName = (k) => tr(k === 'oil' ? 'oilTopups' : k);
  const decimal = isWeighed(kind, thr);
  const usual = (k) => (k === 'oil' ? String(oilTopupMl(liveStore()) ?? '') : ''); // the admin's ml for one top-up
  const [issuing, setIssuing] = useState(false);
  const nameOfItem = (key) => { const it = stockItems(liveStore()).find((x) => x.key === key); return it ? stockName(tr, it) : key; };

  function add() {
    const e = validateAmount(kind, amount, kind === 'oil' ? 'ml' : thr);
    if (e) { setError(e); return; }
    actions.addConsumable(row.machine, kind, amount, thr);
    setAmount(usual(kind)); setFlash(true); setTimeout(() => setFlash(false), 1500);
  }
  function saveEdit(log) {
    const e = validateAmount(log.kind, editing.value, log.unit);
    if (e) { setEditing({ ...editing, error: e }); return; }
    actions.editConsumable(log, editing.value);
    setEditing(null);
  }

  const events = [
    ...row.logs.map((l) => ({ type: 'log', at: l.at, l })),
    ...row.repairs.map((r) => ({ type: 'repair', at: r.at, r })),
    ...(row.issued ?? []).map((o) => ({ type: 'issue', at: o.at, o })),
  ].sort((a, b) => b.at - a.at);
  const day = (t) => new Date(t).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' });

  return (
    <Sheet title={`${row.machine} · ${row.tailorName || tr('noTailor')}`} sub={`${tr(`status_${row.status}`)} · ${periodText(tr, lang, period)}`} onClose={onClose} closeLabel={tr('close')}>
      {openRepair && (
        <div className="sv-sheet-actions sv-top-actions">
          <button className="tp-outline" onClick={() => actions.pickMachine(openRepair.tailorId)}><ArrowLeftRight size={16} aria-hidden="true" /> {tr('changeMachine')}</button>
          <button className="tp-primary" onClick={() => actions.askFix(openRepair)}><Wrench size={16} aria-hidden="true" /> {tr('markFixed')}</button>
        </div>
      )}
      <dl className="sv-sum sv-sum4">
        <div><dt>{tr('materialCost')}</dt><dd>{money(row.materialPaise)}</dd></div>
        <div><dt>{tr('serviceCost')}</dt><dd>{money(row.servicePaise)}</dd></div>
        <div><dt>{tr('repairs')}</dt><dd>{row.repairs.length}</dd></div>
        <div><dt>{tr('downtime')}</dt><dd>{formatDuration(row.downtimeMs, lang)}</dd></div>
      </dl>
      <ul className="sv-qty">
        {KINDS.map(([k, Icon]) => <li key={k}><Icon size={16} aria-hidden="true" /> {kindName(k)} <b>{k === 'thread' && row.qty.threadM > 0 ? `${row.qty.thread ? `${unit(k, Math.round(row.qty.thread * 100) / 100)} + ` : ''}${unit(k, row.qty.threadM, 'm')}` : k === 'oil' ? [row.qty.oilMl > 0 || !row.qty.oil ? unit(k, row.qty.oilMl, 'ml') : '', row.qty.oil ? unit(k, row.qty.oil) : ''].filter(Boolean).join(' + ') : unit(k, Math.round(row.qty[k] * 100) / 100)}</b></li>)}
      </ul>

      {extra}
      <h3 className="sv-h3">{tr('addConsumable')}</h3>
      <div className="sv-seg sv-seg4" role="radiogroup" aria-label={tr('addConsumable')}>
        {KINDS.map(([k]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setAmount(usual(k)); setError(null); }}>{kindName(k)}</button>)}
      </div>
      <div className="sv-add">
        {kind === 'thread' && (
          <select className="sv-unit" value={thr} aria-label={`${kindName('thread')}: ${tr('si_unitOf')}`} onChange={(e) => { setPicked(e.target.value); rememberThreadUnit(e.target.value); setAmount(''); setError(null); }}>
            <option value="kg">{tr('unit_thread')}</option><option value="m">{tr('u_m')}</option>
          </select>
        )}
        <label className="sv-add-field">{tr('amount')} ({tr(kind === 'oil' ? 'ml' : `unit_${kind}${kind === 'thread' && thr === 'm' ? 'M' : ''}`)})
          <input value={amount} inputMode={decimal ? 'decimal' : 'numeric'} aria-invalid={!!error}
            onChange={(e) => { setAmount(e.target.value.replace(decimal ? /[^\d.]/g : /\D/g, '')); setError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter') add(); }} placeholder={decimal ? '0.25' : kind === 'thread' ? '500' : '1'} />
        </label>
        <button type="button" className="tp-primary" onClick={add}>{flash ? tr('added') : tr('add')}</button>
      </div>
      {error && <p className="tp-error" role="alert">{tr(error)}</p>}

      {overlay && hasIssueItems() && (
        <>
          <div className="sv-parts-head">
            <h3 className="sv-h3">{tr('issueTitle')}</h3>
            {!issuing && <button type="button" className="tp-outline" onClick={() => setIssuing(true)}>{tr('issue')}</button>}
          </div>
          {issuing && <div className="sv-parts-form"><p className="tp-muted sv-small">{tr('issueHelp')}</p>
            <IssueForm ctx={ctx} overlay={overlay} floor={floor} now={now} machine={row.machine} onIssue={actions.issueStock} onDone={() => setIssuing(false)} /></div>}
        </>
      )}

      <MachineParts ctx={ctx} row={row} actions={actions} day={day} money={money} stock={stock} />

      <h3 className="sv-h3">{tr('history')}</h3>
      {events.length === 0 ? <p className="tp-muted">{tr('noHistory')}</p> : (
        <ul className="sv-hist">
          {events.map((ev) => (ev.type === 'issue' ? (
            <li key={ev.o.id}>
              <span className="sv-hist-when">{day(ev.at)} {formatTime(ev.at)}</span>
              <span>{nameOfItem(ev.o.item)} <b>× {ev.o.qty}</b> · {money(ev.o.costPaise)} · {tr(isOil(ev.o.item) ? 'bottleLine' : 'issuedLine', { by: ev.o.by })}</span>
            </li>
          ) : ev.type === 'repair' ? (
            <li key={ev.r.id} className="is-repair">
              <span className="sv-hist-when">{day(ev.at)} {formatTime(ev.at)}</span>
              <span><Wrench size={14} aria-hidden="true" /> {tr('repairLine', { d: formatDuration(ev.r.downtimeMs, lang) })}
                {ev.r.status === 'open' ? <em> · {tr('stillOpen')}</em> : <> · {ev.r.costPaise ? money(ev.r.costPaise) : tr('noCharge')}</>}
                {ev.r.note && <small> · {ev.r.note}</small>}</span>
            </li>
          ) : (
            <li key={ev.l.id}>
              <span className="sv-hist-when">{day(ev.at)} {formatTime(ev.at)}</span>
              {editing?.id === ev.l.id ? (
                <span className="sv-edit">
                  <input aria-label={`${tr(ev.l.kind)} ${tr('amount')}`} value={editing.value} inputMode={isWeighed(ev.l.kind, ev.l.unit) ? 'decimal' : 'numeric'}
                    aria-invalid={!!editing.error} onChange={(e) => setEditing({ ...editing, value: e.target.value.replace(/[^\d.]/g, ''), error: null })}
                    onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(ev.l); if (e.key === 'Escape') { e.stopPropagation(); setEditing(null); } }} />
                  <button type="button" className="tp-primary" onClick={() => saveEdit(ev.l)}>{tr('save')}</button>
                  <button type="button" className="tp-outline" onClick={() => setEditing(null)}>{tr('cancel')}</button>
                  {editing.error && <span className="tp-error" role="alert">{tr(editing.error)}</span>}
                </span>
              ) : (
                <span>
                  {kindName(ev.l.kind)} <b>{unit(ev.l.kind, ev.l.amount, ev.l.unit)}</b> · {ev.l.source === 'supervisor' ? tr('supervisorEntry') : tr('enteredBy', { by: ev.l.by })}
                  {ev.l.edited && <small className="sv-edited">{tr('editedBy', { by: ev.l.edited.by, t: formatTime(ev.l.edited.at), was: ev.l.edited.was })}</small>}
                  <button type="button" className="tp-link sv-edit-btn" onClick={() => setEditing({ id: ev.l.id, value: String(ev.l.amount), error: null })}
                    aria-label={`${tr('edit')} ${tr(ev.l.kind)} ${formatTime(ev.at)}`}><Pencil size={14} aria-hidden="true" /> {tr('edit')}</button>
                </span>
              )}
            </li>
          )))}
        </ul>
      )}
    </Sheet>
  );
}

// Parts changed on this machine (owner's notes, page 4): history, and routine maintenance entry.
function MachineParts({ ctx, row, actions, day, money, stock }) {
  const { tr } = ctx;
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState([blankPartLine()]);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  function save() {
    setTried(true);
    if (!lines.length || !linesReady(lines, stock)) return;
    actions.recordParts(row.machine, lines, note);
    setOpen(false); setLines([blankPartLine()]); setNote(''); setTried(false);
  }
  return (
    <>
      <div className="sv-parts-head">
        <h3 className="sv-h3">{tr('partsChanged')}</h3>
        {!open && <button type="button" className="tp-outline" onClick={() => setOpen(true)}>{tr('recordParts')}</button>}
      </div>
      {open && (
        <div className="sv-parts-form">
          <p className="tp-muted sv-small">{tr('recordPartsHelp')}</p>
          <PartLines ctx={ctx} lines={lines} onChange={setLines} showErrors={tried} stock={stock} onReceive={actions.receiveStock} machine={row.machine} />
          <label className="sv-add-field">{tr('noteLabel')} <small>({tr('optional')})</small>
            <input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="sv-sheet-actions">
            <button type="button" className="tp-outline" onClick={() => { setOpen(false); setTried(false); }}>{tr('cancel')}</button>
            <button type="button" className="tp-primary" onClick={save}>{tr('saveParts')}</button>
          </div>
        </div>
      )}
      {row.parts?.length ? (
        <ul className="sv-hist">
          {row.parts.map((p) => (
            <li key={p.id}>
              <span className="sv-hist-when">{day(p.at)} {formatTime(p.at)}</span>
              <span><b>{p.part}</b>{p.qty > 1 && ` × ${p.qty}`} · {money(p.costPaise)} · {tr(p.kind === 'repair' ? 'partRepair' : 'partMaint')} · {p.by}{p.note && <small> · {p.note}</small>}</span>
            </li>
          ))}
        </ul>
      ) : <p className="tp-muted">{tr('noParts')}</p>}
    </>
  );
}
