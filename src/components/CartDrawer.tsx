import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CartItem,
  OrderConfirmationResult,
  Product,
  ServerQuote,
  StorefrontSettings,
} from '../types';
import { formatPKR, resolveAssetUrl } from '../utils/format';
import { computeStaticQuote, submitStaticOrder } from '../utils/staticStore';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  products: Product[];
  settings: StorefrontSettings;
  staticMode?: boolean;
  onClose: () => void;
  onUpdateQty: (cartKey: string, nextQty: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onEditItem: (item: CartItem) => void;
  onClearCart: () => void;
  onOrderSent?: (orderNumber: string) => void;
}

const CUSTOMER_PROFILE_KEY = 'bc_customer_profile_v1';

interface SavedCustomerProfile {
  customerName: string;
  customerPhone: string;
  whatsappPhone: string;
  deliveryAddress: string;
  area: string;
  locationNotes: string;
  orderType: 'delivery' | 'pickup';
  paymentMethod: string;
}

function loadSavedProfile(defaultPayment: string): SavedCustomerProfile {
  try {
    const raw = localStorage.getItem(CUSTOMER_PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedCustomerProfile>;
      return {
        customerName: p.customerName || '',
        customerPhone: p.customerPhone || '',
        whatsappPhone: p.whatsappPhone || '',
        deliveryAddress: p.deliveryAddress || '',
        area: p.area || '',
        locationNotes: p.locationNotes || '',
        orderType: p.orderType === 'pickup' ? 'pickup' : 'delivery',
        paymentMethod: p.paymentMethod || defaultPayment,
      };
    }
  } catch {
    // ignore invalid saved profile
  }
  return {
    customerName: '',
    customerPhone: '',
    whatsappPhone: '',
    deliveryAddress: '',
    area: '',
    locationNotes: '',
    orderType: 'delivery',
    paymentMethod: defaultPayment,
  };
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `bc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function triggerWhatsAppDispatch(url: string) {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Fallback link remains visible in confirmation card
  }
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  products,
  settings,
  staticMode = false,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onEditItem,
  onClearCart,
  onOrderSent,
}) => {
  const defaultPayment = settings.payment_methods[0] || 'Cash on Delivery';
  const [initialProfile] = useState<SavedCustomerProfile>(() => loadSavedProfile(defaultPayment));

  const [confirmed, setConfirmed] = useState(false);
  const [orderType, setOrderType] = useState<'delivery' | 'pickup'>(initialProfile.orderType);
  const [discountInput, setDiscountInput] = useState('');
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoting, setQuoting] = useState(false);

  // Customer express checkout fields (saved locally for instant repeat orders)
  const [customerName, setCustomerName] = useState(initialProfile.customerName);
  const [customerPhone, setCustomerPhone] = useState(initialProfile.customerPhone);
  const [whatsappPhone, setWhatsappPhone] = useState(initialProfile.whatsappPhone);
  const [deliveryAddress, setDeliveryAddress] = useState(initialProfile.deliveryAddress);
  const [area, setArea] = useState(initialProfile.area);
  const [locationNotes, setLocationNotes] = useState(initialProfile.locationNotes);
  const [paymentMethod, setPaymentMethod] = useState(initialProfile.paymentMethod);
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(generateIdempotencyKey);
  const [confirmation, setConfirmation] = useState<OrderConfirmationResult | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (settings.payment_methods.length > 0 && !settings.payment_methods.includes(paymentMethod)) {
      setPaymentMethod(settings.payment_methods[0]);
    }
  }, [settings.payment_methods, paymentMethod]);

  useEffect(() => {
    try {
      localStorage.setItem(
        CUSTOMER_PROFILE_KEY,
        JSON.stringify({
          customerName,
          customerPhone,
          whatsappPhone,
          deliveryAddress,
          area,
          locationNotes,
          orderType,
          paymentMethod,
        } satisfies SavedCustomerProfile),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    customerName,
    customerPhone,
    whatsappPhone,
    deliveryAddress,
    area,
    locationNotes,
    orderType,
    paymentMethod,
  ]);

  // Fetch authoritative server-side quote whenever cart, orderType, or appliedCode changes
  useEffect(() => {
    if (!open || items.length === 0) {
      setQuote(null);
      setQuoteError('');
      return;
    }

    let cancelled = false;
    setQuoting(true);
    setQuoteError('');

    const mappedItems = items.map((it) => ({
      productId: it.productId,
      sizeName: it.sizeName,
      selectedExtras: it.selectedExtras,
      quantity: it.quantity,
      notes: it.notes,
    }));

    const runStaticQuote = () => {
      try {
        const q = computeStaticQuote({
          products,
          settings,
          orderType,
          discountCode: appliedCode,
          items: mappedItems,
        });
        if (!cancelled) {
          setQuote(q);
          setQuoteError('');
        }
      } catch (err) {
        if (!cancelled) {
          setQuoteError(err instanceof Error ? err.message : 'Unable to quote cart.');
          if (appliedCode) setAppliedCode(null);
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    };

    if (staticMode) {
      runStaticQuote();
      return () => {
        cancelled = true;
      };
    }

    fetch('./api/cart/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderType,
        discountCode: appliedCode,
        items: mappedItems,
      }),
    })
      .then(async (r) => {
        const contentType = r.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error('__STATIC_FALLBACK__');
        }
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Could not calculate total.');
        return data as ServerQuote;
      })
      .then((q) => {
        if (!cancelled) {
          setQuote(q);
          setQuoteError('');
          setQuoting(false);
        }
      })
      .catch((err) => {
        if (err instanceof Error && err.message === '__STATIC_FALLBACK__') {
          runStaticQuote();
          return;
        }
        if (!cancelled) {
          setQuoteError(err instanceof Error ? err.message : 'Unable to quote cart.');
          if (appliedCode) setAppliedCode(null);
          setQuoting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, items, products, settings, staticMode, orderType, appliedCode]);

  if (!open) return null;

  const currency = settings.currency || 'PKR';

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = discountInput.trim().toUpperCase();
    setAppliedCode(code || null);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (customerName.trim().length < 2) {
      setSubmitError('Please enter your full name.');
      return;
    }
    if (!/^[+\d\s\-()]{7,20}$/.test(customerPhone.trim())) {
      setSubmitError('Please enter a valid mobile phone number.');
      return;
    }
    if (orderType === 'delivery' && deliveryAddress.trim().length < 5) {
      setSubmitError('Please enter your complete delivery address.');
      return;
    }

    setSubmitting(true);
    const mappedItems = items.map((it) => ({
      productId: it.productId,
      sizeName: it.sizeName,
      selectedExtras: it.selectedExtras,
      quantity: it.quantity,
      notes: it.notes,
    }));

    const finishSuccess = (result: OrderConfirmationResult) => {
      setConfirmation(result);
      setConfirmed(true);
      onClearCart();
      setIdempotencyKey(generateIdempotencyKey());
      onOrderSent?.(result.orderNumber);

      if (result.whatsappConfigured && result.whatsappUrl) {
        triggerWhatsAppDispatch(result.whatsappUrl);
      }
    };

    try {
      if (staticMode) {
        finishSuccess(
          submitStaticOrder({
            products,
            settings,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            orderType,
            deliveryAddress: deliveryAddress.trim(),
            area: area.trim(),
            paymentMethod,
            instructions: instructions.trim(),
            discountCode: appliedCode,
            items: mappedItems,
          }),
        );
        return;
      }

      const resp = await fetch('./api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          whatsappPhone: whatsappPhone.trim(),
          orderType,
          deliveryAddress: deliveryAddress.trim(),
          area: area.trim(),
          locationNotes: locationNotes.trim(),
          paymentMethod,
          instructions: instructions.trim(),
          discountCode: appliedCode,
          items: mappedItems,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        finishSuccess(
          submitStaticOrder({
            products,
            settings,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            orderType,
            deliveryAddress: deliveryAddress.trim(),
            area: area.trim(),
            paymentMethod,
            instructions: instructions.trim(),
            discountCode: appliedCode,
            items: mappedItems,
          }),
        );
        return;
      }

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to submit order.');
      }

      finishSuccess(data as OrderConfirmationResult);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Network error submitting order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(confirmation.whatsappMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCloseDrawer = () => {
    if (confirmed) {
      setConfirmed(false);
      setConfirmation(null);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Express cart and order checkout"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 h-16 border-b border-black/10 flex items-center justify-between shrink-0">
          <h2 className="font-display font-extrabold text-2xl text-[#141416]">
            {confirmed ? 'Order Sent' : 'Quick Order & Checkout'}
          </h2>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close cart drawer"
            className="w-10 h-10 rounded-lg hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {confirmed && confirmation ? (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                      Order Sent · {confirmation.orderStatus}
                    </p>
                    <h3 className="font-display font-extrabold text-2xl mt-0.5">
                      Order {confirmation.orderNumber}
                    </h3>
                    <p className="text-sm mt-1 text-emerald-900">
                      Your order has been sent straight to our restaurant kitchen.
                      {confirmation.whatsappConfigured
                        ? ' WhatsApp was also launched with your full order receipt.'
                        : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-neutral-50 border border-black/10 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Subtotal</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatPKR(confirmation.subtotal, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Delivery</span>
                  <span className="font-mono tabular-nums font-medium">
                    {formatPKR(confirmation.deliveryFee, currency)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Discount</span>
                  <span className="font-mono tabular-nums font-medium">
                    - {formatPKR(confirmation.discountAmount, currency)}
                  </span>
                </div>
                <div className="pt-2 border-t border-black/10 flex justify-between text-base font-bold">
                  <span>Total Payable</span>
                  <span className="font-mono tabular-nums text-[#C8102E]">
                    {formatPKR(confirmation.totalAmount, currency)}
                  </span>
                </div>
              </div>

              {confirmation.whatsappConfigured && confirmation.whatsappUrl && (
                <a
                  href={confirmation.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-12 rounded-xl bg-[#25D366] hover:bg-[#1EBE5D] text-[#141416] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Open WhatsApp Receipt Again</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-500">
                    Order Summary Copy
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedMsg ? 'Copied' : 'Copy Message'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-neutral-100 text-xs text-neutral-800 whitespace-pre-wrap font-mono leading-relaxed max-h-48 overflow-y-auto">
                  {confirmation.whatsappMessage}
                </pre>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-12 h-12 text-neutral-300 mb-3" />
              <h3 className="font-display font-bold text-2xl text-neutral-800">
                Your cart is empty
              </h3>
              <p className="text-sm text-neutral-500 mt-1 max-w-xs">
                Tap Add or Order on any pizza, burger, or special deal to send an order in seconds.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-5 h-11 rounded-lg bg-[#C8102E] text-white font-semibold text-sm cursor-pointer"
              >
                Browse Menu
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Delivery / Pickup Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setOrderType('delivery')}
                  className={`h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    orderType === 'delivery'
                      ? 'bg-white text-[#141416] shadow-sm'
                      : 'text-neutral-600 hover:text-[#141416]'
                  }`}
                >
                  Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('pickup')}
                  className={`h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    orderType === 'pickup'
                      ? 'bg-white text-[#141416] shadow-sm'
                      : 'text-neutral-600 hover:text-[#141416]'
                  }`}
                >
                  Self Pickup
                </button>
              </div>

              {/* Cart Items */}
              <div className="divide-y divide-black/8">
                {items.map((item) => {
                  const quotedItem = quote?.items.find(
                    (q) =>
                      q.productId === item.productId &&
                      q.sizeName === item.sizeName &&
                      q.quantity === item.quantity,
                  );
                  const displayTotal = quotedItem
                    ? quotedItem.lineTotal
                    : item.estimatedUnitPrice * item.quantity;

                  return (
                    <div key={item.cartKey} className="py-3 flex gap-3">
                      {item.imageUrl && (
                        <img
                          src={resolveAssetUrl(item.imageUrl)}
                          alt={item.productName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-lg object-cover bg-neutral-100 shrink-0"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-semibold text-sm text-[#141416] leading-snug">
                            {item.productName}
                          </h4>
                          <span className="font-mono tabular-nums text-sm font-bold text-[#C8102E] shrink-0">
                            {formatPKR(displayTotal, currency)}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {[
                            item.sizeName,
                            item.selectedExtras.length > 0
                              ? item.selectedExtras.join(', ')
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Standard'}
                        </p>
                        {item.notes && (
                          <p className="text-xs text-neutral-500 italic mt-0.5">
                            Note: {item.notes}
                          </p>
                        )}

                        <div className="mt-2 flex items-center justify-between">
                          <div className="inline-flex items-center border border-black/12 rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.cartKey, item.quantity - 1)}
                              aria-label={`Decrease quantity of ${item.productName}`}
                              className="w-8 h-8 flex items-center justify-center text-neutral-600 hover:text-[#141416] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono tabular-nums text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(item.cartKey, item.quantity + 1)}
                              aria-label={`Increase quantity of ${item.productName}`}
                              className="w-8 h-8 flex items-center justify-center text-neutral-600 hover:text-[#141416] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditItem(item)}
                              aria-label={`Edit options for ${item.productName}`}
                              className="w-8 h-8 rounded-lg hover:bg-neutral-100 text-neutral-500 hover:text-[#141416] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartKey)}
                              aria-label={`Remove ${item.productName}`}
                              className="w-8 h-8 rounded-lg hover:bg-red-50 text-neutral-500 hover:text-red-600 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Discount Code Form */}
              <form onSubmit={handleApplyPromo} className="flex gap-2">
                <label htmlFor="promo-code" className="sr-only">
                  Discount code
                </label>
                <input
                  id="promo-code"
                  type="text"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="Promo code (e.g. BELLACIAO10)"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-black/15 text-xs sm:text-sm uppercase focus:outline-none focus:border-[#C8102E]"
                />
                <button
                  type="submit"
                  className="px-4 h-10 rounded-xl bg-[#141416] hover:bg-neutral-800 text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
                >
                  Apply
                </button>
              </form>

              {/* Server Totals Summary */}
              {quote && (
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-black/8 space-y-1.5 text-xs sm:text-sm">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Subtotal</span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatPKR(quote.subtotal, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600">
                      Delivery Fee ({orderType === 'pickup' ? 'Pickup' : 'Standard'})
                    </span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatPKR(quote.deliveryFee, currency)}
                    </span>
                  </div>
                  {quote.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({quote.appliedCode})</span>
                      <span className="font-mono tabular-nums font-semibold">
                        - {formatPKR(quote.discountAmount, currency)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-black/10 flex justify-between text-sm sm:text-base font-bold text-[#141416]">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums text-[#C8102E]">
                      {formatPKR(quote.totalAmount, currency)}
                    </span>
                  </div>
                </div>
              )}

              {/* Express Checkout Form Inline */}
              <form id="checkout-form" onSubmit={handlePlaceOrder} className="space-y-3 pt-2 border-t border-black/10">
                <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">
                  Your Details (Saved Automatically)
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="chk-name" className="block text-xs font-bold text-neutral-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      id="chk-name"
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-phone" className="block text-xs font-bold text-neutral-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      id="chk-phone"
                      required
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="03XX XXXXXXX"
                      className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                    />
                  </div>
                </div>

                {orderType === 'delivery' && (
                  <>
                    <div>
                      <label htmlFor="chk-address" className="block text-xs font-bold text-neutral-700 mb-1">
                        Delivery Address *
                      </label>
                      <input
                        id="chk-address"
                        required
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="House / Street / Shop number"
                        className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="chk-area" className="block text-xs font-bold text-neutral-700 mb-1">
                          Area
                        </label>
                        <input
                          id="chk-area"
                          type="text"
                          value={area}
                          onChange={(e) => setArea(e.target.value)}
                          placeholder="e.g. Cheema Colony"
                          className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                        />
                      </div>
                      <div>
                        <label htmlFor="chk-loc-notes" className="block text-xs font-bold text-neutral-700 mb-1">
                          Landmark
                        </label>
                        <input
                          id="chk-loc-notes"
                          type="text"
                          value={locationNotes}
                          onChange={(e) => setLocationNotes(e.target.value)}
                          placeholder="Near post office / gate"
                          className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="chk-payment" className="block text-xs font-bold text-neutral-700 mb-1">
                      Payment Method
                    </label>
                    <select
                      id="chk-payment"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm bg-white focus:outline-none focus:border-[#C8102E]"
                    >
                      {settings.payment_methods.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="chk-wa" className="block text-xs font-bold text-neutral-700 mb-1">
                      WhatsApp (Optional)
                    </label>
                    <input
                      id="chk-wa"
                      type="tel"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="Same as mobile"
                      className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="chk-inst" className="block text-xs font-bold text-neutral-700 mb-1">
                    Notes for Kitchen / Rider
                  </label>
                  <input
                    id="chk-inst"
                    type="text"
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Call on arrival, extra ketchup, etc."
                    className="w-full h-10 px-3 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
                  />
                </div>

                {(submitError || quoteError) && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError || quoteError}</span>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Sticky One-Click Send Order Footer */}
        {!confirmed && items.length > 0 && (
          <div className="p-4 border-t border-black/10 bg-white shrink-0">
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || quoting || Boolean(quoteError) || !quote}
              className="w-full h-12 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] disabled:bg-neutral-300 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Sending Order...'
                  : quoting
                  ? 'Updating Total...'
                  : quote
                  ? `Order & Send Now · ${formatPKR(quote.totalAmount, currency)}`
                  : 'Order & Send Now'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
