export interface ParsedGoogleMapsUrl {
  placeName: string | null;
  latitude: number | null;
  longitude: number | null;
  viewportLat: number | null;
  viewportLng: number | null;
  zoom: number | null;
  featureId: string | null;
  cidHex: string | null;
  kgMid: string | null;
  canonicalUrl: string;
}

export const BELLA_CIAO_MAPS_URL =
  'https://www.google.com/maps/place/The+Bella+Ciao+Pizza+Point/@32.0386056,74.1433129,18z/data=!4m16!1m8!3m7!1s0x3918d5001d2728d3:0x2a4fd73245ad2a1b!2sThe+Bella+Ciao+Pizza+Point!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0!3m6!1s0x3918d5001d2728d3!8m2!3d32.0386044!4d74.1439805!10e9!16s%2Fg%2F11z_jwmnw0?entry=ttu&g_ep=EgoyMDI2MTIwOC4wIKXMDSoASAFQAw%3D%3D';

export function parseGoogleMapsPlaceUrl(rawUrl: string): ParsedGoogleMapsUrl {
  const safeUrl = (rawUrl || '').trim();

  // Extract /place/<Place+Name>/
  let placeName: string | null = null;
  const placeMatch = safeUrl.match(/\/place\/([^/@?#]+)/);
  if (placeMatch?.[1]) {
    try {
      placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
    } catch {
      placeName = placeMatch[1].replace(/\+/g, ' ').trim();
    }
  }

  // Extract viewport /@lat,lng,zoomz
  let viewportLat: number | null = null;
  let viewportLng: number | null = null;
  let zoom: number | null = null;
  const atMatch = safeUrl.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z/);
  if (atMatch) {
    viewportLat = Number(atMatch[1]);
    viewportLng = Number(atMatch[2]);
    zoom = Number(atMatch[3]);
  }

  // Extract exact pin coordinates !3dLAT!4dLNG
  let latitude: number | null = null;
  let longitude: number | null = null;
  const pinMatch = safeUrl.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pinMatch) {
    latitude = Number(pinMatch[1]);
    longitude = Number(pinMatch[2]);
  } else if (viewportLat !== null && viewportLng !== null) {
    latitude = viewportLat;
    longitude = viewportLng;
  }

  // Extract Feature ID (!1s0x...:0x...)
  let featureId: string | null = null;
  let cidHex: string | null = null;
  const ftMatch = safeUrl.match(/!1s(0x[0-9a-fA-F]+:(0x[0-9a-fA-F]+))/);
  if (ftMatch) {
    featureId = ftMatch[1];
    cidHex = ftMatch[2];
  }

  // Extract Knowledge Graph Machine ID (!16s%2Fg%2F...)
  let kgMid: string | null = null;
  const kgMatch = safeUrl.match(/!16s([^!?&#]+)/);
  if (kgMatch?.[1]) {
    try {
      kgMid = decodeURIComponent(kgMatch[1]);
    } catch {
      kgMid = kgMatch[1];
    }
  }

  return {
    placeName,
    latitude,
    longitude,
    viewportLat,
    viewportLng,
    zoom,
    featureId,
    cidHex,
    kgMid,
    canonicalUrl: safeUrl || BELLA_CIAO_MAPS_URL,
  };
}
