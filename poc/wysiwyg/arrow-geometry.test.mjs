import assert from 'node:assert/strict';
import test from 'node:test';
import { arrowRow, wrapGlyphEdge } from './arrow-geometry.mjs';

const box = (left, right, top, bottom = top + 15) => ({ left, right, top, bottom, height: bottom - top });

test('steps to the adjacent visual row even when range fragments are unordered or a row is blank', () => {
  const start = box(10, 90, 20), blank = box(10, 10, 40);
  const last = box(10, 45, 60), sameLast = box(48, 80, 60, 78);
  const rects = [sameLast, start, blank, last];
  assert.deepEqual(arrowRow(rects, start, 1), blank);
  assert.deepEqual(arrowRow(rects, blank, -1), start);
  assert.deepEqual(arrowRow(rects, blank, 1), box(10, 80, 60));
  assert.equal(arrowRow(rects, last, 1), null);
});

test('uses the glyph run’s insertion edge at wraps, not the paragraph direction alone', () => {
  const glyph = box(20, 30, 40);
  assert.equal(wrapGlyphEdge(glyph, box(20, 20, 40), true, false), 30);
  assert.equal(wrapGlyphEdge(glyph, box(30, 30, 40), true, false), 20);
  assert.equal(wrapGlyphEdge(glyph, box(20, 20, 40), false, true), 30);
  assert.equal(wrapGlyphEdge(glyph, box(30, 30, 60), false, true), 30);
});
