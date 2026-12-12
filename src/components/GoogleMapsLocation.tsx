import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { Clock, ExternalLink, MapPin, Navigation, Phone, Star } from 'lucide-react';
import type { StorefrontSettings } from '../types';

export interface GooglePlaceSnapshot {
  placeId: string | null;
  displayName: string;
  formattedAddress: string;
  shortFormattedAddress: string;
  location: { lat: number; lng: number };
  googleMapsUri: string;
  directionsUri: string;
  nationalPhoneNumber: string | null;
  internationalPhoneNumber: string | null;
  rating: number | null;
  userRatingCount: number | null;
  openNow: boolean | null;
  weekdayDescriptions: string[];
  businessStatus: string | null;
  source: 'places-api-new' | 'url-extracted';
  featureId: string | null;
  kgMid: string | null;
}

const DEFAULT_POSITION = { lat: 32.0386044, lng: 74.1439805 };

interface InnerMapProps {
  place: GooglePlaceSnapshot;
  directionsHref: string;
}

const BellaCiaoInteractiveMap: React.FC<InnerMapProps> = ({ place, directionsHref }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);
  const position = place.location || DEFAULT_POSITION;

  return (
    <div className="h-[340px] sm:h-[420px] w-full rounded-2xl overflow-hidden border border-black/10 shadow-sm bg-neutral-100">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={position}
        center={position}
        defaultZoom={17}
        gestureHandling="cooperative"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl
      >
        <AdvancedMarker
          ref={markerRef}
          position={position}
          title={place.displayName}
          onClick={() => setInfoOpen((prev) => !prev)}
        >
          <Pin
            background="#C8102E"
            borderColor="#141416"
            glyphColor="#FACC15"
            scale={1.15}
          />
        </AdvancedMarker>

        {infoOpen && marker && (
          <InfoWindow
            anchor={marker}
            maxWidth={290}
            onCloseClick={() => setInfoOpen(false)}
          >
            <div className="p-1 space-y-1.5 text-[#141416]">
              <p className="font-bold text-sm leading-snug">{place.displayName}</p>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {place.formattedAddress}
              </p>
              {place.rating !== null && (
                <p className="text-xs font-semibold text-amber-700 flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>
                    {place.rating.toFixed(1)}
                    {place.userRatingCount ? ` (${place.userRatingCount} Google reviews)` : ''}
                  </span>
                </p>
              )}
              <a
                href={directionsHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8102E] hover:underline pt-0.5"
              >
                <Navigation className="w-3 h-3" />
                <span>Open Directions in Google Maps</span>
              </a>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

interface GoogleMapsLocationProps {
  settings: StorefrontSettings;
  staticMode?: boolean;
  onPlaceLoaded?: (place: GooglePlaceSnapshot) => void;
}

export const GoogleMapsLocation: React.FC<GoogleMapsLocationProps> = ({
  settings,
  staticMode = false,
  onPlaceLoaded,
}) => {
  const [place, setPlace] = useState<GooglePlaceSnapshot>({
    placeId: null,
    displayName: 'The Bella Ciao Pizza Point',
    formattedAddress:
      settings.address ||
      'Sialkot-Wazirabad Road, near Post Office, Winjowali Cheema Colony, Wazirabad, Punjab, Pakistan',
    shortFormattedAddress: 'Sialkot-Wazirabad Road, Wazirabad',
    location: DEFAULT_POSITION,
    googleMapsUri: settings.maps_url,
    directionsUri: settings.maps_url,
    nationalPhoneNumber: settings.phone || null,
    internationalPhoneNumber: null,
    rating: null,
    userRatingCount: null,
    openNow: null,
    weekdayDescriptions: [],
    businessStatus: null,
    source: 'url-extracted',
    featureId: '0x3918d5001d2728d3:0x2a4fd73245ad2a1b',
    kgMid: '/g/11z_jwmnw0',
  });

  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const hasValidKey = Boolean(apiKey && apiKey !== 'MY_GOOGLE_MAPS_API_KEY');

  useEffect(() => {
    if (staticMode) return;
    let cancelled = false;
    const loadPlace = async () => {
      try {
        const resp = await fetch('./api/location/google-place');
        if (resp.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) return;
        const data = (await resp.json()) as GooglePlaceSnapshot & { status?: string };
        if (data?.status === 'RESOURCE_EXHAUSTED') {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        if (!cancelled && resp.ok && data?.location) {
          setPlace(data);
          onPlaceLoaded?.(data);
        }
      } catch {
        // Retain URL-extracted coordinates cleanly on transient network failures
      }
    };
    loadPlace();
    return () => {
      cancelled = true;
    };
  }, [staticMode]);

  const mapsListingUrl = settings.maps_url || place.googleMapsUri;
  const directionsHref = place.directionsUri || mapsListingUrl;

  return (
    <div className="space-y-4">
      {hasValidKey ? (
        <APIProvider apiKey={apiKey!} language="en" region="PK">
          <BellaCiaoInteractiveMap place={place} directionsHref={directionsHref} />
        </APIProvider>
      ) : (
        <div className="h-[340px] sm:h-[420px] w-full rounded-2xl border border-black/10 bg-neutral-100 flex flex-col items-center justify-center p-6 text-center space-y-3">
          <MapPin className="w-8 h-8 text-[#C8102E]" />
          <p className="font-bold text-base text-[#141416]">{place.displayName}</p>
          <p className="text-sm text-neutral-600 max-w-md">{place.formattedAddress}</p>
          <p className="text-xs font-mono text-neutral-500">
            {place.location.lat.toFixed(7)}, {place.location.lng.toFixed(7)}
          </p>
          <a
            href={mapsListingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#C8102E] text-white text-xs font-semibold"
          >
            <span>Open in Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Extracted Google Maps Address & Listing Details Strip */}
      <div className="bg-white border border-black/10 rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
        <div className="flex items-start gap-2.5">
          <MapPin className="w-4 h-4 text-[#C8102E] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-[#141416]">Google Maps Address</p>
            <p className="text-neutral-600 leading-snug mt-0.5">{place.formattedAddress}</p>
            <p className="font-mono text-[11px] text-neutral-400 mt-1">
              {place.location.lat.toFixed(7)}° N, {place.location.lng.toFixed(7)}° E
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Clock className="w-4 h-4 text-[#C8102E] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-[#141416] flex items-center gap-2">
              <span>Google Listing Hours</span>
              {place.openNow !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    place.openNow
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {place.openNow ? 'Open Now' : 'Closed'}
                </span>
              )}
            </p>
            {place.weekdayDescriptions.length > 0 ? (
              <p className="text-neutral-600 leading-snug mt-0.5">
                {place.weekdayDescriptions[(new Date().getDay() + 6) % 7] || place.weekdayDescriptions[1] || place.weekdayDescriptions[0]}
              </p>
            ) : (
              <p className="text-neutral-600 leading-snug mt-0.5">
                {settings.opening_hours || 'See Google Maps listing'}
              </p>
            )}
            {place.rating !== null && (
              <p className="text-xs font-semibold text-amber-700 mt-1 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                <span>
                  {place.rating.toFixed(1)}
                  {place.userRatingCount ? ` (${place.userRatingCount} reviews)` : ''}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Phone className="w-4 h-4 text-[#C8102E] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-[#141416]">Listing Contact & Link</p>
            <p className="text-neutral-600 mt-0.5">
              {place.nationalPhoneNumber || settings.phone || 'Configured via Admin Settings'}
            </p>
            <a
              href={mapsListingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#C8102E] hover:underline mt-1"
            >
              <span>View Pin on Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
