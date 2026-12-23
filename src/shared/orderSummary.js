// Order summary to download and give to the customer (owner's change, 22 Dec 2026): what was ordered, counted,
// approved, ready and delivered, and every delivery. It never holds a rate, price or cost.
// The page is drawn on a canvas (so Tamil names print correctly) and saved as a PDF. No library needed.
import { dayISO } from './period.js';

export function summaryData(flow) {
  const { job } = flow;
  return {
    billNo: job.billNo, company: job.company, received: job.received, deadline: job.deadline,
    items: flow.items.map((i) => ({
      name: i.name, towelType: i.towelType, dimensions: i.dimensions, sides: i.sides ?? null, design: i.design ?? '', colours: i.colours,
      ordered: i.quantity, counted: i.count?.counted ?? null, approved: i.approved, ready: i.canDispatch, delivered: i.dispatched, balance: Math.max(0, i.received - i.dispatched),
    })),
    deliveries: flow.dispatches.slice().reverse().map((d) => ({
      date: d.date ?? dayISO(d.at), pieces: Object.values(d.items).reduce((a, b) => a + b, 0),
      lines: Object.entries(d.items).map(([id, n]) => { const it = flow.items.find((i) => i.id === id); return { name: it ? `${it.towelType} ${it.dimensions}` : id, pieces: n }; }),
      sentBy: d.sentBy ?? null, receivedBy: d.receivedBy, phone: d.phone ?? null,
    })),
  };
}

const W = 1240; const H = 1754; const M = 90; // A4 at 150 dots per inch
const FONT = '"Noto Sans Tamil", "Nirmala UI", Latha, system-ui, sans-serif';

// Draws the summary on as many A4 pages as it needs.
export function drawSummary(d, { tr, lang, now }) {
  const loc = lang === 'ta' ? 'ta-IN' : 'en-IN';
  const n = (x) => (x == null ? '—' : x.toLocaleString(loc));
  const date = (s) => new Date(`${s}T00:00`).toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' });
  const pages = []; let c; let y;
  const page = () => {
    const el = document.createElement('canvas'); el.width = W; el.height = H;
    c = el.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic';
    pages.push(el); y = M;
  };
  const text = (s, x, size, { bold = false, color = '#102747', align = 'left', max } = {}) => {
    c.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align;
    let t = String(s);
    if (max) while (t.length > 1 && c.measureText(t).width > max) t = `${t.slice(0, -2)}…`;
    c.fillText(t, x, y);
  };
  const wrap = (s, x, size, max, opt) => { // long text on several lines
    c.font = `${opt?.bold ? '700 ' : ''}${size}px ${FONT}`;
    let line = '';
    const out = [];
    for (const w of String(s).split(' ')) { if (line && c.measureText(`${line} ${w}`).width > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; }
    out.push(line);
    out.forEach((l, i) => { if (i) y += size * 1.35; text(l, x, size, { ...opt, max }); });
  };
  const rule = (color = '#C9D3E3', w = 2) => { c.fillStyle = color; c.fillRect(M, y, W - 2 * M, w); };
  const room = (h) => { if (y + h > H - M) { page(); y += 20; } };

  page();
  y += 34; text('TOWEL PRO', M, 40, { bold: true });
  text(tr('sumTitle'), W - M, 30, { align: 'right', bold: true });
  y += 22; rule('#102747', 4);
  y += 62; text(`${tr('bill')} ${d.billNo}`, M, 40, { bold: true }); text(d.company, W - M, 30, { align: 'right', max: 700 });
  y += 46; text(`${tr('sumReceived')}: ${date(d.received)}   ·   ${tr('sumDue')}: ${date(d.deadline)}`, M, 24, { color: '#4A5A75' });
  y += 70; text(tr('sumItems'), M, 28, { bold: true });
  const cols = ['ordered', 'counted', 'approved', 'ready', 'delivered', 'balance'];
  const X = (i) => W - M - (cols.length - 1 - i) * 118;
  y += 44; cols.forEach((k, i) => text(tr(`sum_${k}`), X(i), 19, { align: 'right', color: '#4A5A75', max: 112 }));
  y += 14; rule();
  for (const it of d.items) {
    room(130); y += 38;
    cols.forEach((k, i) => text(n(it[k]), X(i), 25, { align: 'right', bold: k === 'delivered' }));
    text(it.towelType, M, 25, { bold: true, max: 330 });
    y += 30; wrap([it.dimensions, it.sides && tr(`sides_${it.sides}`), it.design, it.colours.join(', ')].filter(Boolean).join(' · '), M, 20, 335, { color: '#4A5A75' });
    y += 18; rule('#E4EAF3');
  }
  room(90); y += 42; text(tr('sumTotal'), M, 25, { bold: true });
  cols.forEach((k, i) => { const v = d.items.reduce((a, it) => a + (it[k] ?? 0), 0); text(k === 'counted' && d.items.some((it) => it.counted == null) ? '—' : n(v), X(i), 25, { align: 'right', bold: true }); });
  room(150); y += 90; text(tr('sumDeliveries'), M, 28, { bold: true }); y += 18; rule();
  if (!d.deliveries.length) { y += 44; text(tr('sumNone'), M, 22, { color: '#4A5A75' }); }
  for (const x of d.deliveries) {
    room(130); y += 38;
    text(date(x.date), M, 24, { bold: true }); text(tr('piecesN', { n: n(x.pieces) }), W - M, 24, { bold: true, align: 'right' });
    text([`${tr('receivedBy')}: ${x.receivedBy}`, x.phone].filter(Boolean).join(' · '), M + 230, 22, { max: 620 });
    y += 32; wrap(x.lines.map((l) => `${l.name} × ${n(l.pieces)}`).join(', ') + (x.sentBy ? `   ·   ${tr('sentBy')}: ${x.sentBy}` : ''), M + 230, 20, 820, { color: '#4A5A75' });
    y += 18; rule('#E4EAF3');
  }
  pages.forEach((el, i) => {
    c = el.getContext('2d'); y = H - 45;
    text(tr('sumMade', { d: new Date(now).toLocaleString(loc, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) }), M, 18, { color: '#4A5A75' });
    text(`${i + 1} / ${pages.length}`, W - M, 18, { color: '#4A5A75', align: 'right' });
  });
  return pages;
}

// A PDF with one full-page JPEG per page.
export function imagesToPdf(jpegs) {
  const enc = new TextEncoder(); const parts = []; const at = []; let size = 0;
  const put = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (id, fn) => { at[id] = size; put(`${id} 0 obj\n`); fn(); put('\nendobj\n'); };
  put('%PDF-1.4\n');
  obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => put(`<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  jpegs.forEach((img, i) => {
    const id = 3 + i * 3; const draw = 'q 595 0 0 842 0 0 cm /P Do Q';
    obj(id, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /P ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`));
    obj(id + 1, () => { put(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`); put(img); put('\nendstream'); });
    obj(id + 2, () => put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  });
  const start = size; const count = at.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export function downloadSummary(flow, opts) {
  const jpegs = drawSummary(summaryData(flow), opts).map((el) => Uint8Array.from(atob(el.toDataURL('image/jpeg', 0.92).split(',')[1]), (ch) => ch.charCodeAt(0)));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(imagesToPdf(jpegs));
  a.download = `TOWEL PRO bill ${flow.job.billNo.replace(/[^A-Za-z0-9-]/g, '-')} summary.pdf`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
