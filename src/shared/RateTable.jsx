import { STITCHES, itemRates, formatRate, stitchLabel } from '../tailor/rules.js';

// Tailor rates of a job order: one row per item, one column per stitch size (22 Dec 2026).
export default function RateTable({ ctx, job, caption }) {
  const { tr, lang } = ctx;
  return (
    <div className="tp-rt-wrap">
      <table className="tp-rt">
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">{tr('item')}</th>{STITCHES.map((s) => <th key={s} scope="col">{stitchLabel(s, lang)}</th>)}</tr></thead>
        <tbody>
          {job.items.map((it) => {
            const r = itemRates(job, it);
            return (
              <tr key={it.id}>
                <th scope="row">{it.towelType}<small>{it.dimensions}{it.design ? ` · ${it.design}` : ''}</small></th>
                {STITCHES.map((s) => { const x = r.find((y) => y.stitch === s); return <td key={s}>{x ? formatRate(x.ratePaise, lang) : '—'}</td>; })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
