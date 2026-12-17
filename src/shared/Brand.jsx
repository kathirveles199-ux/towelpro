import { WORDMARK } from './wordmark.js';

// TOWEL PRO brand mark: the Interlocking TP (Concept A). The T's crossbar is one thread that runs
// over the P's stem and ends inside the P's eye. Colours come from src/shared/brand.css.
// `tile` is the square: Midnight Navy on light grounds, Navy 600 on navy grounds (so it stays visible).
export function BrandMark({ size = 30, onDark = true, title = null }) {
  const tile = onDark ? 'var(--tp-navy-600)' : 'var(--tp-navy)';
  return (
    <svg className="tp-mark" width={size} height={size} viewBox="0 0 48 48" focusable="false"
      {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': 'true' })}>
      <rect width="48" height="48" rx="11" fill={tile} />
      <g fill="none" strokeWidth="6">
        <path d="M30 6.5V41.5" stroke="var(--tp-amber)" />
        <path d="M30 9.5H33A8 8 0 0 1 33 25.5H30" stroke="var(--tp-amber)" />
        <path d="M25.5 15H35" stroke={tile} strokeWidth="10" />
        <path d="M6.5 15H35" stroke="var(--tp-white)" />
        <path d="M15 15V41.5" stroke="var(--tp-white)" />
      </g>
    </svg>
  );
}

// The wordmark, drawn from outlines (Sora Bold). `height` is the cap height in px.
// `stitch` adds the amber dashed thread under it.
export function Wordmark({ height = 11, color = 'currentColor', stitch = true }) {
  const s = height / WORDMARK.cap;
  const w = WORDMARK.width * s;
  const extra = stitch ? Math.max(5, height * 0.55) : 0;
  return (
    <svg className="tp-wordmark" width={w} height={height + extra} viewBox={`0 ${-WORDMARK.cap} ${WORDMARK.width} ${WORDMARK.cap + extra / s}`} aria-hidden="true" focusable="false">
      <path d={WORDMARK.d} fill={color} />
      {stitch && <path d={`M0 ${(extra / s) * 0.78}H${WORDMARK.width}`} stroke="var(--tp-amber)" strokeWidth={Math.max(1.6, height * 0.14) / s} strokeDasharray={`${6 / s} ${4 / s}`} />}
    </svg>
  );
}

// Header logo: symbol + wordmark. Screen readers hear "TOWEL PRO" once.
export default function Brand({ className = '', size = 30, capHeight = 11, onDark = true, stitch = true }) {
  return (
    <span className={`tp-logo ${className}`} role="img" aria-label="TOWEL PRO">
      <BrandMark size={size} onDark={onDark} />
      <Wordmark height={capHeight} color={onDark ? 'var(--tp-white)' : 'var(--tp-navy)'} stitch={stitch} />
    </span>
  );
}
