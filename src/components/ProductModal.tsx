import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { CartItem, Product } from '../types';
import { formatPKR, resolveAssetUrl } from '../utils/format';

interface ProductModalProps {
  product: Product | null;
  currency: string;
  initialCartItem?: CartItem | null;
  onClose: () => void;
  onSaveToCart: (item: CartItem, replaceCartKey?: string, openCheckoutAfter?: boolean) => void;
}

export const ProductModal: React.FC<ProductModalProps> = ({
  product,
  currency,
  initialCartItem,
  onClose,
  onSaveToCart,
}) => {
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!product) return;
    if (initialCartItem) {
      setSelectedSize(initialCartItem.sizeName);
      setSelectedExtras(initialCartItem.selectedExtras);
      setQuantity(initialCartItem.quantity);
      setNotes(initialCartItem.notes);
    } else {
      setSelectedSize(product.sizes.length > 0 ? product.sizes[0].name : null);
      setSelectedExtras([]);
      setQuantity(1);
      setNotes('');
    }
  }, [product, initialCartItem]);

  if (!product) return null;

  const activeSizeObj =
    product.sizes.length > 0
      ? product.sizes.find((s) => s.name === selectedSize) || product.sizes[0]
      : null;

  const baseUnitPrice = activeSizeObj
    ? activeSizeObj.price
    : product.promo_price !== null && product.promo_price > 0
    ? product.promo_price
    : product.base_price;

  const extrasUnitTotal = product.extras
    .filter((ex) => selectedExtras.includes(ex.name))
    .reduce((acc, ex) => acc + ex.price, 0);

  const unitPrice = baseUnitPrice + extrasUnitTotal;
  const lineTotal = unitPrice * quantity;

  const toggleExtra = (name: string) => {
    setSelectedExtras((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
    );
  };

  const handleConfirm = (openCheckoutAfter = false) => {
    if (!product.available) return;
    const sortedExtras = [...selectedExtras].sort();
    const cartKey = `${product.id}::${activeSizeObj?.name ?? 'std'}::${sortedExtras.join('|')}::${notes.trim()}`;
    onSaveToCart(
      {
        cartKey,
        productId: product.id,
        productName: product.name,
        imageUrl: product.image_url,
        sizeName: activeSizeObj ? activeSizeObj.name : null,
        selectedExtras: sortedExtras,
        quantity,
        notes: notes.trim(),
        estimatedUnitPrice: unitPrice,
      },
      initialCartItem?.cartKey,
      openCheckoutAfter,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header image + close */}
        <div className="relative h-48 sm:h-56 bg-neutral-100 shrink-0">
          {product.image_url && (
            <img
              src={resolveAssetUrl(product.image_url)}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/65 hover:bg-black text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable options */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div>
            <h3
              id="product-modal-title"
              className="font-display font-extrabold text-2xl sm:text-3xl text-[#141416]"
            >
              {product.name}
            </h3>
            {product.description && (
              <p className="mt-1 text-sm text-neutral-600 leading-relaxed">
                {product.description}
              </p>
            )}
            {product.is_sample && (
              <p className="mt-1.5 text-xs font-medium text-amber-700">
                Sample menu entry — owner can adjust exact pricing and photo in the Admin Dashboard.
              </p>
            )}
          </div>

          {product.sizes.length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-[#141416] mb-2">
                Select Size
              </h4>
              <div className="grid grid-cols-2 gap-2.5">
                {product.sizes.map((size) => {
                  const selected = activeSizeObj?.name === size.name;
                  return (
                    <button
                      key={size.name}
                      type="button"
                      onClick={() => setSelectedSize(size.name)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between ${
                        selected
                          ? 'border-[#C8102E] bg-[#C8102E]/6 text-[#141416]'
                          : 'border-black/10 hover:border-black/25 text-neutral-700'
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {size.name}
                        {size.short ? ` (${size.short})` : ''}
                      </span>
                      <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#C8102E]">
                        {formatPKR(size.price, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.extras.length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-[#141416] mb-2">
                Optional Extras & Add-ons
              </h4>
              <div className="space-y-2">
                {product.extras.map((extra) => {
                  const checked = selectedExtras.includes(extra.name);
                  return (
                    <label
                      key={extra.name}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#C8102E] bg-[#C8102E]/5'
                          : 'border-black/10 hover:border-black/25'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleExtra(extra.name)}
                          className="w-4 h-4 accent-[#C8102E]"
                        />
                        <span className="text-sm font-medium text-[#141416]">
                          {extra.name}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-xs sm:text-sm font-semibold text-neutral-700">
                        + {formatPKR(extra.price, currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="product-special-instructions"
              className="block text-sm font-bold text-[#141416] mb-1.5"
            >
              Special Instructions (Optional)
            </label>
            <input
              id="product-special-instructions"
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Less spicy, no onions, extra crispy"
              className="w-full h-11 px-3.5 rounded-xl border border-black/15 text-sm focus:outline-none focus:border-[#C8102E]"
            />
          </div>
        </div>

        {/* Sticky footer with quantity, Add & Instant Order Now */}
        <div className="p-4 border-t border-black/10 bg-neutral-50 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center border border-black/15 rounded-xl bg-white">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="w-10 h-11 flex items-center justify-center text-neutral-700 hover:text-[#141416] cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-7 text-center font-mono tabular-nums font-bold text-sm">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              aria-label="Increase quantity"
              className="w-10 h-11 flex items-center justify-center text-neutral-700 hover:text-[#141416] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!product.available}
            onClick={() => handleConfirm(false)}
            className="h-11 sm:h-12 px-3 sm:px-3.5 rounded-xl border border-black/15 bg-white hover:bg-neutral-100 disabled:opacity-50 text-[#141416] font-semibold text-xs sm:text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            {initialCartItem?.cartKey ? (
              'Save'
            ) : (
              <>
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add to Cart</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!product.available}
            onClick={() => handleConfirm(true)}
            className="flex-1 h-11 sm:h-12 px-3 sm:px-4 rounded-xl bg-[#C8102E] hover:bg-[#A60D25] disabled:bg-neutral-300 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>
              Order Now ·{' '}
              <span className="font-mono tabular-nums">
                {formatPKR(lineTotal, currency)}
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
