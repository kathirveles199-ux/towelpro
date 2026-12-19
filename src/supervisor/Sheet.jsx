import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// A pop-up used by the stage 2 screens: bottom sheet on phones, centred window on laptops.
// Esc and the close button close it; focus moves into it once, when it opens.
// The screens re-render every second (clock), so onClose is a new function each time: it is read through a
// ref, and the focus step runs only on opening. (Before, focus jumped back to the first field every second,
// which closed an open dropdown and interrupted typing.)
export default function Sheet({ title, sub, onClose, onSubmit, children, closeLabel, wide = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector('input, select, textarea, button:not(.tp-icon)')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, []);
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
