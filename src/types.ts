export interface ProductSize {
  name: string;
  short?: string;
  price: number;
}

export interface ProductExtra {
  name: string;
  price: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  active?: number | boolean;
}

export interface Product {
  id: number;
  category_id: number;
  name: string;
  description: string;
  image_url: string;
  base_price: number;
  promo_price: number | null;
  sizes: ProductSize[];
  extras: ProductExtra[];
  available: boolean;
  featured: boolean;
  is_sample: boolean;
  prep_notes: string;
  display_order: number;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  button_text: string;
  button_link: string;
  media_url: string;
  media_type: 'image' | 'video';
  desktop_crop: 'center' | 'top' | 'bottom' | 'left' | 'right';
  mobile_crop: 'center' | 'top' | 'bottom' | 'left' | 'right';
  show_overlay: number | boolean;
  enabled?: number | boolean;
  display_order: number;
  start_date?: string | null;
  end_date?: string | null;
}

export interface WhyChooseItem {
  title: string;
  description: string;
}

export interface StorefrontSettings {
  restaurant_name: string;
  tagline: string;
  logo_url: string;
  logo_is_placeholder_crop: boolean;
  address: string;
  maps_url: string;
  phone: string;
  whatsapp_number: string;
  opening_hours: string;
  delivery_fee: number;
  min_order_amount: number;
  currency: string;
  payment_methods: string[];
  social_links: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
  };
  announcement_bar: {
    enabled: boolean;
    message: string;
    hoursText: string;
    deliveryPromo: string;
  };
  why_choose_us: WhyChooseItem[];
  language: 'en' | 'ur';
  urdu_enabled: boolean;
}

export interface StorefrontData {
  settings: StorefrontSettings;
  categories: Category[];
  products: Product[];
  banners: Banner[];
}

export interface CartItem {
  cartKey: string;
  productId: number;
  productName: string;
  imageUrl: string;
  sizeName: string | null;
  selectedExtras: string[];
  quantity: number;
  notes: string;
  estimatedUnitPrice: number;
}

export interface ServerQuote {
  items: Array<{
    productId: number;
    productName: string;
    sizeName: string | null;
    unitPrice: number;
    extras: ProductExtra[];
    extrasTotal: number;
    quantity: number;
    lineTotal: number;
    notes: string;
  }>;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  appliedCode: string | null;
  totalAmount: number;
}

export interface OrderConfirmationResult {
  orderNumber: string;
  orderStatus: string;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  totalAmount: number;
  whatsappUrl: string | null;
  whatsappMessage: string;
  whatsappConfigured: boolean;
}
