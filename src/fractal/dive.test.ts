import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  computeInfiniteDiveState,
  cycleMotionMode,
  getDiveDurationSeconds,
  resolveDiveExitPose,
} from './dive';
import {estimateFractalDistance} from './math';
import {FRACTAL_REALMS, getRealmById} from './realms';

function mengerDrosteDistance(px: number, py: number, pz: number, phase: number, ratio = 3.0): number {
  const sBase = Math.pow(ratio, -phase);
  let c0 = 0;
  let c5 = 0;
  let dCore = -1e4;
  for (let m = 0; m < 6; m++) {
    const s = sBase * Math.pow(ratio, m);
    const ax = ((((px * s) % 2) + 2) % 2) - 1;
    const ay = ((((py * s) % 2) + 2) % 2) - 1;
    const az = ((((pz * s) % 2) + 2) % 2) - 1;
    const sNext = s * ratio;
    const rx = Math.abs(1 - 3 * Math.abs(ax));
    const ry = Math.abs(1 - 3 * Math.abs(ay));
    const rz = Math.abs(1 - 3 * Math.abs(az));
    const c =
      (Math.min(Math.max(rx, ry), Math.min(Math.max(ry, rz), Math.max(rz, rx))) - 1) / sNext;
    if (m === 0) c0 = c;
    else if (m === 5) c5 = c;
    else dCore = Math.max(dCore, c);
  }
  const d1 = dCore + (Math.max(dCore, c0) - dCore) * (1 - phase);
  return d1 + (Math.max(d1, c5) - d1) * phase;
}

describe('infinite dive choreography & seam continuity', () => {
  it('cycles motion modes predictably', () => {
    assert.equal(cycleMotionMode('off'), 'orbit');
    assert.equal(cycleMotionMode('orbit'), 'dive');
    assert.equal(cycleMotionMode('dive'), 'off');
  });

  it('produces finite, seam-continuous poses across full dive loops for every realm', () => {
    for (const realm of FRACTAL_REALMS) {
      const dur = getDiveDurationSeconds(realm.id);
      const start = computeInfiniteDiveState(realm.id, 0, realm.defaults, 1);
      const beforeSeam = computeInfiniteDiveState(
        realm.id,
        dur / realm.defaults.speed - 1e-4,
        realm.defaults,
        1,
      );
      const afterSeam = computeInfiniteDiveState(
        realm.id,
        dur / realm.defaults.speed + 1e-4,
        realm.defaults,
        1,
      );

      // Periodic pose continuity across wrap seam
      assert.ok(
        Math.hypot(
          beforeSeam.pose.pos.x - afterSeam.pose.pos.x,
          beforeSeam.pose.pos.y - afterSeam.pose.pos.y,
          beforeSeam.pose.pos.z - afterSeam.pose.pos.z,
        ) < 1e-2,
        `${realm.id} camera jumped across seam`,
      );
      assert.ok(
        Math.abs(beforeSeam.pose.roll - afterSeam.pose.roll) < 1e-2,
        `${realm.id} roll jumped across seam`,
      );

      // For Mandelbulb & Kleinian, Layer B (next*) at end of cycle must converge to Layer A at start of cycle
      if (realm.id === 'mandelbulb' || realm.id === 'kleinian') {
        assert.ok(beforeSeam.crossfade > 0.99);
        assert.ok(Math.abs(beforeSeam.nextZoomScale - start.zoomScale) < 1e-2);
        assert.ok(Math.abs(beforeSeam.nextOctaves - start.genOctaves) < 1e-2);
      } else {
        assert.equal(beforeSeam.crossfade, 0);
      }
    }
  });

  it('maintains open-air camera clearance throughout full Menger & Apollonian dive corridors', () => {
    const menger = getRealmById('menger');
    const apollonian = getRealmById('apollonian');

    for (let step = 0; step < 20; step++) {
      const tM = (step / 20) * (getDiveDurationSeconds('menger') / menger.defaults.speed);
      const dm = computeInfiniteDiveState('menger', tM, menger.defaults, 1);
      const clearM = mengerDrosteDistance(
        dm.pose.pos.x,
        dm.pose.pos.y,
        dm.pose.pos.z,
        dm.phase,
        menger.defaults.power,
      );
      assert.ok(clearM > 0.18, `Menger dive camera too close to wall (${clearM}) at step ${step}`);

      const tA = (step / 20) * (getDiveDurationSeconds('apollonian') / apollonian.defaults.speed);
      const da = computeInfiniteDiveState('apollonian', tA, apollonian.defaults, 1);
      const shiftedPos = {
        x: da.pose.pos.x,
        y: da.pose.pos.y,
        z: da.pose.pos.z - 2.0 * da.phase,
      };
      const clearA = estimateFractalDistance(shiftedPos, 'apollonian', apollonian.defaults);
      assert.ok(
        clearA > 0.12,
        `Apollonian dive camera too close to crystal wall (${clearA}) at step ${step}`,
      );
    }
  });

  it('matches Menger Droste distance seamlessly across phase 0 -> 1 wrap boundary', () => {
    for (let i = 0; i < 12; i++) {
      const x = (i - 5) * 0.14;
      const y = (i % 4 - 1.5) * 0.17;
      const z = 0.65 - i * 0.08;
      const d0 = mengerDrosteDistance(x, y, z, 0, 3.0);
      const d1 = mengerDrosteDistance(x, y, z, 0.999999, 3.0);
      assert.ok(Math.abs(d0 - d1) < 1e-4, `Menger Droste seam mismatch: ${d0} vs ${d1}`);
    }
  });

  it('resolves safe unscaled exit poses for every realm', () => {
    for (const realm of FRACTAL_REALMS) {
      const st = computeInfiniteDiveState(realm.id, 6.2, realm.defaults, 1);
      const exitPose = resolveDiveExitPose(realm.id, st);
      assert.ok(Number.isFinite(exitPose.pos.x));
      assert.ok(Number.isFinite(exitPose.pos.y));
      assert.ok(Number.isFinite(exitPose.pos.z));
      assert.equal(exitPose.roll, 0);
    }
  });
});
