import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AdminApp } from './components/AdminApp';
import { CartDrawer } from './components/CartDrawer';
import { Header } from './components/Header';
import { HeroSlider } from './components/HeroSlider';
import { MenuSection } from './components/MenuSection';
import { ProductModal } from './components/ProductModal';
import { StorefrontExtras } from './components/StorefrontExtras';
import type { CartItem, Product, StorefrontData } from './types';
import { resolveAssetUrl } from './utils/format';
import { STATIC_STOREFRONT } from './utils/staticStore';

const CART_STORAGE_KEY = 'bc_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [route, setRoute] = useState<'store' | 'admin'>(() =>
    window.location.pathname.endsWith('/admin') || window.location.hash === '#admin'
      ? 'admin'
      : 'store',
  );
  const [storefront, setStorefront] = useState<StorefrontData | null>(null);
  const [staticMode, setStaticMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [lang, setLang] = useState<'en' | 'ur'>('en');
  const [toastMessage, setToastMessage] = useState('');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [lastOrderNumber, setLastOrderNumber] = useState(() => {
    try {
      return localStorage.getItem('bc_last_order_v1') || '';
    } catch {
      return '';
    }
  });

  const fetchStorefront = useCallback(async () => {
    const isLikelyStaticHost =
      window.location.hostname.endsWith('.github.io') ||
      window.location.pathname.startsWith('/shop');
    if (isLikelyStaticHost) {
      setStaticMode(true);
      setStorefront(STATIC_STOREFRONT);
      setLoadError('');
      setLoading(false);
      return;
    }

    try {
      const resp = await fetch('./api/storefront');
      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || !contentType.includes('application/json')) {
        throw new Error('Static host mode');
      }
      const data = (await resp.json()) as StorefrontData;
      setStorefront(data);
      setStaticMode(false);
      if (data.settings.language === 'ur' && data.settings.urdu_enabled) {
        setLang('ur');
      }
      setLoadError('');
    } catch {
      // Graceful fallback for static hosts (e.g. GitHub Pages) with no Node backend
      setStaticMode(true);
      setStorefront(STATIC_STOREFRONT);
      setLoadError('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
  }, [fetchStorefront]);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    const onLocationChange = () => {
      setRoute(
        window.location.pathname.endsWith('/admin') || window.location.hash === '#admin'
          ? 'admin'
          : 'store',
      );
    };
    window.addEventListener('popstate', onLocationChange);
    window.addEventListener('hashchange', onLocationChange);
    return () => {
      window.removeEventListener('popstate', onLocationChange);
      window.removeEventListener('hashchange', onLocationChange);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const navigateTo = (target: 'store' | 'admin') => {
    if (staticMode || window.location.pathname.includes('/shop')) {
      window.location.hash = target === 'admin' ? '#admin' : '';
    } else {
      const targetPath = target === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
    setRoute(target);
    if (target === 'store' && !staticMode) {
      fetchStorefront();
    }
  };

  const handleSaveToCart = (
    newItem: CartItem,
    replaceCartKey?: string,
    openCheckoutAfter = false,
  ) => {
    setCart((prev) => {
      const base = replaceCartKey ? prev.filter((it) => it.cartKey !== replaceCartKey) : prev;
      const existingIdx = base.findIndex((it) => it.cartKey === newItem.cartKey);
      if (existingIdx >= 0) {
        const next = [...base];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: Math.min(50, next[existingIdx].quantity + newItem.quantity),
        };
        return next;
      }
      return [...base, newItem];
    });
    if (openCheckoutAfter) {
      setCartOpen(true);
    } else {
      showToast(
        `Added ${newItem.productName}${newItem.sizeName ? ` (${newItem.sizeName})` : ''}`,
      );
    }
  };

  const handleQuickOrderProduct = (prod: Product) => {
    if (!prod.available) return;
    const sizeObj = prod.sizes.length > 0 ? prod.sizes[0] : null;
    const unitPrice = sizeObj
      ? sizeObj.price
      : prod.promo_price !== null && prod.promo_price > 0
      ? prod.promo_price
      : prod.base_price;
    handleSaveToCart(
      {
        cartKey: `${prod.id}::${sizeObj?.name ?? 'std'}::::`,
        productId: prod.id,
        productName: prod.name,
        imageUrl: prod.image_url,
        sizeName: sizeObj ? sizeObj.name : null,
        selectedExtras: [],
        quantity: 1,
        notes: '',
        estimatedUnitPrice: unitPrice,
      },
      undefined,
      true,
    );
  };

  const handleUpdateQty = (cartKey: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((it) => it.cartKey !== cartKey));
      return;
    }
    setCart((prev) =>
      prev.map((it) =>
        it.cartKey === cartKey ? { ...it, quantity: Math.min(50, nextQty) } : it,
      ),
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((it) => it.cartKey !== cartKey));
  };

  const handleEditCartItem = (item: CartItem) => {
    const prod = storefront?.products.find((p) => p.id === item.productId);
    if (!prod) return;
    setEditingCartItem(item);
    setSelectedProduct(prod);
    setCartOpen(false);
  };

  const handleSelectProduct = (prod: Product, preferredSizeName?: string) => {
    if (preferredSizeName) {
      const sizeObj = prod.sizes.find((s) => s.name === preferredSizeName);
      if (sizeObj) {
        setEditingCartItem({
          cartKey: '',
          productId: prod.id,
          productName: prod.name,
          imageUrl: prod.image_url,
          sizeName: sizeObj.name,
          selectedExtras: [],
          quantity: 1,
          notes: '',
          estimatedUnitPrice: sizeObj.price,
        });
        setSelectedProduct(prod);
        return;
      }
    }
    setEditingCartItem(null);
    setSelectedProduct(prod);
  };

  const quotaBanner = quotaExceeded && (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  );

  if (route === 'admin') {
    return (
      <>
        {quotaBanner}
        <AdminApp
          logoUrl={resolveAssetUrl(storefront?.settings.logo_url, './uploads/bella-ciao-logo.png')}
          staticMode={staticMode}
          onLogoUpdated={(nextUrl) =>
            setStorefront((prev) =>
              prev
                ? {
                    ...prev,
                    settings: {
                      ...prev.settings,
                      logo_url: nextUrl,
                      logo_is_placeholder_crop: false,
                    },
                  }
                : prev,
            )
          }
          onBackToStore={() => navigateTo('store')}
        />
      </>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#141416] flex items-center justify-center">
            <img
              src="./uploads/bella-ciao-logo.png"
              alt="Bella Ciao Logo"
              className="w-10 h-10 object-contain rounded-full"
            />
          </div>
          <p className="font-display font-bold text-2xl text-[#141416]">
            Bella Ciao Pizza Point
          </p>
          <p className="text-xs text-neutral-500">Loading menu & deals...</p>
        </div>
      </div>
    );
  }

  if (loadError || !storefront) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-black/10 rounded-2xl p-6 text-center space-y-3">
          <h1 className="font-display font-bold text-2xl text-[#141416]">
            Unable to Load Menu
          </h1>
          <p className="text-sm text-neutral-600">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              fetchStorefront();
            }}
            className="h-11 px-5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const totalCartItems = cart.reduce((acc, it) => acc + it.quantity, 0);
  const estimatedSubtotal = cart.reduce(
    (acc, it) => acc + it.estimatedUnitPrice * it.quantity,
    0,
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141416]">
      {quotaBanner}

      <Header
        settings={storefront.settings}
        products={storefront.products}
        cartCount={totalCartItems}
        lang={lang}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectProduct={(prod) => handleSelectProduct(prod)}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'ur' : 'en'))}
        onOpenCart={() => setCartOpen(true)}
        onNavigateAdmin={() => navigateTo('admin')}
      />

      <main className="flex-1">
        <HeroSlider
          banners={storefront.banners}
          settings={storefront.settings}
        />

        <MenuSection
          categories={storefront.categories}
          products={storefront.products}
          currency={storefront.settings.currency}
          lang={lang}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectProduct={handleSelectProduct}
          onQuickAdd={(item) => handleSaveToCart(item)}
        />

        <StorefrontExtras
          settings={storefront.settings}
          categories={storefront.categories}
          products={storefront.products}
          lang={lang}
          staticMode={staticMode}
          lastOrderNumber={lastOrderNumber}
          onSelectProduct={(prod) => handleSelectProduct(prod)}
          onQuickOrder={handleQuickOrderProduct}
          onNavigateAdmin={() => navigateTo('admin')}
        />
      </main>

      <ProductModal
        product={selectedProduct}
        currency={storefront.settings.currency}
        initialCartItem={editingCartItem}
        onClose={() => {
          setSelectedProduct(null);
          setEditingCartItem(null);
        }}
        onSaveToCart={(item, replaceKey, openCheckoutAfter) =>
          handleSaveToCart(item, replaceKey || undefined, Boolean(openCheckoutAfter))
        }
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        products={storefront.products}
        settings={storefront.settings}
        staticMode={staticMode}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onEditItem={handleEditCartItem}
        onClearCart={() => setCart([])}
        onOrderSent={(orderNumber) => {
          setLastOrderNumber(orderNumber);
          try {
            localStorage.setItem('bc_last_order_v1', orderNumber);
          } catch {
            // ignore
          }
        }}
      />

      {totalCartItems > 0 && !cartOpen && !selectedProduct && (
        <div className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:right-5 sm:left-auto z-40">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full sm:w-auto h-12 px-5 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] text-white shadow-2xl border border-white/15 flex items-center justify-between sm:justify-center gap-4 text-sm font-semibold cursor-pointer transition-colors"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#FACC15] shrink-0" />
              <span className="truncate">
                {toastMessage ||
                  `${totalCartItems} ${totalCartItems === 1 ? 'item' : 'items'} · ${storefront.settings.currency} ${estimatedSubtotal.toLocaleString('en-US')}`}
              </span>
            </span>
            <span className="bg-[#FACC15] text-[#141416] font-bold text-xs px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0">
              Send Order →
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
