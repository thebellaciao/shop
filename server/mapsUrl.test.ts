import test from 'node:test';
import assert from 'node:assert/strict';
import { BELLA_CIAO_MAPS_URL, parseGoogleMapsPlaceUrl } from './mapsUrl';

test('parses exact pin coordinates, place name, and feature ID from The Bella Ciao Pizza Point Google Maps URL', () => {
  const parsed = parseGoogleMapsPlaceUrl(BELLA_CIAO_MAPS_URL);
  assert.equal(parsed.placeName, 'The Bella Ciao Pizza Point');
  assert.equal(parsed.latitude, 32.0386044);
  assert.equal(parsed.longitude, 74.1439805);
  assert.equal(parsed.viewportLat, 32.0386056);
  assert.equal(parsed.viewportLng, 74.1433129);
  assert.equal(parsed.zoom, 18);
  assert.equal(parsed.featureId, '0x3918d5001d2728d3:0x2a4fd73245ad2a1b');
  assert.equal(parsed.cidHex, '0x2a4fd73245ad2a1b');
  assert.equal(parsed.kgMid, '/g/11z_jwmnw0');
});

test('falls back safely when optional URL parts are missing', () => {
  const parsed = parseGoogleMapsPlaceUrl('https://www.google.com/maps/@32.0386,74.1439,16z');
  assert.equal(parsed.placeName, null);
  assert.equal(parsed.latitude, 32.0386);
  assert.equal(parsed.longitude, 74.1439);
  assert.equal(parsed.zoom, 16);
});
