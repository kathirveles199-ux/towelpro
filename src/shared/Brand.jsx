// TOWEL PRO brand for the app headers: a towel square with a stitched hem (the same
// amber seam as the sign-in screen) and the wordmark. Decorative: screen readers hear "TOWEL PRO" once.
export function BrandMark({ size = 30 }) {
  return (
    <svg className="tp-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#1d3fa8" />
      <rect x="4.5" y="4.5" width="23" height="23" rx="4" fill="none" stroke="#d99a2b" strokeWidth="1.8" strokeDasharray="3 2.2" />
      <text x="16" y="20.5" textAnchor="middle" fontWeight="700" fontSize="12" fill="#fff">TP</text>
    </svg>
  );
}

export default function Brand({ className = '' }) {
  return (
    <span className={`tp-logo ${className}`} role="img" aria-label="TOWEL PRO">
      <BrandMark />
      <span className="tp-wordmark" aria-hidden="true">TOWEL PRO</span>
    </span>
  );
}
