export function formatPKR(amount: number, currency = 'PKR'): string {
  const rounded = Math.round(Number(amount) || 0);
  return `${currency} ${rounded.toLocaleString('en-US')}`;
}

export const LABELS = {
  en: {
    home: 'Home',
    menu: 'Menu',
    offers: 'Offers',
    contact: 'Location',
    admin: 'Admin',
    trackOrder: 'Track Order',
    searchPlaceholder: 'Search pizza, burger, deal...',
    orderNow: 'Order Now',
    featuredTitle: 'Popular Picks',
    fullMenuTitle: 'Our Menu',
    specialOffersTitle: 'Special Deals & Offers',
    whyChooseTitle: 'Why Bella Ciao Pizza Point',
    locationTitle: 'Visit & Contact Us',
    getDirections: 'Google Maps Directions',
    chatWhatsApp: 'Message on WhatsApp',
    addToCart: 'Add to Cart',
    unavailable: 'Unavailable',
    cartTitle: 'Your Order',
  },
  ur: {
    home: 'ہوم',
    menu: 'مینو',
    offers: 'آفرز',
    contact: 'لوکیشن',
    admin: 'ایڈمن',
    trackOrder: 'آرڈر ٹریک',
    searchPlaceholder: 'پیزا، برگر یا ڈیل تلاش کریں...',
    orderNow: 'آرڈر کریں',
    featuredTitle: 'مشہور آئٹمز',
    fullMenuTitle: 'مکمل مینو',
    specialOffersTitle: 'خصوصی ڈیلز',
    whyChooseTitle: 'بیلا چاؤ پیزا پوائنٹ کیوں؟',
    locationTitle: 'لوکیشن اور رابطہ',
    getDirections: 'گوگل میپس لوکیشن',
    chatWhatsApp: 'واٹس ایپ پر رابطہ کریں',
    addToCart: 'کارٹ میں شامل کریں',
    unavailable: 'دستیاب نہیں',
    cartTitle: 'آپ کا آرڈر',
  },
} as const;

export function getStartingPrice(
  basePrice: number,
  promoPrice: number | null,
  sizes: Array<{ price: number }>,
): number {
  if (sizes && sizes.length > 0) {
    return Math.min(...sizes.map((s) => s.price));
  }
  return promoPrice !== null && promoPrice > 0 ? promoPrice : basePrice;
}

export function resolveAssetUrl(url: string | null | undefined, fallback = ''): string {
  const raw = (url || fallback || '').trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  if (raw.startsWith('./')) return raw;
  if (raw.startsWith('/uploads/') || raw.startsWith('/src/assets/')) {
    return `.${raw}`;
  }
  return raw;
}

