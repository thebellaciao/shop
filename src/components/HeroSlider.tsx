import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Search } from 'lucide-react';
import type { Banner, StorefrontSettings } from '../types';
import { resolveAssetUrl } from '../utils/format';

interface HeroSliderProps {
  banners: Banner[];
  settings: StorefrontSettings;
}

const CROP_CLASS: Record<string, string> = {
  center: 'object-center',
  top: 'object-top',
  bottom: 'object-bottom',
  left: 'object-left',
  right: 'object-right',
};

export const HeroSlider: React.FC<HeroSliderProps> = ({ banners, settings }) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const slides: Banner[] =
    banners.length > 0
      ? banners
      : [
          {
            id: 0,
            title: 'Freshly Baked Pizzas in Wazirabad',
            subtitle:
              'Classic Pizzas, Special Kebab & Crown Crusts, Crispy Burgers, and Deals — order directly via WhatsApp.',
            button_text: 'Browse Menu',
            button_link: '#menu',
            media_url: './src/assets/images/hero_bella_ciao_feast_1796930482756.jpg',
            media_type: 'image',
            desktop_crop: 'center',
            mobile_crop: 'center',
            show_overlay: true,
            display_order: 1,
          },
        ];

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  const safeIndex = activeIndex % slides.length;
  const current = slides[safeIndex];

  return (
    <section id="top" className="relative bg-[#141416] text-white overflow-hidden">
      <div className="relative h-[400px] sm:h-[480px] lg:h-[540px] w-full">
        {slides.map((slide, idx) => {
          const isActive = idx === safeIndex;
          const mobileObj = CROP_CLASS[slide.mobile_crop] || 'object-center';
          const desktopObj = CROP_CLASS[slide.desktop_crop] || 'object-center';
          const posClass = `${mobileObj} md:${desktopObj}`;

          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-500 ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              {slide.media_type === 'video' ? (
                <video
                  src={resolveAssetUrl(slide.media_url)}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  className={`w-full h-full object-cover ${posClass}`}
                />
              ) : (
                <img
                  src={resolveAssetUrl(slide.media_url)}
                  alt={slide.title || settings.restaurant_name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover ${posClass}`}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/25" />
            </div>
          );
        })}

        {/* Hero Copy & Primary Actions */}
        {Boolean(current.show_overlay) && (
          <div className="relative z-20 max-w-7xl mx-auto h-full px-4 sm:px-16 flex flex-col justify-center">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#FACC15] mb-2">
                {settings.restaurant_name}
                {settings.tagline ? ` · ${settings.tagline}` : ''}
              </p>
              <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-[1.02] tracking-tight text-white">
                {current.title || settings.restaurant_name}
              </h1>
              {current.subtitle && (
                <p className="mt-3 sm:mt-4 text-sm sm:text-lg text-white/85 max-w-xl leading-relaxed">
                  {current.subtitle}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href={current.button_link || '#menu'}
                  className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-5 sm:px-6 rounded-lg bg-[#C8102E] hover:bg-[#A60D25] text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap"
                >
                  <Flame className="w-4 h-4 text-[#FACC15]" />
                  <span>{current.button_text || 'Explore Menu'}</span>
                </a>
                <a
                  href="#offers"
                  className="inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-4 sm:px-5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  <Search className="w-4 h-4 text-[#FACC15]" />
                  <span>Special Deals</span>
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Slider Controls */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
              }
              aria-label="Previous hero banner"
              className="hidden sm:flex absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white items-center justify-center border border-white/15 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
              aria-label="Next hero banner"
              className="hidden sm:flex absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white items-center justify-center border border-white/15 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View banner ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    idx === safeIndex ? 'w-7 bg-[#FACC15]' : 'w-2.5 bg-white/45 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};
