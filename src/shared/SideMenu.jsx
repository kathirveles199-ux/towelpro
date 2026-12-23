import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// The side menu of sections (styles: menu.css). `items` = [{ id, label, Icon }].
export default function SideMenu({ open, onClose, current, onSelect, items, title, closeLabel }) {
  const wasOpen = useRef(false);
  useEffect(() => {
    // Focus moves into the menu when it opens and back to the Menu button when it closes; the page behind does not scroll.
    if (open) document.querySelector('.ad-nav button.on, .ad-nav li button')?.focus();
    else if (wasOpen.current) document.querySelector('.ad-menu-btn')?.focus();
    wasOpen.current = open;
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);
  // The menu sticks just under the header, whose height changes with screen width and language.
  useEffect(() => {
    const el = document.querySelector('.tp-top');
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--ad-top', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [current]);
  return (
    <>
      {open && <div className="ad-scrim" onClick={onClose} aria-hidden="true" />}
      <nav id="side-menu" className={`ad-nav${open ? ' is-open' : ''}`} aria-label={title} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <div className="ad-nav-head">
          <span>{title}</span>
          <button className="tp-ghost tp-icon" onClick={onClose} aria-label={closeLabel}><X size={20} aria-hidden="true" /></button>
        </div>
        <ul>
          {items.map(({ id, Icon, label }) => (
            <li key={id}>
              <button className={current === id ? 'on' : ''} aria-current={current === id ? 'page' : undefined} onClick={() => { onSelect(id); onClose(); }}>
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
