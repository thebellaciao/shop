import React, { useState } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  PackageSearch,
  Phone,
  ShieldCheck,
  Sparkles,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import type { Category, Product, StorefrontSettings } from '../types';
import { formatPKR, getStartingPrice, LABELS, resolveAssetUrl } from '../utils/format';
import { lookupStaticOrderStatus } from '../utils/staticStore';
import { GoogleMapsLocation, type GooglePlaceSnapshot } from './GoogleMapsLocation';

interface StorefrontExtrasProps {
  settings: StorefrontSettings;
  categories: Category[];
  products: Product[];
  lang: 'en' | 'ur';
  staticMode?: boolean;
  lastOrderNumber?: string;
  onSelectProduct: (product: Product) => void;
  onQuickOrder: (product: Product) => void;
  onNavigateAdmin: () => void;
}

interface OrderStatusResult {
  order_number: string;
  order_status: string;
  order_type: string;
  total_amount: number;
  created_at: string;
}

export const StorefrontExtras: React.FC<StorefrontExtrasProps> = ({
  settings,
  categories,
  products,
  lang,
  staticMode = false,
  lastOrderNumber,
  onSelectProduct,
  onQuickOrder,
  onNavigateAdmin,
}) => {
  const t = LABELS[lang];
  const [placeInfo, setPlaceInfo] = useState<GooglePlaceSnapshot | null>(null);
  const [orderLookupInput, setOrderLookupInput] = useState(lastOrderNumber || '');
  const [orderLookupResult, setOrderLookupResult] = useState<OrderStatusResult | null>(null);
  const [orderLookupError, setOrderLookupError] = useState('');
  const [orderLookupLoading, setOrderLookupLoading] = useState(false);

  React.useEffect(() => {
    if (lastOrderNumber) {
      setOrderLookupInput(lastOrderNumber);
    }
  }, [lastOrderNumber]);

  const dealsCat = categories.find((c) => c.slug === 'special-deals');
  const offerProducts = products
    .filter(
      (p) =>
        p.available &&
        (p.category_id === dealsCat?.id ||
          (p.promo_price !== null && p.promo_price > 0)),
    )
    .slice(0, 4);

  const displayPhone = settings.phone || placeInfo?.nationalPhoneNumber || '';
  const rawWaDigits = (settings.whatsapp_number || displayPhone || '').replace(/\D/g, '');
  const cleanWa = rawWaDigits.startsWith('0') && rawWaDigits.length === 11
    ? `92${rawWaDigits.slice(1)}`
    : rawWaDigits;
  const waContactUrl = cleanWa.length >= 8 ? `https://wa.me/${cleanWa}` : null;
  const displayAddress = placeInfo?.formattedAddress || settings.address;
  const displayCoords = placeInfo?.location
    ? `${placeInfo.location.lat.toFixed(7)}° N, ${placeInfo.location.lng.toFixed(7)}° E`
    : '32.0386044° N, 74.1439805° E';

  const whyIcons = [UtensilsCrossed, ShieldCheck, Sparkles, Truck];

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = orderLookupInput.trim().toUpperCase();
    if (!code) {
      setOrderLookupError('Enter your order number (e.g. BC-00001).');
      setOrderLookupResult(null);
      return;
    }
    setOrderLookupLoading(true);
    setOrderLookupError('');
    setOrderLookupResult(null);
    try {
      if (staticMode) {
        const localMatch = lookupStaticOrderStatus(code);
        if (localMatch) {
          setOrderLookupResult(localMatch);
        } else {
          setOrderLookupError('Order not found in this browser.');
        }
        return;
      }

      const resp = await fetch(`./api/orders/status/${encodeURIComponent(code)}`);
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const localMatch = lookupStaticOrderStatus(code);
        if (localMatch) setOrderLookupResult(localMatch);
        else setOrderLookupError('Order not found.');
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        setOrderLookupError(data.error || 'Order not found.');
      } else {
        setOrderLookupResult(data as OrderStatusResult);
      }
    } catch {
      const localMatch = lookupStaticOrderStatus(code);
      if (localMatch) setOrderLookupResult(localMatch);
      else setOrderLookupError('Unable to check order status right now.');
    } finally {
      setOrderLookupLoading(false);
    }
  };

  return (
    <>
      {/* Special Offers */}
      {offerProducts.length > 0 && (
        <section id="offers" className="bg-[#141416] text-white py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex items-baseline justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-semibold text-[#FACC15]">
                  Limited-Time Bundles & Value Deals
                </p>
                <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-white">
                  {t.specialOffersTitle}
                </h2>
              </div>
              <a
                href="#menu"
                className="text-xs sm:text-sm font-semibold text-[#FACC15] hover:underline whitespace-nowrap"
              >
                All Menu Items
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
              {offerProducts.map((deal) => {
                const price = getStartingPrice(deal.base_price, deal.promo_price, deal.sizes);
                return (
                  <div
                    key={deal.id}
                    className="bg-[#1E1E22] border border-white/10 rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(deal)}
                      className="text-left cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-black/40 overflow-hidden">
                        {deal.image_url && (
                          <img
                            src={resolveAssetUrl(deal.image_url)}
                            alt={deal.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-3 sm:p-4">
                        <h3 className="font-bold text-sm sm:text-base text-white line-clamp-2">
                          {deal.name}
                        </h3>
                        {deal.description && (
                          <p className="mt-1 text-xs text-white/65 line-clamp-2 hidden sm:block">
                            {deal.description}
                          </p>
                        )}
                      </div>
                    </button>
                    <div className="px-3 pb-3 sm:px-4 sm:pb-4 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      <span className="font-mono tabular-nums font-bold text-xs sm:text-base text-[#FACC15] whitespace-nowrap">
                        {formatPKR(price, settings.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onQuickOrder(deal)}
                        className="h-9 px-3 sm:h-10 sm:px-3.5 rounded-lg bg-[#C8102E] hover:bg-[#A60D25] text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Order
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Why Choose Us + Interactive Order Status Tracker */}
      <section className="bg-white py-12 sm:py-16 border-t border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div>
            <div className="max-w-xl mb-8">
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#141416]">
                {t.whyChooseTitle}
              </h2>
              <p className="mt-2 text-sm text-neutral-600">
                Built around straightforward ordering, freshly baked dough, and reliable local delivery or pickup.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {settings.why_choose_us.map((item, idx) => {
                const Icon = whyIcons[idx % whyIcons.length];
                return (
                  <div
                    key={idx}
                    className="p-5 rounded-xl bg-[#FAFAFA] border border-black/8"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#C8102E]/10 text-[#C8102E] flex items-center justify-center mb-3">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-base text-[#141416]">{item.title}</h3>
                    <p className="mt-1.5 text-sm text-neutral-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Track Order Bar */}
          <div
            id="track-order"
            className="bg-[#FAFAFA] border border-black/10 rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="max-w-lg">
              <p className="text-xs font-semibold text-[#C8102E] flex items-center gap-1.5">
                <PackageSearch className="w-4 h-4" />
                <span>Live Kitchen Status</span>
              </p>
              <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141416] mt-1">
                Track Your Order
              </h3>
              <p className="text-sm text-neutral-600 mt-1">
                Enter your Order Number (e.g. <span className="font-mono font-semibold">BC-00001</span>) to check live preparation and delivery status.
              </p>
            </div>

            <div className="w-full lg:max-w-md space-y-3 min-w-0">
              <form onSubmit={handleTrackOrder} className="flex items-center gap-2 min-w-0">
                <label htmlFor="track-order-input" className="sr-only">
                  Order Number
                </label>
                <input
                  id="track-order-input"
                  type="text"
                  value={orderLookupInput}
                  onChange={(e) => setOrderLookupInput(e.target.value)}
                  placeholder="Order # (e.g. BC-00001)"
                  className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-white border border-black/15 text-sm font-mono uppercase focus:outline-none focus:border-[#C8102E]"
                />
                <button
                  type="submit"
                  disabled={orderLookupLoading}
                  className="h-11 px-3.5 sm:px-5 rounded-xl bg-[#141416] hover:bg-[#C8102E] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {orderLookupLoading ? 'Checking...' : 'Check Status'}
                </button>
              </form>

              {orderLookupError && (
                <p className="text-xs font-medium text-[#C8102E]">{orderLookupError}</p>
              )}

              {orderLookupResult && (
                <div className="bg-white border border-black/10 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                  <div>
                    <p className="font-mono font-bold text-[#141416]">
                      {orderLookupResult.order_number} ·{' '}
                      <span className="capitalize">{orderLookupResult.order_type}</span>
                    </p>
                    <p className="text-neutral-500 text-xs mt-0.5">
                      Total: {formatPKR(orderLookupResult.total_amount, settings.currency)}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#141416] font-bold text-xs whitespace-nowrap">
                    {orderLookupResult.order_status}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Verified Google Maps Location & Contact */}
      <section id="contact" className="bg-[#FAFAFA] py-12 sm:py-16 border-t border-black/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 bg-white border border-black/8 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold text-[#C8102E]">
                  Verified Google Maps Listing · Wazirabad
                </p>
                <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#141416] mt-1">
                  {t.locationTitle}
                </h2>

                <div className="mt-6 space-y-4 text-sm text-neutral-700">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#C8102E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#141416]">
                        {placeInfo?.displayName || 'The Bella Ciao Pizza Point'}
                      </p>
                      <p className="text-neutral-600">{displayAddress}</p>
                      <p className="text-xs font-mono text-neutral-400 mt-0.5">
                        {displayCoords}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#C8102E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#141416]">Opening Hours</p>
                      <p className="text-neutral-600">
                        {settings.opening_hours || 'Configure hours in Admin Settings'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Phone className="w-5 h-5 text-[#C8102E] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#141416]">Phone & WhatsApp</p>
                      <p className="text-neutral-600">
                        {displayPhone || 'Configure phone & WhatsApp in Admin Settings'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={settings.maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#141416] hover:bg-neutral-800 text-white text-sm font-semibold transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[#FACC15]" />
                  <span>{t.getDirections}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                {waContactUrl && (
                  <a
                    href={waContactUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-[#141416] text-sm font-bold transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.chatWhatsApp}</span>
                  </a>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 bg-[#141416] text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <img
                    src={resolveAssetUrl(settings.logo_url, './uploads/bella-ciao-logo.png')}
                    alt={`${settings.restaurant_name} original logo`}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-contain rounded-full bg-black"
                  />
                  <div>
                    <h3 className="font-display font-extrabold text-2xl">
                      {settings.restaurant_name}
                    </h3>
                    {settings.tagline && (
                      <p className="text-xs text-[#FACC15]">{settings.tagline}</p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-white/75 leading-relaxed">
                  Direct WhatsApp ordering ensures your order reaches our kitchen immediately with zero middleman fees. Delivery fee:{' '}
                  <span className="font-mono text-white">
                    {formatPKR(settings.delivery_fee, settings.currency)}
                  </span>
                  {settings.min_order_amount > 0
                    ? ` · Min delivery order: ${formatPKR(settings.min_order_amount, settings.currency)}`
                    : ''}
                  .
                </p>
              </div>

              <div className="mt-6 pt-6 border-t border-white/10">
                <p className="text-xs text-white/55 mb-2">Accepted Payment Methods</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium text-white">
                  {settings.payment_methods.map((pm, idx) => (
                    <React.Fragment key={pm}>
                      {idx > 0 && <span className="text-white/30" aria-hidden="true">·</span>}
                      <span>{pm}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Google Map at the End Showing Address via Google Maps */}
          <GoogleMapsLocation settings={settings} staticMode={staticMode} onPlaceLoaded={setPlaceInfo} />
        </div>
      </section>

      {/* Clean Footer */}
      <footer className="bg-[#141416] text-white/80 py-10 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img
              src={resolveAssetUrl(settings.logo_url, './uploads/bella-ciao-logo.png')}
              alt={`${settings.restaurant_name} logo`}
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-contain rounded-full bg-black"
            />
            <div>
              <p className="font-display font-bold text-lg text-white">
                {settings.restaurant_name}
              </p>
              <p className="text-xs text-white/55">
                {settings.opening_hours} · {displayAddress}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <a
              href={settings.maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Google Maps
            </a>
            {settings.social_links?.facebook && (
              <a href={settings.social_links.facebook} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Facebook
              </a>
            )}
            {settings.social_links?.instagram && (
              <a href={settings.social_links.instagram} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Instagram
              </a>
            )}
            {settings.social_links?.tiktok && (
              <a href={settings.social_links.tiktok} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                TikTok
              </a>
            )}
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="text-white/50">
              © {new Date().getFullYear()} {settings.restaurant_name}
            </span>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#FACC15] font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Back Office</span>
            </button>
          </div>
        </div>
      </footer>
    </>
  );
};
