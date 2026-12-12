import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  FileSearch,
  Image,
  LayoutDashboard,
  LogOut,
  Settings,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { AdminAuth, type AdminSessionUser } from './admin/AdminAuth';
import { AdminOverview } from './admin/AdminOverview';
import { AdminOrders } from './admin/AdminOrders';
import { AdminMenu } from './admin/AdminMenu';
import { AdminBanners } from './admin/AdminBanners';
import { AdminFinance } from './admin/AdminFinance';
import { AdminInsights } from './admin/AdminInsights';
import { AdminSettings } from './admin/AdminSettings';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'menu'
  | 'banners'
  | 'finance'
  | 'insights'
  | 'settings';

interface AdminAppProps {
  logoUrl: string;
  staticMode?: boolean;
  onLogoUpdated: (nextUrl: string) => void;
  onBackToStore: () => void;
}

export const AdminApp: React.FC<AdminAppProps> = ({
  logoUrl,
  staticMode = false,
  onLogoUpdated,
  onBackToStore,
}) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [user, setUser] = useState<AdminSessionUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  const checkSession = useCallback(async () => {
    if (staticMode) {
      setAuthLoading(false);
      return;
    }
    setAuthLoading(true);
    try {
      const resp = await fetch('./api/auth/status');
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = await resp.json();
      setInitialized(Boolean(data.initialized));
      setEnvPasscodeConfigured(Boolean(data.envPasscodeConfigured));
      setUser(data.authenticated ? data.user : null);
    } finally {
      setAuthLoading(false);
    }
  }, [staticMode]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const handleLogout = async () => {
    await fetch('./api/auth/logout', {
      method: 'POST',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    setUser(null);
    setActiveTab('overview');
  };

  if (staticMode) {
    return (
      <div className="min-h-screen bg-[#141416] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#1E1E22] border border-white/10 rounded-2xl p-6 text-center space-y-4">
          <img
            src={logoUrl || './uploads/bella-ciao-logo.png'}
            alt="Bella Ciao Logo"
            className="w-16 h-16 mx-auto rounded-full object-contain bg-black"
          />
          <h1 className="font-display font-extrabold text-2xl">
            Admin Back Office Requires Live Server
          </h1>
          <p className="text-sm text-white/75 leading-relaxed">
            GitHub Pages serves the static ordering website (menu, cart, and WhatsApp order checkout). To log in and edit prices, banners, or track live kitchen orders, open your full-stack app URL.
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full h-11 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Menu</span>
          </button>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#141416] text-white flex items-center justify-center text-sm">
        Checking management session...
      </div>
    );
  }

  if (!user) {
    return (
      <AdminAuth
        initialized={initialized}
        envPasscodeConfigured={envPasscodeConfigured}
        logoUrl={logoUrl}
        onAuthenticated={(u) => {
          setInitialized(true);
          setUser(u);
        }}
        onBackToStore={onBackToStore}
      />
    );
  }

  const isOwner = user.role === 'owner';

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    ownerOnly?: boolean;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'menu', label: 'Menu', icon: UtensilsCrossed },
    { id: 'banners', label: 'Banners & Promos', icon: Image },
    { id: 'finance', label: 'Finance & Audit', icon: BarChart3, ownerOnly: true },
    { id: 'insights', label: 'Docs & Research', icon: FileSearch, ownerOnly: true },
    { id: 'settings', label: 'Settings', icon: Settings, ownerOnly: true },
  ];

  const visibleTabs = navItems.filter((item) => !item.ownerOnly || isOwner);
  const currentTab: AdminTab =
    visibleTabs.some((t) => t.id === activeTab) ? activeTab : 'overview';

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#141416] flex flex-col">
      {/* Top Executive Admin Bar */}
      <header className="bg-[#141416] text-white border-b border-white/10 sticky top-0 z-30 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logoUrl || '/uploads/bella-ciao-logo.png'}
              alt="Bella Ciao Logo"
              className="w-9 h-9 rounded-full object-contain bg-black shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-extrabold text-xl leading-none truncate">
                Bella Ciao Admin
              </p>
              <p className="text-[11px] text-white/60 mt-0.5 truncate">
                Signed in as <strong className="text-[#FACC15]">{user.username}</strong> ({user.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">View Storefront</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg bg-[#C8102E] hover:bg-[#A60D25] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <nav
          aria-label="Admin navigation"
          className="bg-[#1E1E22] border-t border-white/10 overflow-x-auto no-scrollbar"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1">
            {visibleTabs.map((item) => {
              const Icon = item.icon;
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`h-11 px-3.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#FACC15] text-[#FACC15]'
                      : 'border-transparent text-white/70 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {currentTab === 'overview' && (
          <AdminOverview onSelectOrderTab={() => setActiveTab('orders')} />
        )}
        {currentTab === 'orders' && <AdminOrders role={user.role} />}
        {currentTab === 'menu' && <AdminMenu />}
        {currentTab === 'banners' && <AdminBanners role={user.role} />}
        {currentTab === 'finance' && isOwner && <AdminFinance />}
        {currentTab === 'insights' && isOwner && <AdminInsights />}
        {currentTab === 'settings' && isOwner && (
          <AdminSettings onLogoUpdated={onLogoUpdated} />
        )}
      </main>
    </div>
  );
};
