import React, { useMemo, useState } from 'react';
import { Check, Flame, Plus, Search, SlidersHorizontal, Sparkles, Utensils, X } from 'lucide-react';
import type { CartItem, Category, Product } from '../types';
import { formatPKR, getStartingPrice, LABELS, resolveAssetUrl } from '../utils/format';

interface MenuSectionProps {
  categories: Category[];
  products: Product[];
  currency: string;
  lang: 'en' | 'ur';
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectProduct: (product: Product, preferredSizeName?: string) => void;
  onQuickAdd: (item: CartItem) => void;
}

const DishImage: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-neutral-100 flex flex-col items-center justify-center text-neutral-400 p-3 text-center">
        <Utensils className="w-7 h-7 mb-1 text-neutral-300" />
        <span className="text-[11px] font-medium text-neutral-400 line-clamp-1">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
};

export const MenuSection: React.FC<MenuSectionProps> = ({
  categories,
  products,
  currency,
  lang,
  searchQuery,
  onSearchChange,
  onSelectProduct,
  onQuickAdd,
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<number | 'all'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [dealsOnly, setDealsOnly] = useState(false);
  const [selectedSizeByProd, setSelectedSizeByProd] = useState<Record<number, string>>({});
  const [justAddedId, setJustAddedId] = useState<number | null>(null);
  const t = LABELS[lang];

  const categoryNameById = useMemo(() => {
    const map: Record<number, string> = {};
    for (const c of categories) map[c.id] = c.name;
    return map;
  }, [categories]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.featured && p.available).slice(0, 4),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCategoryId !== 'all' && p.category_id !== activeCategoryId) {
        return false;
      }
      if (dealsOnly) {
        const isPromo = p.promo_price !== null && p.promo_price > 0 && p.promo_price < p.base_price;
        const catName = (categoryNameById[p.category_id] || '').toLowerCase();
        if (!isPromo && !catName.includes('deal')) {
          return false;
        }
      }
      if (q) {
        const catName = (categoryNameById[p.category_id] || '').toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          catName.includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort(
        (a, b) =>
          getStartingPrice(a.base_price, a.promo_price, a.sizes) -
          getStartingPrice(b.base_price, b.promo_price, b.sizes),
      );
    }
    if (sortBy === 'price-desc') {
      return [...list].sort(
        (a, b) =>
          getStartingPrice(b.base_price, b.promo_price, b.sizes) -
          getStartingPrice(a.base_price, a.promo_price, a.sizes),
      );
    }
    return list;
  }, [products, activeCategoryId, searchQuery, dealsOnly, sortBy, categoryNameById]);

  const handleQuickAddCard = (product: Product, chosenSizeName?: string) => {
    if (!product.available) return;
    const sizeObj =
      product.sizes.length > 0
        ? product.sizes.find((s) => s.name === chosenSizeName) || product.sizes[0]
        : null;
    const unitPrice = sizeObj
      ? sizeObj.price
      : product.promo_price !== null && product.promo_price > 0
      ? product.promo_price
      : product.base_price;
    const cartKey = `${product.id}::${sizeObj?.name ?? 'std'}::::`;

    onQuickAdd({
      cartKey,
      productId: product.id,
      productName: product.name,
      imageUrl: product.image_url,
      sizeName: sizeObj ? sizeObj.name : null,
      selectedExtras: [],
      quantity: 1,
      notes: '',
      estimatedUnitPrice: unitPrice,
    });

    setJustAddedId(product.id);
    window.setTimeout(() => {
      setJustAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
  };

  const renderCard = (product: Product) => {
    const hasSizes = product.sizes.length > 0;
    const activeSizeName = selectedSizeByProd[product.id] || product.sizes[0]?.name;
    const activeSizeObj = hasSizes
      ? product.sizes.find((s) => s.name === activeSizeName) || product.sizes[0]
      : null;

    const displayedPrice = activeSizeObj
      ? activeSizeObj.price
      : product.promo_price !== null && product.promo_price > 0
      ? product.promo_price
      : product.base_price;

    const hasPromo =
      !hasSizes &&
      product.promo_price !== null &&
      product.promo_price > 0 &&
      product.promo_price < product.base_price;
    const catName = categoryNameById[product.category_id] || '';
    const isAdded = justAddedId === product.id;

    return (
      <article
        key={product.id}
        className={`group bg-white border border-black/8 rounded-xl overflow-hidden flex flex-col justify-between transition-all hover:shadow-md ${
          !product.available ? 'opacity-65' : ''
        }`}
      >
        <div className="flex-1 flex flex-col">
          <button
            type="button"
            onClick={() => onSelectProduct(product, activeSizeObj?.name)}
            className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C8102E] cursor-pointer"
          >
            <div className="relative aspect-[4/3] w-full bg-neutral-100 overflow-hidden">
              <DishImage src={resolveAssetUrl(product.image_url)} alt={product.name} />
              {!product.available && (
                <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                  <span className="text-xs font-bold tracking-wide text-white bg-black/80 px-2.5 py-1 rounded">
                    {t.unavailable}
                  </span>
                </div>
              )}
            </div>
          </button>

          <div className="p-3 sm:p-4 flex-1 flex flex-col">
            <div className="text-[11px] font-medium text-neutral-500 flex flex-wrap items-center gap-1.5 mb-1">
              <span>{catName}</span>
              {product.is_sample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-semibold">Sample</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSelectProduct(product, activeSizeObj?.name)}
              className="text-left cursor-pointer"
            >
              <h3 className="font-sans font-bold text-sm sm:text-base text-[#141416] group-hover:text-[#C8102E] transition-colors leading-snug line-clamp-2">
                {product.name}
              </h3>
            </button>

            {product.description && (
              <p className="mt-1 text-xs text-neutral-500 line-clamp-2 hidden sm:block">
                {product.description}
              </p>
            )}

            {/* Interactive Inline Size Selector */}
            {hasSizes && (
              <div
                className="mt-2.5 flex flex-wrap gap-1"
                role="group"
                aria-label={`Select size for ${product.name}`}
              >
                {product.sizes.map((s) => {
                  const selected = activeSizeObj?.name === s.name;
                  return (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() =>
                        setSelectedSizeByProd((prev) => ({ ...prev, [product.id]: s.name }))
                      }
                      aria-pressed={selected}
                      className={`h-7 px-2 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#C8102E] text-white'
                          : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                      }`}
                    >
                      {s.short || s.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-3 pb-3 sm:px-4 sm:pb-4 pt-2 flex items-center justify-between gap-2 border-t border-black/5">
          <div className="min-w-0">
            <div className="font-mono tabular-nums font-bold text-xs sm:text-base text-[#C8102E] whitespace-nowrap">
              {formatPKR(displayedPrice, currency)}
            </div>
            {hasPromo && (
              <div className="font-mono tabular-nums text-[11px] text-neutral-400 line-through whitespace-nowrap">
                {formatPKR(product.base_price, currency)}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!product.available}
              onClick={() => handleQuickAddCard(product, activeSizeObj?.name)}
              aria-label={`Quick add ${product.name}${activeSizeObj ? ` (${activeSizeObj.name})` : ''} to cart`}
              className={`inline-flex items-center justify-center h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-lg font-semibold text-xs transition-colors shrink-0 cursor-pointer ${
                isAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#141416] hover:bg-[#C8102E] disabled:bg-neutral-300 text-white'
              }`}
            >
              {isAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 sm:mr-1" />
                  <span className="hidden sm:inline">Added</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5 sm:mr-1" />
                  <span className="hidden sm:inline">Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="bg-[#FAFAFA]">
      {/* Featured Food */}
      {featuredProducts.length > 0 && !searchQuery.trim() && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold text-[#C8102E] tracking-wide flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" />
                <span>Customer Favorites</span>
              </p>
              <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#141416]">
                {t.featuredTitle}
              </h2>
            </div>
            <a
              href="#menu"
              className="text-xs sm:text-sm font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              View Full Menu
            </a>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5">
            {featuredProducts.map(renderCard)}
          </div>
        </section>
      )}

      {/* Full Menu with Search, Interactive Filters & Mobile 2-Column Grid */}
      <section id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 border-t border-black/8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-neutral-500">
              Tap S / M / L / F on any item to preview prices or click an item to customize extras · {currency}
            </p>
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#141416]">
              {t.fullMenuTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 min-w-[200px] sm:w-64">
              <label htmlFor="menu-search" className="sr-only">
                Search menu items
              </label>
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="menu-search"
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search pizza, crust, burger..."
                className="w-full h-11 pl-10 pr-8 rounded-lg bg-white border border-black/12 text-sm text-[#141416] placeholder:text-neutral-400 focus:outline-none focus:border-[#C8102E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear menu search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="menu-sort" className="sr-only">
                Sort menu
              </label>
              <div className="relative flex items-center">
                <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500 absolute left-3 pointer-events-none" />
                <select
                  id="menu-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'default' | 'price-asc' | 'price-desc')}
                  className="h-11 pl-8 pr-3 rounded-lg bg-white border border-black/12 text-xs sm:text-sm font-medium text-[#141416] focus:outline-none focus:border-[#C8102E] cursor-pointer"
                >
                  <option value="default">Sort: Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => setDealsOnly((v) => !v)}
                aria-pressed={dealsOnly}
                className={`inline-flex items-center gap-1.5 h-11 px-3 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  dealsOnly
                    ? 'bg-[#FACC15] border-[#FACC15] text-[#141416]'
                    : 'bg-white border-black/12 text-neutral-700 hover:border-black/30'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Deals</span>
              </button>
            </div>
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Menu categories"
          className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategoryId === 'all'}
            onClick={() => setActiveCategoryId('all')}
            className={`h-11 px-4 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeCategoryId === 'all'
                ? 'bg-[#C8102E] text-white'
                : 'bg-white border border-black/10 text-neutral-700 hover:border-black/25'
            }`}
          >
            All Items
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategoryId === cat.id}
              onClick={() => setActiveCategoryId(cat.id)}
              className={`h-11 px-4 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeCategoryId === cat.id
                  ? 'bg-[#C8102E] text-white'
                  : 'bg-white border border-black/10 text-neutral-700 hover:border-black/25'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs text-neutral-500 mb-4">
          <span>
            Showing <strong className="text-[#141416]">{filteredProducts.length}</strong>{' '}
            {filteredProducts.length === 1 ? 'item' : 'items'}
            {searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ''}
          </span>
          {(activeCategoryId !== 'all' || searchQuery.trim() || dealsOnly || sortBy !== 'default') && (
            <button
              type="button"
              onClick={() => {
                setActiveCategoryId('all');
                onSearchChange('');
                setDealsOnly(false);
                setSortBy('default');
              }}
              className="font-semibold text-[#C8102E] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Product Grid: Strictly 2 columns on mobile (grid-cols-2), 3 on tablet, 4 on desktop */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-black/8 rounded-xl p-8 text-center">
            <p className="text-base font-semibold text-neutral-800">No menu items match your filter.</p>
            <button
              type="button"
              onClick={() => {
                setActiveCategoryId('all');
                onSearchChange('');
                setDealsOnly(false);
                setSortBy('default');
              }}
              className="mt-3 px-4 h-10 rounded-lg bg-[#141416] text-white text-sm font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div
            data-testid="menu-product-grid"
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5"
          >
            {filteredProducts.map(renderCard)}
          </div>
        )}
      </section>
    </div>
  );
};
