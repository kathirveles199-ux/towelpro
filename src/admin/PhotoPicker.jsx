import { useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

// Takes a photo (phone camera or file), shrinks it to a 160px square thumbnail and returns it as data.
// Demo: kept in the browser. With the backend the photo is stored on the factory server.
export default function PhotoPicker({ ctx, value, onChange, name }) {
  const { tr } = ctx;
  const ref = useRef(null);
  const [err, setErr] = useState('');
  function pick(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { setErr(tr('e_photoType')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = 160; c.height = 160;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
      URL.revokeObjectURL(url);
      onChange(c.toDataURL('image/jpeg', 0.8)); setErr('');
    };
    img.onerror = () => { URL.revokeObjectURL(url); setErr(tr('e_photoType')); };
    img.src = url;
  }
  return (
    <div className="ad-photo">
      <Avatar name={name} photo={value} size={64} />
      <div className="ad-photo-btns">
        <button type="button" className="tp-outline" onClick={() => ref.current?.click()}><Camera size={16} aria-hidden="true" /> {value ? tr('changePhoto') : tr('addPhoto')}</button>
        {value && <button type="button" className="tp-link" onClick={() => onChange('')}><X size={14} aria-hidden="true" /> {tr('removePhoto')}</button>}
        <input ref={ref} type="file" accept="image/*" capture="user" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        {err && <span className="tp-error">{err}</span>}
      </div>
    </div>
  );
}

export function Avatar({ name = '', photo, size = 44 }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return photo
    ? <img className="ad-avatar" src={photo} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span className="ad-avatar is-initials" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38 }}>{initials || '?'}</span>;
}
