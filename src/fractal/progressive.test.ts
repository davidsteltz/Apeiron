import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAutoDof,
  getApertureOffset,
  getSubpixelJitter,
  halton,
  stepProgressiveSample,
} from './progressive';

test('halton produces well-distributed deterministic values in [0, 1)', () => {
  assert.equal(halton(1, 2), 0.5);
  assert.equal(halton(2, 2), 0.25);
  assert.equal(halton(3, 2), 0.75);
  for (let i = 1; i <= 16; i++) {
    const v2 = halton(i, 2);
    const v3 = halton(i, 3);
    assert.ok(v2 >= 0 && v2 < 1);
    assert.ok(v3 >= 0 && v3 < 1);
  }
});

test('getSubpixelJitter and getApertureOffset stay centered at sample 0 and bounded afterwards', () => {
  assert.deepEqual(getSubpixelJitter(0), [0, 0]);
  assert.deepEqual(getApertureOffset(0), [0, 0]);

  for (let i = 1; i <= 12; i++) {
    const [jx, jy] = getSubpixelJitter(i);
    assert.ok(jx >= -0.5 && jx <= 0.5);
    assert.ok(jy >= -0.5 && jy <= 0.5);

    const [ax, ay] = getApertureOffset(i);
    assert.ok(Math.hypot(ax, ay) <= 1.0001);
  }
});

test('computeAutoDof stays sharp while moving or far away and enables subtle macro bokeh up close', () => {
  assert.equal(computeAutoDof(0.3, true, 2).aperture, 0);
  assert.equal(computeAutoDof(0.3, false, 0).aperture, 0);
  assert.equal(computeAutoDof(2.4, false, 3).aperture, 0);

  const macro = computeAutoDof(0.4, false, 2);
  assert.ok(macro.aperture > 0.002 && macro.aperture <= 0.0045);
  assert.ok(macro.focusDist >= 0.18);
});

test('stepProgressiveSample resets on scene change, accumulates when still, and halts at maxSamples', () => {
  const fresh = stepProgressiveSample(8, 8, true, false);
  assert.equal(fresh.sampleIndex, 0);
  assert.equal(fresh.blendWeight, 1);
  assert.equal(fresh.shouldRender, true);

  const s1 = stepProgressiveSample(1, 8, false, false);
  assert.equal(s1.sampleIndex, 1);
  assert.equal(s1.blendWeight, 0.5);
  assert.equal(s1.shouldRender, true);
  assert.equal(s1.converged, false);

  const last = stepProgressiveSample(7, 8, false, false);
  assert.equal(last.sampleIndex, 7);
  assert.equal(last.blendWeight, 0.125);
  assert.equal(last.shouldRender, true);
  assert.equal(last.converged, true);

  const idle = stepProgressiveSample(8, 8, false, false);
  assert.equal(idle.shouldRender, false);
  assert.equal(idle.converged, true);
});
