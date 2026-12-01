import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GOES_TILE_HOST,
  goesProducts,
  goesRefreshBucket,
  normalizeWeatherView,
} from './goes.js';

test('GOES tiles stay on the Iowa Environmental Mesonet host', () => {
  const vis = goesProducts('vis');
  assert.deepEqual(
    vis.tiles.map((tile) => tile.tileUrl),
    [
      `${GOES_TILE_HOST}/cache/tile.py/1.0.0/goes-west-vis-1km/{z}/{x}/{y}.png`,
      `${GOES_TILE_HOST}/cache/tile.py/1.0.0/goes-east-vis-1km/{z}/{x}/{y}.png`,
    ],
  );
  assert.equal(vis.tiles[0].maxZoom, 8);
  assert.deepEqual(
    goesProducts('ir').tiles.map((tile) => tile.layer),
    ['goes-west-ir-4km', 'goes-east-ir-4km'],
  );
  assert.equal(goesProducts('radar'), null);
  assert.equal(goesProducts('../secret'), null);
});

test('weather views accept radar, visible, and infrared', () => {
  assert.equal(normalizeWeatherView('radar'), 'radar');
  assert.equal(normalizeWeatherView('vis'), 'vis');
  assert.equal(normalizeWeatherView('ir'), 'ir');
  assert.equal(normalizeWeatherView('goes-east-vis'), 'vis');
  assert.equal(normalizeWeatherView('goes-west-ir'), 'ir');
  assert.equal(normalizeWeatherView('temperature'), null);
  assert.equal(normalizeWeatherView('goes-east-vis-1km'), null);
});

test('GOES refresh bucket changes on a five-minute boundary', () => {
  const first = Date.parse('2026-09-22T20:00:00Z');
  const same = Date.parse('2026-09-22T20:04:59Z');
  const next = Date.parse('2026-09-22T20:05:00Z');
  assert.equal(goesRefreshBucket(first), goesRefreshBucket(same));
  assert.notEqual(goesRefreshBucket(first), goesRefreshBucket(next));
});
