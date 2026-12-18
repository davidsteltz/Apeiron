import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPostcardFilename, computePostcardLayout} from './postcard';

test('computePostcardLayout adds matte border and footer for postcard style and full-bleed for clean style', () => {
  const postcard = computePostcardLayout(1280, 720, 'postcard');
  assert.ok(postcard.padding >= 28);
  assert.ok(postcard.footerHeight >= 116);
  assert.equal(postcard.width, postcard.artWidth + postcard.padding * 2);
  assert.equal(postcard.height, postcard.artHeight + postcard.padding + postcard.footerHeight);

  const clean = computePostcardLayout(1280, 720, 'clean');
  assert.equal(clean.padding, 0);
  assert.equal(clean.footerHeight, 0);
  assert.equal(clean.width, clean.artWidth);
  assert.equal(clean.height, clean.artHeight);
});

test('buildPostcardFilename formats deterministic png filenames with realm and style', () => {
  const date = new Date(2026, 11, 18, 9, 17, 5);
  assert.equal(
    buildPostcardFilename('mandelbulb', 'postcard', date),
    'apeiron-mandelbulb-postcard-20261218-091705.png',
  );
  assert.equal(
    buildPostcardFilename('kleinian', 'clean', date),
    'apeiron-kleinian-frame-20261218-091705.png',
  );
});
