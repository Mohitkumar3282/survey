import { useEffect, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { assetUrl } from '../../services/api';
import { compressImage } from '../../utils/device';

function Preview({ photo }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!photo.blob) return undefined;
    const object = URL.createObjectURL(photo.blob);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [photo.blob]);
  const src = url || assetUrl(photo.url);
  return src ? <img src={src} alt={`${photo.type} preview`} className="aspect-video w-full rounded-lg object-cover" /> : null;
}

/** Opens the rear camera on phones; falls back to a file picker elsewhere. */
export default function PhotoCapture({ label, type, photos, onChange, multiple, disabled, required }) {
  const mine = photos.filter((p) => p.type === type);

  async function add(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const photo = { key: crypto.randomUUID(), type, blob: await compressImage(file) };
      onChange([...(multiple ? photos : photos.filter((p) => p.type !== type)), photo]);
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="label">{label}{required && <span className="text-danger"> *</span>}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {mine.map((p) => (
          <div key={p.key} className="relative">
            <Preview photo={p} />
            <button type="button" aria-label={`Remove ${label}`} onClick={() => onChange(photos.filter((x) => x.key !== p.key))}
              className="absolute top-2 right-2 grid size-10 cursor-pointer place-items-center rounded-full bg-white text-danger shadow"><Trash2 className="size-5" /></button>
          </div>
        ))}
      </div>
      {(multiple || !mine.length) && (
        <label className={`btn-secondary btn-lg mt-2 ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
          <Camera className="size-5" />{mine.length ? 'Add another' : 'Take photo'}
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={disabled} onChange={add} />
        </label>
      )}
    </div>
  );
}
