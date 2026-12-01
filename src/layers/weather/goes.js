/** Live GOES imagery from the Iowa Environmental Mesonet tile cache. NOAA operates the satellites. */

export const GOES_TILE_HOST = 'https://mesonet.agron.iastate.edu';
const GOES_REFRESH_MS = 5 * 60 * 1000;

/** West is drawn first. East covers the overlap. Empty tiles outside each disk are transparent. */
const GOES_VIEWS = Object.freeze({
  vis: Object.freeze({
    label: 'VIS',
    title: 'GOES-East and GOES-West visible, about 1 km. Daytime cloud picture.',
    tiles: Object.freeze([
      Object.freeze({ layer: 'goes-west-vis-1km', maxZoom: 8 }),
      Object.freeze({ layer: 'goes-east-vis-1km', maxZoom: 8 }),
    ]),
  }),
  ir: Object.freeze({
    label: 'IR',
    title: 'GOES-East and GOES-West infrared, about 4 km. Day and night.',
    tiles: Object.freeze([
      Object.freeze({ layer: 'goes-west-ir-4km', maxZoom: 7 }),
      Object.freeze({ layer: 'goes-east-ir-4km', maxZoom: 7 }),
    ]),
  }),
});

const LEGACY_WEATHER_VIEWS = Object.freeze({
  'goes-east-vis': 'vis',
  'goes-west-vis': 'vis',
  'goes-east-ir': 'ir',
  'goes-west-ir': 'ir',
});

export const WEATHER_VIEWS = Object.freeze([
  Object.freeze({
    id: 'radar',
    label: 'RADAR',
    title: 'Live precipitation radar',
  }),
  ...Object.entries(GOES_VIEWS).map(([id, view]) =>
    Object.freeze({
      id,
      label: view.label,
      title: view.title,
    }),
  ),
]);

const WEATHER_VIEW_IDS = new Set(WEATHER_VIEWS.map((view) => view.id));

/** Known weather sub-view, or null. Earlier east/west chip ids fold into the combined view. */
export function normalizeWeatherView(value) {
  if (WEATHER_VIEW_IDS.has(value)) return value;
  return LEGACY_WEATHER_VIEWS[value] || null;
}

/**
 * Both GOES disks for one combined view.
 * Layer names come from the fixed catalog, never from a remote string.
 */
export function goesProducts(view) {
  const product = GOES_VIEWS[view];
  if (!product) return null;
  return {
    id: view,
    label: product.label,
    title: product.title,
    tiles: product.tiles.map((tile) => ({
      layer: tile.layer,
      maxZoom: tile.maxZoom,
      tileUrl: `${GOES_TILE_HOST}/cache/tile.py/1.0.0/${tile.layer}/{z}/{x}/{y}.png`,
    })),
  };
}

/** Five-minute bucket so a refreshed mosaic is not stuck on a cached tile URL. */
export function goesRefreshBucket(now = Date.now()) {
  return Math.floor(now / GOES_REFRESH_MS);
}
