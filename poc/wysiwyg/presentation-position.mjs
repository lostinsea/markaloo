export const normalizePositionSource = source => source.replace(/\r\n?/g, '\n');

export function normalizedOffset(source, at) {
  return normalizePositionSource(source.slice(0, at)).length;
}

export function exactOffset(source, at) {
  let extra = 0;
  for (const { index } of source.matchAll(/\r\n/g)) {
    if (index - extra >= at) break;
    extra++;
  }
  return at + extra;
}

// Transfer only the unchanged edges of a replacement. An offset inside the
// changed interval has no proven equivalent (including across Use disk).
export function positionTransfer(before, after) {
  if (before === after) return at => at;
  let left = 0, right = 0;
  const limit = Math.min(before.length, after.length);
  while (left < limit && before[left] === after[left]) left++;
  while (left + right < limit && before[before.length - right - 1] === after[after.length - right - 1]) right++;
  const end = before.length - right, delta = after.length - before.length;
  return (at, fallback = false) => {
    if (!left && !right) return fallback ? Math.min(at, after.length) : null;
    if (at < left) return at;
    if (at > end || (at === end && right > 0)) return at + delta;
    if (at === left) return at;
    if (!fallback) return null;
    return at - left <= end - at ? left : end + delta;
  };
}

export function transferSelection(before, after, selection) {
  if (!selection) return null;
  const transfer = positionTransfer(before, after);
  const anchor = transfer(selection.anchor), head = transfer(selection.head);
  if (anchor == null || head == null) return null;
  const selected = (source, a, b) => source.slice(Math.min(a, b), Math.max(a, b));
  return selected(before, selection.anchor, selection.head) === selected(after, anchor, head) ? { anchor, head } : null;
}

// For content without an exact text witness, callers preserve the block
// instead. Never search the document for a repeated heading or cell value.
export function literalTextSpan(source, { from, to, type }, text, item, itemCount) {
  const raw = source.slice(from, to);
  let body = raw;
  if (item != null) {
    const lines = Array.from(raw.matchAll(/[^\r\n]+(?:\r\n?|\n|$)/g));
    if (lines.length !== itemCount || lines.some(line => !/^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/.test(line[0]))) return null;
    const line = lines[item];
    if (!line) return null;
    const marker = /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+/.exec(line[0]);
    if (!marker) return null;
    from += line.index + marker[0].length;
    body = line[0].slice(marker[0].length).replace(/[\r\n]+$/, '');
  } else if (type === 'heading') {
    const marker = /^ {0,3}#{1,6}[ \t]+/.exec(raw);
    if (marker) {
      from += marker[0].length;
      body = raw.slice(marker[0].length).replace(/[ \t]+#+[ \t]*$/, '').trimEnd();
    } else {
      body = raw.replace(/(?:\r\n?|\n) {0,3}(?:=+|-+)[ \t]*$/, '');
    }
  }
  if (normalizePositionSource(body) !== text) return null;
  return { from, to: from + body.length };
}

export function visibleListRowOffset(rows, index, { top, bottom }, listTextHosts, block, spanFor) {
  for (let i = index; i < rows.length; i++) {
    const row = rows[i];
    if (row.getBoundingClientRect().top >= bottom) break;
    for (const element of row.querySelectorAll('[contenteditable=true]')) {
      const host = listTextHosts.get(element);
      if (!host || host.root !== block.body || host.block.from !== block.from || host.block.to !== block.to ||
          host.text !== element.textContent) continue;
      // The row may intersect the viewport even when its own text is clipped.
      const rect = element.getBoundingClientRect();
      if (rect.height > 0 && rect.bottom > top && rect.top < bottom) {
        const span = spanFor(host);
        if (span) return span.from;
      }
    }
  }
  return null;
}
