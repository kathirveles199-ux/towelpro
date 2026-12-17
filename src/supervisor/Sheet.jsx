import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// A pop-up used by the stage 2 screens: bottom sheet on phones, centred window on laptops.
// Esc and the close button close it; focus moves into it when it opens.
export default function Sheet({ title, sub, onClose, onSubmit, children, closeLabel, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, select, textarea, button:not(.tp-icon)')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const Tag = onSubmit ? 'form' : 'div';
  return (
    <div className="tp-sheet-backdrop sv-over" role="presentation">
      <Tag ref={ref} className={`tp-sheet sv-sheet${wide ? ' sv-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sh-title"
        onSubmit={onSubmit ? (e) => { e.preventDefault(); onSubmit(); } : undefined} noValidate={onSubmit ? true : undefined}>
        <div className="tp-sheet-head">
          <h2 id="sh-title">{title}</h2>
          <button type="button" className="tp-ghost tp-icon tp-dark" onClick={onClose} aria-label={closeLabel}><X size={22} aria-hidden="true" /></button>
        </div>
        {sub && <p className="tp-muted">{sub}</p>}
        {children}
      </Tag>
    </div>
  );
}
