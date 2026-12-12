import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type { Banner } from '../../types';

interface DiscountCode {
  id: number;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  min_order: number;
  active: number;
  expires_at: string | null;
}

export const AdminBanners: React.FC<{ role: 'owner' | 'staff' }> = ({ role }) => {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  // Banner form
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [buttonText, setButtonText] = useState('Order Now');
  const [buttonLink, setButtonLink] = useState('#menu');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [desktopCrop, setDesktopCrop] = useState<'center' | 'top' | 'bottom'>('center');
  const [mobileCrop, setMobileCrop] = useState<'center' | 'top' | 'bottom'>('center');
  const [displayOrder, setDisplayOrder] = useState('1');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Discount form
  const [code, setCode] = useState('');
  const [dtype, setDtype] = useState<'percent' | 'fixed'>('percent');
  const [dvalue, setDvalue] = useState('10');
  const [dmin, setDmin] = useState('1000');

  const loadAll = async () => {
    const [bRes, dRes] = await Promise.all([
      fetch('/api/admin/banners'),
      fetch('/api/admin/discounts'),
    ]);
    if (bRes.ok) {
      const bd = await bRes.json();
      setBanners(bd.banners || []);
    }
    if (dRes.ok) {
      const dd = await dRes.json();
      setDiscounts(dd.discounts || []);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUploadBannerMedia = async (file: File) => {
    setUploading(true);
    setError('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await fetch('/api/admin/upload-media', {
        method: 'POST',
        headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
        body: fd,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Upload failed.');
      setMediaUrl(d.url);
      setMediaType(d.mediaType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!mediaUrl.trim()) {
      setError('Upload a banner image or video first.');
      return;
    }
    const r = await fetch('/api/admin/banners', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        title,
        subtitle,
        button_text: buttonText,
        button_link: buttonLink,
        media_url: mediaUrl,
        media_type: mediaType,
        desktop_crop: desktopCrop,
        mobile_crop: mobileCrop,
        show_overlay: true,
        enabled: true,
        display_order: Number(displayOrder) || 1,
        start_date: startDate || null,
        end_date: endDate || null,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Could not save banner.');
      return;
    }
    setTitle('');
    setSubtitle('');
    setMediaUrl('');
    await loadAll();
  };

  const toggleBannerEnabled = async (b: Banner) => {
    await fetch(`/api/admin/banners/${b.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        ...b,
        show_overlay: Boolean(b.show_overlay),
        enabled: !b.enabled,
      }),
    });
    await loadAll();
  };

  const deleteBanner = async (id: number) => {
    await fetch(`/api/admin/banners/${id}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    await loadAll();
  };

  const handleAddDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const r = await fetch('/api/admin/discounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        code,
        type: dtype,
        value: Number(dvalue),
        min_order: Number(dmin) || 0,
        active: true,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Failed to add discount code.');
      return;
    }
    setCode('');
    await loadAll();
  };

  const deleteDiscount = async (id: number) => {
    await fetch(`/api/admin/discounts/${id}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-extrabold text-3xl text-[#141416]">
          Hero Banners & Promo Codes
        </h2>
        <p className="text-sm text-neutral-500">
          Upload JPG, PNG, WEBP, MP4, or WEBM hero banners with custom crops, scheduling, and promo codes.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
          {error}
        </div>
      )}

      {/* Upload / Add Banner */}
      <form
        onSubmit={handleAddBanner}
        className="bg-white border border-black/8 rounded-xl p-5 space-y-4"
      >
        <h3 className="font-bold text-base">Add Promotional Hero Banner</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Heading (optional)"
            className="h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Subtitle (optional)"
            className="h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
          <input
            type="text"
            value={buttonText}
            onChange={(e) => setButtonText(e.target.value)}
            placeholder="Button Text"
            className="h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
          <input
            type="text"
            value={buttonLink}
            onChange={(e) => setButtonLink(e.target.value)}
            placeholder="Button Link (#menu or #offers)"
            className="h-10 px-3 rounded-lg border border-black/15 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={mediaUrl}
            onChange={(e) => setMediaUrl(e.target.value)}
            placeholder="Uploaded banner media URL"
            className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-black/15 text-xs font-mono"
          />
          <label className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload Image / Video'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadBannerMedia(f);
              }}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">Desktop Crop</label>
            <select
              value={desktopCrop}
              onChange={(e) => setDesktopCrop(e.target.value as 'center' | 'top' | 'bottom')}
              className="w-full h-9 px-2 rounded border border-black/15 bg-white"
            >
              <option value="center">Center</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">Mobile Crop</label>
            <select
              value={mobileCrop}
              onChange={(e) => setMobileCrop(e.target.value as 'center' | 'top' | 'bottom')}
              className="w-full h-9 px-2 rounded border border-black/15 bg-white"
            >
              <option value="center">Center</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">Order</label>
            <input
              type="number"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
              className="w-full h-9 px-2 rounded border border-black/15 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-9 px-2 rounded border border-black/15"
            />
          </div>
          <div>
            <label className="block font-semibold text-neutral-600 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-9 px-2 rounded border border-black/15"
            />
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-[#C8102E] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Save Banner</span>
        </button>
      </form>

      {/* Active Banners List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {banners.map((b) => (
          <div
            key={b.id}
            className="bg-white border border-black/8 rounded-xl overflow-hidden flex flex-col justify-between"
          >
            <div className="h-40 bg-neutral-900 relative">
              {b.media_type === 'video' ? (
                <video
                  src={b.media_url}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={b.media_url}
                  alt={b.title || 'Banner'}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{b.title || '(No overlay heading)'}</p>
                <p className="text-xs text-neutral-500">
                  Order #{b.display_order} · {b.media_type.toUpperCase()}
                  {b.start_date ? ` · From ${b.start_date}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleBannerEnabled(b)}
                  className={`px-3 h-8 rounded text-xs font-semibold cursor-pointer ${
                    b.enabled
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-neutral-200 text-neutral-600'
                  }`}
                >
                  {b.enabled ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteBanner(b.id)}
                  aria-label="Delete banner"
                  className="w-8 h-8 rounded border border-black/12 text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Discount Codes (Owner Only) */}
      {role === 'owner' && (
        <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-base">Promo Discount Codes</h3>
          <form onSubmit={handleAddDiscount} className="flex flex-wrap gap-2.5">
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g. BELLA15)"
              className="h-10 px-3 rounded-lg border border-black/15 text-sm uppercase font-mono"
            />
            <select
              value={dtype}
              onChange={(e) => setDtype(e.target.value as 'percent' | 'fixed')}
              className="h-10 px-3 rounded-lg border border-black/15 text-sm bg-white"
            >
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed (PKR)</option>
            </select>
            <input
              type="number"
              required
              min={1}
              value={dvalue}
              onChange={(e) => setDvalue(e.target.value)}
              placeholder="Value"
              className="w-24 h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
            />
            <input
              type="number"
              min={0}
              value={dmin}
              onChange={(e) => setDmin(e.target.value)}
              placeholder="Min order PKR"
              className="w-32 h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer"
            >
              Add Code
            </button>
          </form>

          <div className="divide-y divide-black/6">
            {discounts.map((dc) => (
              <div key={dc.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono font-bold text-[#C8102E]">{dc.code}</span>
                  <span className="text-neutral-600 ml-3">
                    {dc.type === 'percent' ? `${dc.value}% off` : `PKR ${dc.value} off`} · Min order PKR{' '}
                    {dc.min_order}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteDiscount(dc.id)}
                  className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
