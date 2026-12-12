import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Plus,
  Save,
  Shield,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { StorefrontSettings, WhyChooseItem } from '../../types';

interface AdminUserRow {
  id: number;
  username: string;
  email: string;
  role: 'owner' | 'staff';
  active: number;
  created_at: string;
}

interface AuditLogRow {
  id: number;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  created_at: string;
}

export const AdminSettings: React.FC<{ onLogoUpdated?: (newUrl: string) => void }> = ({
  onLogoUpdated,
}) => {
  const [settings, setSettings] = useState<StorefrontSettings | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Payment method quick input
  const [paymentInput, setPaymentInput] = useState('');

  // New staff user form
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'staff' | 'owner'>('staff');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, uRes, lRes] = await Promise.all([
        fetch('/api/admin/settings'),
        fetch('/api/admin/users'),
        fetch('/api/admin/audit-logs'),
      ]);
      if (sRes.ok) {
        const sData = (await sRes.json()) as StorefrontSettings;
        setSettings(sData);
        setPaymentInput((sData.payment_methods || []).join(', '));
      }
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
      if (lRes.ok) {
        const lData = await lRes.json();
        setLogs(lData.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setError('');
    setNotice('');
    setSaving(true);

    const parsedPaymentMethods = paymentInput
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({
          restaurant_name: settings.restaurant_name,
          tagline: settings.tagline,
          address: settings.address,
          maps_url: settings.maps_url,
          phone: settings.phone,
          whatsapp_number: settings.whatsapp_number,
          opening_hours: settings.opening_hours,
          delivery_fee: Number(settings.delivery_fee) || 0,
          min_order_amount: Number(settings.min_order_amount) || 0,
          currency: settings.currency || 'PKR',
          language: settings.language,
          urdu_enabled: settings.urdu_enabled,
          payment_methods: parsedPaymentMethods.length > 0 ? parsedPaymentMethods : ['Cash on Delivery'],
          social_links: settings.social_links,
          announcement_bar: settings.announcement_bar,
          why_choose_us: settings.why_choose_us,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not save settings.');
      setNotice('Storefront and WhatsApp settings saved.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (file: File) => {
    setError('');
    setNotice('');
    setUploadingLogo(true);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const resp = await fetch('/api/admin/upload-logo', {
        method: 'POST',
        headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
        body: fd,
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Logo upload failed.');
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              logo_url: data.logo_url,
              logo_is_placeholder_crop: false,
            }
          : prev,
      );
      onLogoUpdated?.(data.logo_url);
      setNotice('Original logo uploaded and square favicons regenerated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const resp = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BellaCiaoAdmin',
        },
        body: JSON.stringify({
          username: newUsername,
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to add staff account.');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNotice('Account created successfully.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleToggleUser = async (id: number) => {
    setError('');
    const resp = await fetch(`/api/admin/users/${id}/toggle`, {
      method: 'PATCH',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Could not update user status.');
      return;
    }
    loadAll();
  };

  const updateWhyCard = (idx: number, field: keyof WhyChooseItem, value: string) => {
    if (!settings) return;
    const next = [...settings.why_choose_us];
    next[idx] = { ...next[idx], [field]: value };
    setSettings({ ...settings, why_choose_us: next });
  };

  if (loading || !settings) {
    return <div className="p-8 text-sm text-neutral-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Original Brand Logo & Favicon Generator */}
      <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={settings.logo_url || '/uploads/bella-ciao-logo.png'}
              alt="Current restaurant logo"
              className="w-16 h-16 rounded-full object-contain bg-[#141416] border border-black/10 shrink-0"
            />
            <div>
              <h3 className="font-bold text-base text-[#141416]">
                Original Brand Logo & Search Favicons
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Supports transparent PNG and WEBP logos. Uploading replaces the header/footer logo and regenerates square favicons without distortion.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-[#141416] hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer shrink-0">
            <Upload className="w-4 h-4" />
            <span>{uploadingLogo ? 'Uploading...' : 'Upload PNG / WEBP Logo'}</span>
            <input
              type="file"
              accept="image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadLogo(file);
              }}
            />
          </label>
        </div>

        {settings.logo_is_placeholder_crop && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              The active logo is currently the cropped emblem extracted from the attached menu photo. Upload your high-resolution transparent PNG or WEBP logo above for crisp rendering across headers and favicons.
            </span>
          </div>
        )}
      </div>

      {/* Main Website, WhatsApp, Announcement & Why Choose Us Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-base text-[#141416]">
            Business Identity, Location & Ordering Settings
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-name" className="block text-xs font-bold text-neutral-700 mb-1">
                Restaurant Name
              </label>
              <input
                id="set-name"
                type="text"
                value={settings.restaurant_name}
                onChange={(e) => setSettings({ ...settings, restaurant_name: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-tagline" className="block text-xs font-bold text-neutral-700 mb-1">
                Tagline (Leave blank or set your official tagline)
              </label>
              <input
                id="set-tagline"
                type="text"
                value={settings.tagline}
                onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                placeholder="Optional official tagline"
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-whatsapp" className="block text-xs font-bold text-neutral-700 mb-1">
                WhatsApp Order Receiver Number (with country code, e.g. +923001234567)
              </label>
              <input
                id="set-whatsapp"
                type="text"
                value={settings.whatsapp_number}
                onChange={(e) => setSettings({ ...settings, whatsapp_number: e.target.value })}
                placeholder="+923001234567"
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="set-phone" className="block text-xs font-bold text-neutral-700 mb-1">
                Display Phone Number
              </label>
              <input
                id="set-phone"
                type="text"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                placeholder="03XX-XXXXXXX"
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="set-address" className="block text-xs font-bold text-neutral-700 mb-1">
                Verified Street Address
              </label>
              <input
                id="set-address"
                type="text"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-maps" className="block text-xs font-bold text-neutral-700 mb-1">
                Google Maps Listing URL
              </label>
              <input
                id="set-maps"
                type="url"
                value={settings.maps_url}
                onChange={(e) => setSettings({ ...settings, maps_url: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-hours" className="block text-xs font-bold text-neutral-700 mb-1">
                Opening Hours
              </label>
              <input
                id="set-hours"
                type="text"
                value={settings.opening_hours}
                onChange={(e) => setSettings({ ...settings, opening_hours: e.target.value })}
                placeholder="e.g. Daily 12:00 PM – 2:00 AM"
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-payments" className="block text-xs font-bold text-neutral-700 mb-1">
                Accepted Payment Methods (comma-separated)
              </label>
              <input
                id="set-payments"
                type="text"
                value={paymentInput}
                onChange={(e) => setPaymentInput(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="set-delivery" className="block text-xs font-bold text-neutral-700 mb-1">
                Standard Delivery Fee ({settings.currency})
              </label>
              <input
                id="set-delivery"
                type="number"
                min={0}
                value={settings.delivery_fee}
                onChange={(e) => setSettings({ ...settings, delivery_fee: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="set-min-order" className="block text-xs font-bold text-neutral-700 mb-1">
                Minimum Delivery Order ({settings.currency})
              </label>
              <input
                id="set-min-order"
                type="number"
                min={0}
                value={settings.min_order_amount}
                onChange={(e) =>
                  setSettings({ ...settings, min_order_amount: Number(e.target.value) })
                }
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label htmlFor="set-fb" className="block text-xs font-bold text-neutral-700 mb-1">
                Facebook URL
              </label>
              <input
                id="set-fb"
                type="text"
                value={settings.social_links?.facebook || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    social_links: { ...settings.social_links, facebook: e.target.value },
                  })
                }
                placeholder="https://facebook.com/..."
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-ig" className="block text-xs font-bold text-neutral-700 mb-1">
                Instagram URL
              </label>
              <input
                id="set-ig"
                type="text"
                value={settings.social_links?.instagram || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    social_links: { ...settings.social_links, instagram: e.target.value },
                  })
                }
                placeholder="https://instagram.com/..."
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>
            <div>
              <label htmlFor="set-tt" className="block text-xs font-bold text-neutral-700 mb-1">
                TikTok URL
              </label>
              <input
                id="set-tt"
                type="text"
                value={settings.social_links?.tiktok || ''}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    social_links: { ...settings.social_links, tiktok: e.target.value },
                  })
                }
                placeholder="https://tiktok.com/..."
                className="w-full h-10 px-3 rounded-lg border border-black/15 text-sm"
              />
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.urdu_enabled}
                onChange={(e) => setSettings({ ...settings, urdu_enabled: e.target.checked })}
                className="w-4 h-4 accent-[#C8102E]"
              />
              <span>Enable Urdu language toggle on storefront</span>
            </label>
          </div>
        </div>

        {/* Announcement Bar */}
        <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-[#141416]">Top Announcement Bar</h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.announcement_bar?.enabled)}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    announcement_bar: {
                      ...settings.announcement_bar,
                      enabled: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-[#C8102E]"
              />
              <span>Show announcement bar</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={settings.announcement_bar?.message || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  announcement_bar: { ...settings.announcement_bar, message: e.target.value },
                })
              }
              placeholder="Promotional message"
              className="h-10 px-3 rounded-lg border border-black/15 text-sm"
            />
            <input
              type="text"
              value={settings.announcement_bar?.hoursText || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  announcement_bar: { ...settings.announcement_bar, hoursText: e.target.value },
                })
              }
              placeholder="Opening hours highlight"
              className="h-10 px-3 rounded-lg border border-black/15 text-sm"
            />
            <input
              type="text"
              value={settings.announcement_bar?.deliveryPromo || ''}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  announcement_bar: {
                    ...settings.announcement_bar,
                    deliveryPromo: e.target.value,
                  },
                })
              }
              placeholder="Delivery note"
              className="h-10 px-3 rounded-lg border border-black/15 text-sm"
            />
          </div>
        </div>

        {/* Why Choose Us Editable Cards */}
        <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4">
          <h3 className="font-bold text-base text-[#141416]">Why Choose Us Highlights</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {settings.why_choose_us.map((card, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-neutral-50 border border-black/8 space-y-2">
                <input
                  type="text"
                  value={card.title}
                  onChange={(e) => updateWhyCard(idx, 'title', e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-black/15 text-sm font-semibold bg-white"
                />
                <textarea
                  rows={2}
                  value={card.description}
                  onChange={(e) => updateWhyCard(idx, 'description', e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-black/15 text-xs bg-white"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-6 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Website Settings'}</span>
          </button>
        </div>
      </form>

      {/* Staff Accounts & Database Backup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-black/8 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#C8102E]" />
            <h3 className="font-bold text-base text-[#141416]">
              Owner & Staff Accounts (Role-Based Access)
            </h3>
          </div>

          <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              required
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="Username"
              className="h-10 px-3 rounded-lg border border-black/15 text-xs"
            />
            <input
              required
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Email"
              className="h-10 px-3 rounded-lg border border-black/15 text-xs"
            />
            <input
              required
              minLength={8}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Password (8+ chars)"
              className="h-10 px-3 rounded-lg border border-black/15 text-xs"
            />
            <div className="flex gap-1.5">
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'staff' | 'owner')}
                className="flex-1 h-10 px-2 rounded-lg border border-black/15 text-xs bg-white"
              >
                <option value="staff">Staff</option>
                <option value="owner">Owner</option>
              </select>
              <button
                type="submit"
                aria-label="Create staff account"
                className="h-10 px-3 rounded-lg bg-[#141416] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </form>

          <div className="divide-y divide-black/8">
            {users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#141416]">{u.username}</span>
                  <span className="text-neutral-500 ml-2">{u.email}</span>
                  <span className="ml-2 uppercase font-mono font-bold text-[11px] text-[#C8102E]">
                    {u.role}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleUser(u.id)}
                  className={`px-2.5 h-7 rounded font-semibold cursor-pointer ${
                    u.active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  {u.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-black/8 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-[#C8102E]" />
              <h3 className="font-bold text-base text-[#141416]">
                Database Backup & Recovery
              </h3>
            </div>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Download a consistent snapshot of the SQLite restaurant database (menu, orders, payments, expenses, settings, and audit logs). Store backups safely off-site before bulk updates.
            </p>
          </div>
          <a
            href="/api/admin/backup"
            className="h-11 px-4 rounded-xl bg-[#141416] hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Database className="w-4 h-4 text-[#FACC15]" />
            <span>Download SQLite Backup (.db)</span>
          </a>
        </div>
      </div>

      {/* Security & Action Audit Log */}
      <div className="bg-white border border-black/8 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/8">
          <h3 className="font-bold text-sm text-[#141416]">Recent Security & Admin Audit Logs</h3>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-neutral-50 text-neutral-500 sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                <th className="py-2.5 px-4 font-semibold">Actor</th>
                <th className="py-2.5 px-4 font-semibold">Action</th>
                <th className="py-2.5 px-4 font-semibold">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-4 font-mono text-neutral-500 whitespace-nowrap">
                    {l.created_at.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2 px-4 font-medium">
                    {l.actor_name} ({l.actor_role})
                  </td>
                  <td className="py-2 px-4 font-mono text-[#141416]">{l.action}</td>
                  <td className="py-2 px-4 text-neutral-600">
                    {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
