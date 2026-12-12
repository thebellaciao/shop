import React, { useMemo, useRef, useState } from 'react';
import { Menu, Search, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import type { Product, StorefrontSettings } from '../types';
import { formatPKR, getStartingPrice, LABELS, resolveAssetUrl } from '../utils/format';

interface HeaderProps {
  settings: StorefrontSettings;
  products: Product[];
  cartCount: number;
  lang: 'en' | 'ur';
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectProduct: (product: Product) => void;
  onToggleLang: () => void;
  onOpenCart: () => void;
  onNavigateAdmin: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  products,
  cartCount,
  lang,
  searchQuery,
  onSearchChange,
  onSelectProduct,
  onToggleLang,
  onOpenCart,
  onNavigateAdmin,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const blurTimerRef = useRef<number | null>(null);
  const t = LABELS[lang];

  const bar = settings.announcement_bar;

  const liveMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [products, searchQuery]);

  const handleSearchFocus = () => {
    if (blurTimerRef.current) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setSearchFocused(true);
  };

  const handleSearchBlur = () => {
    blurTimerRef.current = window.setTimeout(() => {
      setSearchFocused(false);
    }, 180);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    const menuEl = document.getElementById('menu');
    if (menuEl) {
      menuEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {bar?.enabled && !announcementDismissed && (
        <div className="bg-[#141416] text-white text-xs sm:text-sm py-2 px-4 border-b border-white/10">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {bar.message && <span className="font-medium text-white">{bar.message}</span>}
              {bar.hoursText && (
                <>
                  <span className="text-white/40" aria-hidden="true">·</span>
                  <span className="text-[#FACC15] font-medium">{bar.hoursText}</span>
                </>
              )}
              {bar.deliveryPromo && (
                <>
                  <span className="hidden sm:inline text-white/40" aria-hidden="true">·</span>
                  <span className="hidden sm:inline text-white/80">{bar.deliveryPromo}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Dismiss announcement"
              className="text-white/60 hover:text-white p-1 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-black/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand Logo & Name */}
          <a
            href="#top"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0"
          >
            <img
              src={resolveAssetUrl(settings.logo_url, './uploads/bella-ciao-logo.png')}
              alt={`${settings.restaurant_name} original logo`}
              referrerPolicy="no-referrer"
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-full shrink-0 bg-[#141416]"
            />
            <span className="font-display font-extrabold text-lg sm:text-2xl tracking-tight text-[#141416] whitespace-nowrap truncate max-w-[155px] sm:max-w-none">
              {settings.restaurant_name}
            </span>
          </a>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-5 text-sm font-semibold text-neutral-700"
          >
            <a href="#top" className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0">
              {t.home}
            </a>
            <a href="#menu" className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0">
              {t.menu}
            </a>
            <a href="#offers" className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0">
              {t.offers}
            </a>
            <a href="#track-order" className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0">
              {t.trackOrder}
            </a>
            <a href="#contact" className="hover:text-[#C8102E] transition-colors whitespace-nowrap shrink-0">
              {t.contact}
            </a>
          </nav>

          {/* Desktop Search Bar with Live Menu Dropdown */}
          <div className="hidden md:block relative flex-1 max-w-xs">
            <form onSubmit={handleSearchSubmit} className="relative">
              <label htmlFor="header-search-desktop" className="sr-only">
                Search menu items
              </label>
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="header-search-desktop"
                type="search"
                value={searchQuery}
                onFocus={handleSearchFocus}
                onBlur={handleSearchBlur}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full h-10 pl-9 pr-8 rounded-lg bg-neutral-100 border border-black/10 text-sm text-[#141416] placeholder:text-neutral-500 focus:bg-white focus:outline-none focus:border-[#C8102E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear header search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-black/12 rounded-xl shadow-xl overflow-hidden z-50">
                {liveMatches.length === 0 ? (
                  <p className="p-3 text-xs text-neutral-500 text-center">
                    No matching items found.
                  </p>
                ) : (
                  <div className="divide-y divide-black/5">
                    {liveMatches.map((item) => {
                      const price = getStartingPrice(item.base_price, item.promo_price, item.sizes);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSearchFocused(false);
                            onSelectProduct(item);
                          }}
                          className="w-full px-3 py-2.5 text-left flex items-center justify-between gap-2.5 hover:bg-neutral-50 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#141416] truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {item.description}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#C8102E] whitespace-nowrap shrink-0">
                            {formatPKR(price, settings.currency)}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchFocused(false);
                        document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="w-full py-2 px-3 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-[#C8102E] text-center cursor-pointer"
                    >
                      Filter all matching items in Menu
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls: Language, Admin Back Office Button, Cart, Mobile Hamburger */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {settings.urdu_enabled && (
              <button
                type="button"
                onClick={onToggleLang}
                aria-label="Switch language"
                className="hidden sm:inline-flex items-center justify-center px-2.5 h-10 text-xs font-semibold text-neutral-700 hover:text-[#141416] border border-neutral-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'en' ? 'اردو' : 'EN'}
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateAdmin}
              aria-label="Open Admin Back Office"
              className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-lg bg-[#141416] hover:bg-neutral-800 text-[#FACC15] font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.admin}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open shopping cart with ${cartCount} items`}
              className="relative inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 sm:h-11 px-2.5 sm:px-4 rounded-lg bg-[#C8102E] hover:bg-[#A60D25] text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{t.orderNow}</span>
              <span className="tabular-nums font-mono text-xs bg-[#FACC15] text-[#141416] font-bold px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile navigation"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-neutral-200 text-neutral-800 hover:bg-neutral-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Always-Accessible Mobile Search Row */}
        <div className="md:hidden border-t border-black/6 px-3 py-2 bg-neutral-50/90">
          <form onSubmit={handleSearchSubmit} className="relative">
            <label htmlFor="header-search-mobile" className="sr-only">
              Search menu items
            </label>
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="header-search-mobile"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-white border border-black/12 text-xs text-[#141416] placeholder:text-neutral-400 focus:outline-none focus:border-[#C8102E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear mobile search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-neutral-200 bg-white px-4 py-3 space-y-1">
            <a
              href="#top"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 rounded-lg"
            >
              {t.home}
            </a>
            <a
              href="#menu"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 rounded-lg"
            >
              {t.menu}
            </a>
            <a
              href="#offers"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 rounded-lg"
            >
              {t.offers}
            </a>
            <a
              href="#track-order"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 rounded-lg"
            >
              {t.trackOrder}
            </a>
            <a
              href="#contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-2.5 px-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 rounded-lg"
            >
              {t.contact}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateAdmin();
              }}
              className="w-full text-left py-2.5 px-3 text-sm font-bold text-[#C8102E] hover:bg-neutral-50 rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Back Office</span>
            </button>
            {settings.urdu_enabled && (
              <button
                type="button"
                onClick={() => {
                  onToggleLang();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2.5 px-3 text-sm font-semibold text-neutral-600 hover:bg-neutral-50 rounded-lg cursor-pointer"
              >
                {lang === 'en' ? 'زبان تبدیل کریں: اردو' : 'Switch Language: English'}
              </button>
            )}
          </div>
        )}
      </header>
    </>
  );
};
