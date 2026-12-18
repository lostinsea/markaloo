(function () {
'use strict';

const REOPEN_LIMIT = 12;
const REOPEN_UNITS = 2 * 1024 * 1024;
const normalise = text => text.replace(/\r\n?/g, '\n');
const isAuthoredHtml = scope => scope.endsWith('/html') || scope.endsWith('/html:id');

function uniqueMatches(before, after, key, match) {
  const index = rows => {
    const values = new Map();
    for (const row of rows) {
      const value = key(row);
      if (value !== null) values.set(value, values.has(value) ? null : row);
    }
    return values;
  };
  const old = index(before);
  for (const [value, row] of index(after)) {
    if (row && old.get(value)) match(old.get(value), row);
  }
}

function rowsFor(source, headings) {
  return headings.map(({ start, end, scope, setext = false }, i) => {
    const html = isAuthoredHtml(scope);
    const lineStart = html ? start : start > 0 ? source.lastIndexOf('\n', start - 1) + 1 : 0;
    const lineEnd = html ? end - 1 : source.indexOf('\n', end);
    const limit = headings[i + 1]?.start ?? source.length;
    const body = [];
    if (lineEnd >= 0) {
      const bound = Math.min(limit, lineEnd + 1024);
      const start = lineEnd + 1, width = bound - start;
      // Include a newline at the cap, but not a partial line past it.
      const segment = source.slice(start, bound + Number(bound < limit));
      let at = 0;
      while (at < width && body.length < 8) {
        const newline = segment.indexOf('\n', at);
        if (newline < 0 && bound < limit) break;
        const stop = newline < 0 ? width : newline;
        const line = segment.slice(at, stop).trim();
        if (line && !/^>+$/.test(line)) body.push(line);
        at = stop + 1;
      }
    }
    return { start, end, scope, setext, lineStart, body,
      key: JSON.stringify([scope, source.slice(lineStart, end)]) };
  });
}

function headingMarker(source, row) {
  if (!row.scope && !row.setext) {
    const marker = rootAtxMarker(source, row.lineStart);
    if (marker !== null) return marker;
  }
  const indent = row.scope.includes('/BLOCKQUOTE') && !row.scope.endsWith('/html') &&
    !row.scope.endsWith('/html:id') ? /^ {0,3}(?=#{1,6}[ \t])/.exec(source.slice(row.start, row.start + 10)) : null;
  return row.start + (indent?.[0].length ?? 0);
}

function rootAtxMarker(source, lineStart) {
  const start = rootContentStart(source, lineStart);
  const indent = /^ {0,3}(?=#{1,6}(?:[ \t]|\n|$))/.exec(source.slice(start, start + 10));
  return indent ? start + indent[0].length : null;
}

function rootContentStart(source, lineStart) {
  return lineStart + Number(lineStart === 0 && source.charCodeAt(0) === 0xfeff);
}

function hashRunEnd(source, start) {
  let end = start;
  while (source[end] === '#') end++;
  return end;
}

function atxPrefix(source, start, end) {
  return /^ {0,3}(#{1,6})[ \t]/.exec(source.slice(start, Math.min(end, start + 11)));
}

function throughEdit(row, { before, after, from, to, end, heading }, previous) {
  const delta = end - to;
  if (heading?.start === row.start && heading.end === row.end) return { ...row, end: row.end + delta };
  const oldMarker = !row.scope && !row.setext ? rootAtxMarker(before, row.lineStart) : null;
  if (oldMarker !== null && oldMarker > row.lineStart && row.lineStart <= from && to <= oldMarker &&
      (from < oldMarker || after.slice(from, end).includes('\n'))) {
    // Both resulting headings can have the same title. Only the one whose
    // original marker survived the splice is eligible for the old identity.
    const marker = oldMarker + delta;
    const lineStart = after.lastIndexOf('\n', marker - 1) + 1;
    const newMarker = rootAtxMarker(after, lineStart);
    if (newMarker === null || newMarker > marker ||
        hashRunEnd(after, newMarker) < hashRunEnd(before, oldMarker) + delta) return null;
    return { ...row, start: rootContentStart(after, lineStart), end: row.end + delta, lineStart, key: null };
  }
  if (!row.setext && row.scope.includes('/BLOCKQUOTE') &&
      /^ {0,3}#{1,6}(?:[ \t]|\n|$)/.test(before.slice(row.start, row.start + 10))) {
    const hasSeparator = /[ \t]/.test(before[row.start - 1] ?? '');
    const separator = row.start - Number(hasSeparator);
    if (before[separator - 1] === '>' && from === separator && to === row.start &&
        /^[ \t]?$/.test(after.slice(from, end))) {
      // The quote consumes its optional space, not the original marker.
      return { ...row, start: row.start + delta, end: row.end + delta, key: null };
    }
  }
  // In a quote the caret can be inside the verified ATX indentation, not
  // just at either edge of it. The heading suffix travels with the paste.
  const prependedLines = from === to && from >= row.start && from <= headingMarker(before, row) &&
    after.slice(from, end).includes('\n');
  // Replacing only quote indentation can also prepend a new section. The
  // untouched original marker follows the splice, not the retained prefix.
  if (from < to && from >= row.start && to <= headingMarker(before, row) &&
      after.slice(from, end).includes('\n')) {
    return { ...row, start: end, end: row.end + delta, lineStart: after.lastIndexOf('\n', end - 1) + 1, key: null };
  }
  if (row.setext && from >= row.start && to <= before.lastIndexOf('\n', row.end - 1)) {
    // The same underline can still own the heading even if its title gains a
    // line. The paint must confirm both ends of the rebased Setext span.
    return { ...row, end: row.end + delta, key: null };
  }
  if (!prependedLines && from >= row.start && to - from < row.end - row.start) {
    const oldPrefix = atxPrefix(before, row.start, row.end);
    const newline = oldPrefix ? before.indexOf('\n', row.end) : -1;
    const lineEnd = newline < 0 ? before.length : newline;
    // The parser's interval excludes trailing blanks, including a space
    // typed before the next word. An inserted newline ends the heading.
    if (oldPrefix && to <= lineEnd && row.start + oldPrefix[0].length < row.end) {
      const markerStart = row.start + oldPrefix[0].length - 1 - oldPrefix[1].length;
      const insertedBreak = after.slice(from, end).indexOf('\n');
      if (from < to && to > markerStart && from < markerStart + oldPrefix[1].length && insertedBreak !== -1) return null;
      let stop = insertedBreak === -1 ? lineEnd + delta : from + insertedBreak;
      while (stop > row.start && /\s/u.test(after[stop - 1])) stop--;
      const prefix = atxPrefix(after, row.start, stop);
      if (prefix && row.start + prefix[0].length < stop) return { ...row, end: stop, key: null };
    }
  }
  if (row.end <= from) return row;
  if (end === from && from < row.lineStart && row.lineStart < to &&
      previous?.scope === row.scope && row.scope.includes('/BLOCKQUOTE') &&
      !row.setext && !previous.setext && !isAuthoredHtml(row.scope) &&
      atxPrefix(before, row.start, row.end) &&
      from === headingMarker(before, previous) && to === headingMarker(before, row) &&
      before.slice(previous.lineStart, previous.end) === before.slice(row.lineStart, row.end)) {
    // The first quote prefix survived, but the complete second marker owns the heading.
    return { ...row, start: previous.start, end: row.end + delta, lineStart: previous.lineStart, key: null };
  }
  // A quoted heading can start after its container prefix. A line prepend
  // there moves the heading text even though the old prefix did not move.
  if (row.lineStart < to && !prependedLines) return null;
  const stop = row.end + delta;
  if (prependedLines && row.lineStart < to && after.slice(end, stop) === before.slice(from, row.end)) {
    return { ...row, start: end, end: stop, lineStart: after.lastIndexOf('\n', end - 1) + 1, key: null };
  }
  return { ...row, start: row.start + delta, end: stop, lineStart: row.lineStart + delta };
}

function carry(before, after, rows, edit) {
  if (!before) return;
  const exactEdit = edit?.before === before.source && edit.after === after;
  const oldRows = before.partial && before.source !== after && !exactEdit
    ? rowsFor(before.source, before.rows).map((row, i) => ({ ...row, identity: before.rows[i].identity }))
    : before.rows;
  const positionKey = (start, scope) => `${start}:${scope}`;
  const positions = new Map(rows.map(row => [positionKey(row.start, row.scope), row]));
  // A verified quoted ATX span can include the spaces left past the quote
  // marker. An exact prepend moves the heading marker, not those spaces.
  const markerKey = (source, row) => positionKey(headingMarker(source, row), row.scope);
  const exactPositions = () => new Map(rows.map(row => [markerKey(after, row), row]));
  const used = new Set();
  const match = (old, row) => {
    if (!row || row.identity || used.has(old.identity)) return;
    row.identity = old.identity;
    used.add(old.identity);
  };
  if (before.source === after) {
    const verified = exactPositions();
    for (const old of oldRows) {
      const row = verified.get(markerKey(after, old));
      if (row?.end === old.end && row.setext === old.setext && (old.key === null || row.key === old.key)) match(old, row);
    }
    return;
  }
  if (exactEdit) {
    const verified = exactPositions();
    for (let i = 0; i < oldRows.length; i++) {
      const old = oldRows[i];
      const moved = throughEdit(old, edit, oldRows[i - 1]);
      if (!moved) continue;
      const row = verified.get(markerKey(after, moved));
      const explicit = edit.heading?.start === old.start && edit.heading.end === old.end;
      if (row?.end === moved.end && (explicit || row.setext === old.setext && (moved.key === null || row.key === old.key))) {
        match(old, row);
      }
    }
    // An exact splice proves replacement as well as survival. Do not match
    // headings it removed against text inserted inside that same splice.
    return;
  }
  let prefix = 0, suffix = 0;
  const limit = Math.min(before.source.length, after.length);
  while (prefix < limit && before.source[prefix] === after[prefix]) prefix++;
  while (suffix < limit && before.source.at(-1 - suffix) === after.at(-1 - suffix)) suffix++;
  const delta = after.length - before.source.length;
  const counts = rows => {
    const result = new Map();
    for (const { key } of rows) result.set(key, (result.get(key) ?? 0) + 1);
    return result;
  };
  const oldCounts = counts(oldRows), newCounts = counts(rows);
  const edgeMatch = old => {
    // A verified closing HTML tag completes a unique heading even when
    // the changed sibling starts at that exact boundary.
    const keptHtmlEdge = old.end === prefix && isAuthoredHtml(old.scope) &&
      oldCounts.get(old.key) === 1 && newCounts.get(old.key) === 1;
    const newStart = old.end < prefix || keptHtmlEdge ? old.start :
      old.lineStart >= before.source.length - suffix ? old.start + delta : null;
    if (newStart === null) return;
    const row = positions.get(positionKey(newStart, old.scope));
    if (row?.key === old.key && row.end - row.start === old.end - old.start) match(old, row);
  };
  uniqueMatches(oldRows, rows, row => row.key, edgeMatch);
  if (delta > 0 && prefix === before.source.length) {
    // At EOF the entire old source survives. Match equal-count authored twins
    // by their verified intervals, even when the append shares a closing suffix.
    for (const old of oldRows) {
      const count = oldCounts.get(old.key);
      if (!isAuthoredHtml(old.scope) || count < 2 || count !== newCounts.get(old.key)) continue;
      const row = positions.get(positionKey(old.start, old.scope));
      if (row?.key === old.key && row.end === old.end) match(old, row);
    }
  }
  uniqueMatches(oldRows, rows, row => row.scope.endsWith('/html:id') ? row.key : null, match);
  // A moved opener must not outweigh the rest of its original section.
  const context = rows => {
    const index = new Map();
    for (const row of rows) for (const line of new Set(row.body)) {
          const key = JSON.stringify([row.key, line]);
          index.set(key, index.has(key) ? null : row);
    }
    return index;
  };
  const oldContext = context(oldRows), newContext = context(rows);
  const oldCandidates = new Map(), newCandidates = new Map();
  const vote = (index, row, candidate) => {
    if (!index.has(row)) index.set(row, new Map());
    const scores = index.get(row);
    scores.set(candidate, (scores.get(candidate) ?? 0) + 1);
  };
  for (const [key, row] of newContext) {
    const old = oldContext.get(key);
    if (!row || !old) continue;
    vote(oldCandidates, old, row);
    vote(newCandidates, row, old);
  }
  uniqueMatches(oldRows, rows, row => row.body.length ? JSON.stringify([row.key, row.body]) : null, match);
  const strongest = (scores, available) => {
    let best = null, high = 0;
    for (const [candidate, score] of scores) {
      if (!available(candidate)) continue;
      if (score > high) {
        best = candidate;
        high = score;
      } else if (score === high) best = null;
    }
    return best;
  };
  const pairs = [];
  for (const [old, candidates] of oldCandidates) {
    if (used.has(old.identity)) continue;
    const best = strongest(candidates, row => !row.identity);
    if (best && strongest(newCandidates.get(best), row => !used.has(row.identity)) === old) {
      pairs.push([old, best]);
    }
  }
  for (const [old, row] of pairs) match(old, row);
  for (const [old, candidates] of oldCandidates) {
    const aligned = positions.get(positionKey(old.start, old.scope));
    if (oldCounts.get(old.key) === newCounts.get(old.key) && aligned && candidates.has(aligned) &&
        aligned.key === old.key && aligned.end === old.end) {
      match(old, aligned);
    }
  }
  // If a duplicate was removed, its heading line can still match the
  // surviving duplicate at the prefix. Require more than that disputed edge.
  if (prefix + suffix <= limit) {
    for (const old of oldRows) {
          if (oldCounts.get(old.key) === newCounts.get(old.key) && !oldCandidates.has(old)) edgeMatch(old);
    }
  }
}

let originSerial = 0;
const lengthOf = node => node?.length ?? 0;
const heightOf = node => node?.height ?? 0;
const leaf = (origin, offset, length) => ({ origin, offset, length, height: 1 });
function newOrigins(length) {
  return length ? leaf(++originSerial, 0, length) : null;
}

function branch(left, right) {
  return { left, right, length: left.length + right.length, height: Math.max(left.height, right.height) + 1 };
}

function balance(left, right) {
  if (left.height > right.height + 1) {
    const inner = left.right;
    return left.left.height >= inner.height ? branch(left.left, branch(inner, right)) :
      branch(branch(left.left, inner.left), branch(inner.right, right));
  }
  if (right.height > left.height + 1) {
    const inner = right.left;
    return right.right.height >= inner.height ? branch(branch(left, inner), right.right) :
      branch(branch(left, inner.left), branch(inner.right, right.right));
  }
  return branch(left, right);
}

// Copy only the paths to the splice. Save and Undo keep the old roots.
function joinOrigins(left, right) {
  if (!left || !right) return left || right;
  if (left.height > right.height + 1) return balance(left.left, joinOrigins(left.right, right));
  if (right.height > left.height + 1) return balance(joinOrigins(left, right.left), right.right);
  return branch(left, right);
}

function splitOrigins(node, at) {
  if (at === 0) return [null, node];
  if (at === node.length) return [node, null];
  if (!node.left) return [leaf(node.origin, node.offset, at), leaf(node.origin, node.offset + at, node.length - at)];
  if (at < node.left.length) {
    const [head, tail] = splitOrigins(node.left, at);
    return [head, joinOrigins(tail, node.right)];
  }
  const [head, tail] = splitOrigins(node.right, at - node.left.length);
  return [joinOrigins(node.left, head), tail];
}

function concatOrigins(left, right) {
  if (!left || !right) return left || right;
  let last = left, first = right;
  while (last.right) last = last.right;
  while (first.left) first = first.left;
  if (last.origin !== first.origin || last.offset + last.length !== first.offset) return joinOrigins(left, right);
  // Removing newly typed text must not leave the original run fragmented.
  const [head] = splitOrigins(left, left.length - last.length);
  const [, tail] = splitOrigins(right, first.length);
  return joinOrigins(joinOrigins(head, leaf(last.origin, last.offset, last.length + first.length)), tail);
}

function spliceOrigins(root, { from, to, end }) {
  const [head, tail] = splitOrigins(root, from);
  const [, rest] = splitOrigins(tail, to - from);
  return concatOrigins(concatOrigins(head, newOrigins(end - from)), rest);
}

function eachOrigin(node, from, to, visit, at = 0) {
  if (!node || from >= at + node.length || to <= at || from >= to) return;
  if (node.left) {
    eachOrigin(node.left, from, to, visit, at);
    eachOrigin(node.right, from, to, visit, at + node.left.length);
  } else {
    const start = Math.max(from, at);
    visit(node.origin, node.offset + start - at, Math.min(to, at + node.length) - start, start);
  }
}

function originSpans(root, start, end) {
  const spans = [];
  eachOrigin(root, start, end, (origin, offset, length) => {
    const last = spans.at(-1);
    if (last?.[0] === origin && last[1] + last[2] === offset) last[2] += length;
    else spans.push([origin, offset, length]);
  });
  return spans;
}

function originAt(root, position) {
  let coordinate;
  eachOrigin(root, position, position + 1, (origin, offset) => { coordinate = [origin, offset]; });
  return coordinate;
}

function sameOriginRange(left, from, right, to, length) {
  if (left === right && from === to) return true;
  if (!left.left && !right.left) return left.origin === right.origin && left.offset + from === right.offset + to;
  const leftSplit = left.left?.length, rightSplit = right.left?.length;
  if (leftSplit !== undefined) {
    if (from >= leftSplit) return sameOriginRange(left.right, from - leftSplit, right, to, length);
    if (from + length <= leftSplit) return sameOriginRange(left.left, from, right, to, length);
  }
  if (rightSplit !== undefined) {
    if (to >= rightSplit) return sameOriginRange(left, from, right.right, to - rightSplit, length);
    if (to + length <= rightSplit) return sameOriginRange(left, from, right.left, to, length);
  }
  const prefix = Math.min(leftSplit === undefined ? length : leftSplit - from,
    rightSplit === undefined ? length : rightSplit - to);
  return sameOriginRange(left, from, right, to, prefix) &&
    sameOriginRange(left, from + prefix, right, to + prefix, length - prefix);
}

function positionOfOrigin(root) {
  const byOrigin = new Map();
  eachOrigin(root, 0, lengthOf(root), (origin, offset, length, at) => {
    if (!byOrigin.has(origin)) byOrigin.set(origin, []);
    byOrigin.get(origin).push({ offset, length, at });
  });
  return (origin, offset) => {
    const runs = byOrigin.get(origin);
    if (!runs) return null;
    let lo = 0, hi = runs.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1, run = runs[mid];
      if (run.offset > offset) hi = mid;
      else if (run.offset + run.length <= offset) lo = mid + 1;
      else return run.at + offset - run.offset;
    }
    return null;
  };
}

const newIdentity = () => ({ collapsed: false, anchor: '' });
const rowPosition = (row, start = row.start, end = row.end) => JSON.stringify([row.scope, row.setext, start, end]);

function create() {
  const live = new WeakMap(), origins = new WeakMap(), originPositions = new WeakMap();
  const projected = new WeakMap(), reopened = new Map();
  let reopenUnits = 0;
  const originsOf = snapshot => {
    if (!origins.has(snapshot)) origins.set(snapshot, newOrigins(snapshot.source.length));
    return origins.get(snapshot);
  };
  const survivingStart = (root, row, checkpoint, needsMatch) => {
    if (row.start >= row.end) return null;
    const first = originAt(root, row.start), last = originAt(root, row.end - 1);
    if (!first || !last) return null;
    const savedRoot = originsOf(checkpoint);
    let locate = originPositions.get(checkpoint);
    if (!locate) {
      locate = positionOfOrigin(savedRoot);
      originPositions.set(checkpoint, locate);
    }
    const start = locate(...first), length = row.end - row.start;
    // Reject a growing/replaced title at either edge without visiting its pieces.
    // For surviving intervals, shared subtrees certify unchanged ranges directly.
    if (start === null || locate(...last) !== start + length - 1 || !needsMatch(start, start + length) ||
        !sameOriginRange(root, row.start, savedRoot, start, length)) return null;
    return start;
  };
  const shareUnpainted = (next, checkpoint) => {
    if (!checkpoint || next === checkpoint ||
        next.rows.every(row => row.identity) && checkpoint.rows.every(row => row.identity)) return;
    // Equal bytes are not proof of survival. Share a first identity only
    // when the entire parser-owned heading has the same source provenance.
    const root = originsOf(next);
    const positions = new Map();
    for (const row of checkpoint.rows) {
      const key = rowPosition(row);
      positions.set(key, positions.has(key) ? null : row);
    }
    const liveIdentities = new Set(next.rows.map(row => row.identity));
    const savedIdentities = new Set(checkpoint.rows.map(row => row.identity));
    for (const row of next.rows) {
      let savedRow;
      const start = survivingStart(root, row, checkpoint, (from, to) => {
        savedRow = positions.get(rowPosition(row, from, to));
        return savedRow && (!row.identity || !savedRow.identity);
      });
      if (start === null) continue;
      if (row.identity ? savedIdentities.has(row.identity) : savedRow.identity && liveIdentities.has(savedRow.identity)) continue;
      const identity = row.identity ?? savedRow.identity ?? newIdentity();
      row.identity = savedRow.identity = identity;
      liveIdentities.add(identity);
      savedIdentities.add(identity);
    }
  };
  const projectUnpainted = (next, checkpoint) => {
    if (!checkpoint?.partial || checkpoint.source === next.source) return;
    const root = originsOf(next);
    const known = new Set(checkpoint.rows.map(row => rowPosition(row)));
    const candidates = projected.get(checkpoint) ?? new Map();
    const occupied = new Set(checkpoint.rows.map(row => row.identity));
    const assigned = new Set(next.rows.map(row => row.identity));
    for (const identity of candidates.values()) occupied.add(identity);
    for (const row of next.rows) {
      let key, prior;
      const start = survivingStart(root, row, checkpoint, (from, to) => {
        key = rowPosition(row, from, to);
        prior = candidates.get(key);
        return !known.has(key) && (prior ? !row.identity && !assigned.has(prior) : !occupied.has(row.identity));
      });
      if (start === null) continue;
      // These bytes are present on disk but may not be a heading there.
      // Only a subsequent parser-confirmed paint can admit the candidate.
      if (prior) {
        row.identity = prior;
      } else {
        row.identity ??= newIdentity();
        candidates.set(key, row.identity);
        occupied.add(row.identity);
      }
      assigned.add(row.identity);
    }
    if (candidates.size) projected.set(checkpoint, candidates);
  };
  const admitProjected = (checkpoint, rows) => {
    const candidates = projected.get(checkpoint);
    if (!candidates) return;
    const occupied = new Set(rows.map(row => row.identity));
    for (const row of rows) {
      const identity = candidates.get(rowPosition(row));
      if (!row.identity && identity && !occupied.has(identity)) {
        row.identity = identity;
        occupied.add(identity);
      }
    }
  };
  const finishCheckpoint = (checkpoint, painted) => {
    if (!checkpoint?.partial || !painted || painted.partial || checkpoint.source !== painted.source) return;
    // The paint is authoritative: a provisional row may now be inside code.
    checkpoint.rows = painted.rows;
    checkpoint.partial = false;
    projected.delete(checkpoint);
    originPositions.delete(checkpoint);
  };
  function remove(path) {
    const previous = reopened.get(path);
    if (previous) reopenUnits -= previous.units;
    reopened.delete(path);
    return previous?.snapshot;
  }
  function snapshot(owner, source) {
    const state = live.get(owner);
    return [state?.current, state?.saved].find(entry => entry?.source === source) ?? null;
  }
  function advance(owner, edit) {
    const state = live.get(owner);
    if (state?.current?.source !== edit.before) return;
    // The renderer witnesses the exact prefix and suffix before delivering a splice.
    const { before, after, from, to, end } = edit;
    if (![from, to, end].every(Number.isInteger) || from < 0 || from > to || from > end ||
        to > before.length || end > after.length || before.length - to !== after.length - end) {
      state.current = null;
      return;
    }
    // Provisional ranges do not need title strings or section context.
    // A paint verifies the ranges and builds keys for subsequent redraws.
    const rows = state.current.rows.flatMap((row, i, beforeRows) => {
      const moved = throughEdit(row, edit, beforeRows[i - 1]);
      return moved ? [moved] : [];
    });
    const root = spliceOrigins(originsOf(state.current), edit);
    state.current = { source: edit.after, rows, partial: true };
    origins.set(state.current, root);
  }
  function bind(owner, path, source, headings, { saved, restore, edit, pendingCheckpoints = [], editorSource } = {}) {
    let state = live.get(owner);
    if (!state || state.path !== path) {
      const closed = path && remove(path);
      state = { path, current: null, saved: closed?.source === source ? closed : null };
      live.set(owner, state);
    }
    const checkpoints = new Set(pendingCheckpoints);
    if (state.saved) checkpoints.add(state.saved);
    const exactPending = [...checkpoints].filter(checkpoint => checkpoint.partial && checkpoint.source === source);
    const prior = restore?.source === source ? restore :
      state.current?.source === source ? state.current : exactPending[0] ??
      (saved && edit?.after !== source && state.saved?.source === source ? state.saved : state.current ?? state.saved);
    const parsed = rowsFor(source, headings);
    const paint = (rows, checkpoint, splice) => {
      carry(checkpoint, source, rows, splice);
      const painted = { source, rows };
      if (splice?.before === checkpoint?.source && splice?.after === source) {
        origins.set(painted, spliceOrigins(originsOf(checkpoint), splice));
      } else if (checkpoint?.source === source) {
        origins.set(painted, originsOf(checkpoint));
        admitProjected(checkpoint, rows);
      }
      return painted;
    };
    const others = exactPending.filter(checkpoint => checkpoint !== prior);
    const next = paint(others.length ? parsed.map(row => ({ ...row })) : parsed, prior, edit);
    checkpoints.delete(prior);
    // Equal bytes do not override the live edit's deletion/recreation history.
    // Complete each Save independently; only its receipt can install it as the baseline.
    for (const checkpoint of others) {
      const painted = paint(parsed.map(row => ({ ...row })), checkpoint);
      shareUnpainted(next, painted);
      for (const row of painted.rows) row.identity ??= newIdentity();
      finishCheckpoint(checkpoint, painted);
      checkpoints.delete(checkpoint);
    }
    for (const checkpoint of checkpoints) {
      shareUnpainted(next, checkpoint);
      projectUnpainted(next, checkpoint);
    }
    if (state.current !== prior) shareUnpainted(next, state.current);
    for (const row of next.rows) row.identity ??= newIdentity();
    finishCheckpoint(prior, next);
    // An older preview may finish while another exact draft owns the editor.
    // Its paint cannot replace the revision that the next edit will advance.
    if (source === editorSource || !state.current || state.current.source !== editorSource) {
      state.current = next;
    }
    // A paint can establish a disk baseline, but only a Save receipt may
    // replace an existing checkpoint for the same bytes with a new lineage.
    if (saved && state.saved?.source !== source) state.saved = next;
    return next;
  }
  function saved(owner, source, requested) {
    const state = live.get(owner);
    if (!state) return null;
    state.saved = requested?.source === source ? requested : snapshot(owner, source);
    return state.saved;
  }
  function retire(owner, path, source) {
    const state = live.get(owner);
    live.delete(owner);
    if (!path || state?.path !== path) return;
    const snapshot = [state.saved, state.current].find(entry => entry?.source === source);
    if (!snapshot) return;
    remove(path);
    const candidates = projected.get(snapshot);
    let candidateUnits = 0;
    for (const [key, identity] of candidates ?? []) candidateUnits += key.length + identity.anchor.length + 64;
    const units = path.length + snapshot.source.length + candidateUnits + snapshot.rows.reduce((sum, row) =>
      sum + (row.key?.length ?? 6 * (row.end - row.lineStart + row.scope.length)) + row.identity.anchor.length +
      row.body.reduce((length, line) => length + line.length, 0) + 64, 0);
    if (units > REOPEN_UNITS) return;
    const { rows, partial } = snapshot;
    // A retired tab has no live revision to compare with this checkpoint.
    const cached = { source, rows, partial };
    if (candidates) projected.set(cached, candidates);
    reopened.set(path, { snapshot: cached, units });
    reopenUnits += units;
    while (reopened.size > REOPEN_LIMIT || reopenUnits > REOPEN_UNITS) remove(reopened.keys().next().value);
  }
  return { advance, bind, snapshot, saved, retire };
}

const api = Object.freeze({ create, normalise });
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ...api, newOrigins, spliceOrigins, originSpans };
}
if (typeof window !== 'undefined') window.MarkalooHeadingFolds = api;
})();
