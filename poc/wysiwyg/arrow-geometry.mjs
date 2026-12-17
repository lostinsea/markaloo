// Line boxes from different inline runs can have different heights on the same row.
export function sameArrowRow(a, b) {
  return !!a?.height && !!b?.height &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2;
}

export function arrowRow(rects, reference, step) {
  const center = rect => (rect.top + rect.bottom) / 2;
  let match = step === 0 ? reference : null;
  if (step) {
    for (const rect of rects) {
      if (!rect.height || sameArrowRow(rect, reference) || step * (center(rect) - center(reference)) <= 0) continue;
      if (!match || step * (center(rect) - center(match)) < 0) match = rect;
    }
  }
  if (!match?.height) return null;
  let { left, right } = match;
  for (const rect of rects) {
    if (!sameArrowRow(rect, match)) continue;
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
  }
  return { top: match.top, bottom: match.bottom, height: match.height, left, right };
}

export function wrapGlyphEdge(glyph, opposite, end, rtl) {
  // The unambiguous insertion point indicates the direction of the glyph run,
  // which may be opposite to the paragraph's computed CSS direction.
  const oppositeAtLeft = sameArrowRow(glyph, opposite) &&
    Math.abs(glyph.left - opposite.left) < 0.5;
  const oppositeAtRight = sameArrowRow(glyph, opposite) &&
    Math.abs(glyph.right - opposite.left) < 0.5;
  if (oppositeAtLeft !== oppositeAtRight) return oppositeAtLeft ? glyph.right : glyph.left;
  return end !== rtl ? glyph.right : glyph.left;
}
