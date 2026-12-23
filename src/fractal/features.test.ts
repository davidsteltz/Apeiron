import test from 'node:test';
import assert from 'node:assert/strict';
import {computeLivingDrift} from './drift';
import {applyPalettePreset, getDefaultEnvironmentForRealm} from './environment';
import {estimateFractalDistance, raycastFractalSurface} from './math';
import {decodeShareHash, encodeShareHash} from './permalink';
import {computeAutoDof, fStopToWorldAperture} from './progressive';
import {getRealmById} from './realms';
import {CURATED_VISTAS, getVistasForRealm} from './vistas';

test('raycastFractalSurface hits fractal geometry at screen center and misses distant empty corner', () => {
  const realm = getRealmById('mandelbulb');
  const centerHit = raycastFractalSurface(
    {pos: realm.spawnPos, yaw: realm.spawnYaw, pitch: realm.spawnPitch},
    0.5,
    0.5,
    1440,
    900,
    'mandelbulb',
    realm.defaults,
  );
  assert.equal(centerHit.hit, true);
  assert.ok(centerHit.distance > 0.8 && centerHit.distance < 3.0);

  const skyHit = raycastFractalSurface(
    {pos: realm.spawnPos, yaw: realm.spawnYaw, pitch: realm.spawnPitch},
    0.04,
    0.04,
    1440,
    900,
    'mandelbulb',
    realm.defaults,
  );
  assert.equal(skyHit.hit, false);
});

test('cinema lens fStopToWorldAperture and computeAutoDof produce calibrated shallow DoF when locked', () => {
  const wideOpen = fStopToWorldAperture(1.4, 2.0);
  const medium = fStopToWorldAperture(4.0, 2.0);
  const stoppedDown = fStopToWorldAperture(16, 2.0);
  assert.ok(wideOpen > medium);
  assert.ok(medium > 0.003);
  assert.ok(wideOpen <= 0.022);
  assert.equal(stoppedDown, 0);

  const locked = computeAutoDof(3.5, false, 2, {
    locked: true,
    focusDist: 1.65,
    fStop: 2.0,
  });
  assert.equal(locked.focusDist, 1.65);
  assert.ok(locked.aperture > 0.006 && locked.aperture <= 0.022);

  const movingLocked = computeAutoDof(3.5, true, 2, {
    locked: true,
    focusDist: 1.65,
    fStop: 2.0,
  });
  assert.equal(movingLocked.aperture, 0);
});

test('all curated vistas across every realm are clear of solid fractal geometry', () => {
  assert.equal(CURATED_VISTAS.length, 20);
  for (const vista of CURATED_VISTAS) {
    const realm = getRealmById(vista.realmId);
    const clearance = estimateFractalDistance(vista.pos, vista.realmId, realm.defaults);
    assert.ok(
      clearance >= 0.11,
      `Vista "${vista.name}" (${vista.realmId}) is too close to solid geometry: clearance=${clearance.toFixed(4)}`,
    );
  }
  assert.equal(getVistasForRealm('apollonian').length, 5);
});

test('encodeShareHash and decodeShareHash round-trip scene pose, palette, custom colors, and cinema focus', () => {
  const env = applyPalettePreset(getDefaultEnvironmentForRealm('apollonian'), 'glacial-jade');
  const hash = encodeShareHash({
    realmId: 'apollonian',
    pos: {x: 0.56, y: 0.62, z: 1.58},
    yaw: -0.42,
    pitch: -0.08,
    params: {power: 1.4, scale: 1.12, fog: 0.28, speed: 1.0},
    environment: {...env, sunAzimuth: -48, sunElevation: 26, textureStrength: 0.9},
    cinemaFocus: {locked: true, focusDist: 1.24, fStop: 1.8},
  });

  const decoded = decodeShareHash(hash);
  assert.ok(decoded);
  assert.equal(decoded.realmId, 'apollonian');
  assert.ok(Math.abs(decoded.pos.x - 0.56) < 0.002);
  assert.ok(Math.abs(decoded.yaw + 0.42) < 0.002);
  assert.equal(decoded.params.power, 1.4);
  assert.equal(decoded.environment.paletteId, 'glacial-jade');
  assert.equal(decoded.environment.sunAzimuth, -48);
  assert.equal(decoded.cinemaFocus?.locked, true);
  assert.equal(decoded.cinemaFocus?.focusDist, 1.24);
  assert.equal(decoded.cinemaFocus?.fStop, 1.8);

  // Malformed hashes return null safely
  assert.equal(decodeShareHash(''), null);
  assert.equal(decodeShareHash('#v=nonexistent&p=1,2,3'), null);
});

test('computeLivingDrift wraps sun azimuth cleanly and keeps elevation and power within safe bounds', () => {
  for (let t = 0; t <= 120; t += 7.5) {
    const d = computeLivingDrift(t, 165, 34, 8.0, 3.0, 12.0);
    assert.ok(d.sunAzimuth >= -180 && d.sunAzimuth <= 180);
    assert.ok(d.sunElevation >= 12 && d.sunElevation <= 78);
    assert.ok(d.power >= 3.0 && d.power <= 12.0);
  }
});
