"use strict";

// Mapping markup lives only in a detached metadata copy. The displayed HTML is
// unchanged, and bindings cross over only after complete DOM verification.
window.createEditorScroll = function ({ editor, preview, active, frozen, identity, scale, presentation, readingSourceIdentity,
  ownsMermaidSvg }) {
  const readingEnabled = typeof presentation === 'function' && typeof readingSourceIdentity === 'function';
  const attribute = 'data-markaloo-scroll';
  let committed = null, owner = null, anchors = [], frame = 0, dirty = false;
  let deferPassiveSync = false, explicitGeometry = false;
  let previewAnchorHost = null;
  let mirror = null, mirrorText = null, mirrorKey = null, mirrorOffsets = null, observing = false;
  let sourceMarkers = [];
  const scrollPoints = { editor: [], preview: [] };
  const measuredSizes = new WeakMap();
  const tableReceipts = new WeakMap();
  const textReceipts = new WeakMap(), sourceTextReceipts = new WeakMap();
  const readingAdoptions = new WeakMap(), readingOwners = new WeakMap(), readingBodies = new WeakMap(), readingFinal = new WeakMap(), readingReceipts = new WeakMap();
  let publishedText = null, readingEpoch = 0, bindingEpoch = 0;
  let lastReadingCaptureFailure = null;
  let pendingSource = false, lastEditor = 0, lastPreview = 0;
  let pendingNestedWheel = null;
  let tablePreviewRefusal = null;
  const stats = { builds: 0, scrolls: 0, writes: 0, callbacks: [] };

  function clearGeometry() {
    pendingNestedWheel = null;
    anchors = [];
    scrollPoints.editor = [];
    scrollPoints.preview = [];
  }

  function upperBound(rows, value, key) {
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (rows[mid][key] <= value) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function originalOffsetIn(segments, position) {
    const i = Math.min(segments.length - 1, upperBound(segments, position, 'from') - 1);
    const s = segments[Math.max(0, i)];
    const fraction = s.to > s.from ? (position - s.from) / (s.to - s.from) : 0;
    return Math.round(s.start + fraction * (s.end - s.start));
  }

  function exactOriginalOffsetIn(segments, position) {
    if (!Number.isInteger(position) || position < 0 || position > segments[segments.length - 1].to) return false;
    const s = segments[Math.max(0, upperBound(segments, position, 'from') - 1)];
    if (position === s.from) return s.exactStart;
    if (position === s.to) return s.exactEnd;
    return s.linear;
  }

  function offsetView(text, segments, cr) {
    // A receipt can outlive the Source through a detached DOM key. Its
    // offsets need the snapshot, not an owner that maps other preview nodes.
    return { text, at: offset => {
      const original = originalOffsetIn(segments, offset);
      return original - upperBound(cr, original - 1, 'offset');
    }, exact: offset => exactOriginalOffsetIn(segments, offset) };
  }

  function sliceView(view, from, to = view.text.length) {
    return { text: view.text.slice(from, to), at: offset => view.at(from + offset),
      exact: offset => Number.isInteger(offset) && offset >= 0 && offset <= to - from &&
        view.exact(from + offset) };
  }

  const rawHtmlTextTags = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript']);
  function authoredHeadingRoots(view, source, nodes, sanitize, attribute) {
    const raw = view.text;
    if (raw.toLowerCase().includes(attribute)) return [];
    const tags = /<!--[\s\S]*?(?:-->|$)|<\/?[a-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
    const parts = [], spans = [];
    let cursor = 0, opener = null, templateDepth = 0;
    for (let match; (match = tags.exec(raw));) {
      const tag = /^<(\/?)([a-z][\w:-]*)(?=[\s/>])/i.exec(match[0]);
      if (!tag) continue;
      const closing = !!tag[1], name = tag[2].toLowerCase();
      if (!closing && name === 'plaintext') break;
      if (!closing && rawHtmlTextTags.has(name)) {
        const endTag = new RegExp(`</${name}(?=[\\s/>])[^>]*>`, 'ig');
        endTag.lastIndex = tags.lastIndex;
        if (!endTag.exec(raw)) break;
        tags.lastIndex = endTag.lastIndex;
        continue;
      }
      if (name === 'template') templateDepth = Math.max(0, templateDepth + (closing ? -1 : 1));
      if (templateDepth || !/^h[1-6]$/.test(name)) continue;
      if (!closing) {
        opener = { name, at: match.index, end: tags.lastIndex, insert: match.index + tag[0].length };
      } else if (opener?.name === name) {
        const index = spans.length;
        parts.push(raw.slice(cursor, opener.insert), ` ${attribute}="${index}"`,
          raw.slice(opener.insert, match.index), `<span ${attribute}="end:${index}"></span>`,
          match[0], `<span ${attribute}="after:${index}"></span>`);
        cursor = tags.lastIndex;
        const edges = [opener.at, opener.end, match.index, tags.lastIndex];
        let span = null;
        if (edges.every(view.exact)) {
          const [start, openEnd, closeStart, end] = edges.map(view.at);
          // Verify the authored tags, not neighboring bytes changed by preprocessing.
          if (start < openEnd && openEnd <= closeStart && closeStart < end &&
              source.slice(start, openEnd) === raw.slice(opener.at, opener.end) &&
              source.slice(closeStart, end) === match[0]) span = { start, end };
        }
        spans.push(span);
        opener = null;
      }
    }
    if (!spans.length) return [];
    parts.push(raw.slice(cursor));
    const fragment = document.createElement('template');
    fragment.innerHTML = sanitize(parts.join(''));
    const starts = new Map(), ends = new Map(), afters = new Map(), ranges = new WeakMap();
    for (const node of fragment.content.querySelectorAll(`[${attribute}]`)) {
      const marker = /^(?:(end|after):)?(\d+)$/.exec(node.getAttribute(attribute));
      if (!marker) return [];
      const at = Number(marker[2]), found = marker[1] === 'end' ? ends : marker[1] === 'after' ? afters : starts;
      if (at >= spans.length || found.has(at)) return [];
      found.set(at, node);
      node.removeAttribute(attribute);
    }
    for (const [index, witness] of ends) {
      const heading = starts.get(index), after = afters.get(index);
      // HTML can ignore an out-of-scope close (for example inside a table).
      // The witnesses must straddle the DOM heading, not just the source tag.
      if (spans[index] && heading?.contains(witness) && after && heading.nextSibling === after) {
        ranges.set(heading, spans[index]);
      }
      witness.remove();
    }
    for (const after of afters.values()) after.remove();
    fragment.content.normalize();
    const proved = [...fragment.content.childNodes].filter(node =>
      node.nodeType !== Node.TEXT_NODE || node.data.trim());
    // Only an actual, structurally identical root can claim its marked span.
    if (proved.length !== nodes.length || !proved.every((node, i) => node.isEqualNode(nodes[i]))) return [];
    return proved.map(node => ranges.get(node));
  }

  function observeReadingRoots(parser, input) {
    const spans = new WeakMap(), discontinuous = new WeakSet(), skipped = [];
    let before, valid = true;
    const close = (end, tokens) => {
      if (!valid || !before || end <= before.start || tokens !== before.tokens ||
          tokens[before.count - 1] !== before.last) return valid = false;
      const { start, last, rawLength, count, definition } = before;
      const consumed = input.slice(start, end);
      if (tokens.length === count + 1) {
        const token = tokens.at(-1);
        if (token.raw === consumed) {
          if (token.type === 'def' && definition === consumed) skipped.push({ start, end });
          else spans.set(token, { start, end });
        }
      } else if (tokens.length !== count) {
        valid = false;
      } else if (last?.raw.length !== rawLength) {
        const span = spans.get(last);
        // Marked can append more source to the same token, but a skipped
        // definition or an inserted separator must not become part of its span.
        if (span?.end === start && last.raw.slice(rawLength) === consumed) span.end = end;
        else {
          const gap = skipped.at(-1);
          // A heading that absorbs source across a skipped definition cannot
          // use a later contiguous copy of its raw text as a reading stop.
          if (last.type === 'heading' && span && gap?.start === span.end && gap.end === start &&
              last.raw.slice(rawLength) === consumed) discontinuous.add(last);
          spans.delete(last);
        }
      } else if (definition === consumed) {
        skipped.push({ start, end });
      }
    };
    parser.use({ extensions: [{
      name: 'markalooReadingRootConsumption',
      level: 'block',
      tokenizer(remaining, tokens) {
        if (tokens !== this.lexer.tokens) return;
        const start = input.length - remaining.length;
        if (before) close(start, tokens);
        else {
          valid = remaining === input && tokens.length === 0;
          const tokenizer = this.lexer.tokenizer, def = tokenizer.def;
          tokenizer.def = function (suffix) {
            const token = def.call(this, suffix);
            // Marked may merge a definition into prose instead of skipping it.
            // Only close() can tell how this lexer step actually used the match.
            if (token && before.remaining === suffix) before.definition = token.raw;
            return token;
          };
        }
        const last = tokens.at(-1);
        before = { start, remaining, tokens, count: tokens.length, last, rawLength: last?.raw.length };
      },
    }] });
    return tokens => {
      if (input.length) close(input.length, tokens);
      return valid ? { spans, discontinuous, skipped } : null;
    };
  }

  function observeQuotedBlocks(parser) {
    const scopes = new WeakMap();
    let active;
    const close = (scope, end, tokens) => {
      const { input, start, count, last, rawLength } = scope;
      if (end <= start || tokens[count - 1] !== last) return;
      const consumed = input.slice(start, end);
      if (last && last.raw.length !== rawLength) {
        const span = scope.spans.get(last);
        // A single newline can extend the preceding token without emitting space.
        if (span?.end === start && last.raw.slice(rawLength) === consumed) span.end = end;
        else scope.spans.delete(last);
      }
      if (tokens.length === count && last?.raw.length === rawLength && scope.definition === consumed) {
        scope.skipped.push({ start, end });
      }
      if (tokens.length !== count + 1) return;
      const token = tokens.at(-1);
      if (token.type !== 'def' && token.raw === consumed) {
        scope.spans.set(token, { start, end });
      }
    };
    parser.use({ extensions: [{
      name: 'markalooQuotedBlockConsumption',
      level: 'block',
      tokenizer(remaining, tokens) {
        if (active === undefined) {
          const tokenizer = this.lexer.tokenizer, def = tokenizer.def;
          tokenizer.def = function (suffix) {
            const token = def.call(this, suffix);
            if (token && active?.remaining === suffix) active.definition = token.raw;
            return token;
          };
        }
        active = null;
        if (tokens === this.lexer.tokens) return;
        let scope = scopes.get(tokens);
        if (!scope) {
          scope = { input: remaining, spans: new WeakMap(), skipped: [], valid: tokens.length === 0 };
          scopes.set(tokens, scope);
        }
        const start = scope.input.length - remaining.length;
        if (scope.start !== undefined) {
          scope.valid &&= start > scope.start && scope.input[start] === remaining[0];
          if (scope.valid) close(scope, start, tokens);
        }
        const last = tokens.at(-1);
        Object.assign(scope, { start, count: tokens.length, last, rawLength: last?.raw.length,
          remaining, definition: null });
        active = scope;
      },
    }] });
    return (tokens, text) => {
      const scope = scopes.get(tokens);
      if (!scope?.valid || scope.input !== text) return null;
      close(scope, text.length, tokens);
      return scope;
    };
  }

  function isProvedBlockGap(text, from, to, skipped) {
    for (let i = upperBound(skipped, from, 'end'); i < skipped.length && skipped[i].start < to; i++) {
      const { start, end } = skipped[i];
      if (start < from || end > to || /\S/.test(text.slice(from, start))) return false;
      from = end;
    }
    return !/\S/.test(text.slice(from, to));
  }

  const readingBounds = descriptor => descriptor.readingSpan === undefined ? descriptor : descriptor.readingSpan;

  function replaceView(view, regex, replacement) {
    const pieces = [];
    let cursor = 0, output = 0;
    const copy = end => {
      if (end > cursor) pieces.push({ from: output, to: output + end - cursor,
        start: cursor, end, linear: true });
      output += end - cursor;
      cursor = end;
    };
    const text = view.text.replace(regex, (...args) => {
      const start = args[args.length - 2], value = replacement(...args);
      copy(start);
      if (value === args[0]) { copy(start + value.length); return value; }
      if (value.length) pieces.push({ from: output, to: output + value.length,
        start, end: start + args[0].length, linear: false });
      output += value.length;
      cursor = start + args[0].length;
      return value;
    });
    copy(view.text.length);
    return { text, at(offset) {
      if (!pieces.length) return view.at(view.text.length);
      const part = pieces[Math.max(0, Math.min(pieces.length - 1, upperBound(pieces, offset, 'from') - 1))];
      const fraction = part.to > part.from ? (offset - part.from) / (part.to - part.from) : 0;
      return view.at(Math.round(part.start + fraction * (part.end - part.start)));
    }, exact(offset) {
      if (!Number.isInteger(offset) || offset < 0 || offset > text.length) return false;
      if (!pieces.length) return view.exact(view.text.length);
      const part = pieces[Math.max(0, Math.min(pieces.length - 1, upperBound(pieces, offset, 'from') - 1))];
      if (offset === part.from) return view.exact(part.start);
      if (offset === part.to) return view.exact(part.end);
      return part.linear && view.exact(part.start + offset - part.from);
    } };
  }

  // Marked owns tokenization. This only verifies the copied characters in its
  // dequoted/deindented child input, one physical source line at a time.
  function childView(view, text, kind, task = false) {
    const sourceLines = view.text.split('\n'), childLines = text.split('\n'), rows = [], omissions = [];
    if (childLines.length > sourceLines.length) return null;
    let sourceOffset = 0, childOffset = 0;
    for (let line = 0; line < childLines.length; line++) {
      const raw = sourceLines[line], child = childLines[line];
      let expanded = '', columns = [];
      for (let i = 0; i < raw.length; i++) {
        const width = raw[i] === '\t' ? (kind === 'list' && line > 0 ? 4 : 4 - expanded.length % 4) : 1;
        expanded += raw[i] === '\t' ? ' '.repeat(width) : raw[i];
        for (let j = 0; j < width; j++) columns.push(i);
      }
      columns.push(raw.length);
      const allowedPrefix = prefix => kind === 'quote'
        ? /^(?: {0,3}>[ \t]?)?$/.test(prefix)
        : line > 0 ? /^[ \t]*$/.test(prefix)
        : (task ? /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?$/ :
          /^ {0,3}(?:[-+*]|\d{1,9}[.)])[ \t]+$/).test(prefix);
      let generated = 0, retained = child, at = -1;
      const find = value => {
        let position = expanded.indexOf(value);
        while (position >= 0) {
          if (allowedPrefix(expanded.slice(0, position)) && /^[ \t]*$/.test(expanded.slice(position + value.length))) return position;
          // indexOf('', length + 1) clamps back to length instead of failing.
          if (position === expanded.length) return -1;
          position = expanded.indexOf(value, position + 1);
        }
        return -1;
      };
      at = find(retained);
      // Marked protects unquoted setext-looking continuation lines with spaces.
      if (at < 0 && kind === 'quote' && child.startsWith('    ')) {
        generated = 4;
        retained = child.slice(4);
        at = find(retained);
      }
      if (at < 0) return null;
      const prefixEnd = sourceOffset + columns[at];
      if (prefixEnd > sourceOffset && view.exact(sourceOffset) && view.exact(prefixEnd)) {
        omissions.push({ start: view.at(sourceOffset), end: view.at(prefixEnd) });
      }
      rows.push({ from: childOffset, sourceOffset, columns, at, generated, length: child.length });
      sourceOffset += raw.length + 1;
      childOffset += child.length + 1;
    }
    return { text, omissions, at(offset) {
      const row = rows[Math.max(0, upperBound(rows, offset, 'from') - 1)];
      const column = Math.max(0, Math.min(row.length, offset - row.from) - row.generated);
      return view.at(row.sourceOffset + row.columns[row.at + column]);
    }, exact(offset) {
      if (!Number.isInteger(offset) || offset < 0 || offset > text.length) return false;
      const row = rows[Math.max(0, upperBound(rows, offset, 'from') - 1)];
      const column = offset - row.from;
      if (column < row.generated || column > row.length) return false;
      const expanded = row.at + column - row.generated, original = row.columns[expanded];
      // Interior tab columns and Marked-generated spaces are not source boundaries.
      if (original === undefined || (expanded > 0 && original === row.columns[expanded - 1])) return false;
      return view.exact(row.sourceOffset + original);
    } };
  }

  function textNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.parentElement?.closest('button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    let node, text = '';
    while ((node = walker.nextNode())) {
      if (!node.length) continue;
      nodes.push({ node, start: text.length });
      text += node.data;
    }
    return { nodes, text };
  }

  class Source {
    constructor(text) {
      this.original = text;
      this.source = text.replace(/\r\n?/g, '\n');
      this.text = text;
      this.segments = [{ from: 0, to: text.length, start: 0, end: text.length,
        linear: true, exactStart: true, exactEnd: true }];
      this.cr = [];
      for (let i = 0; i < text.length; i++) if (text[i] === '\r' && text[i + 1] === '\n') this.cr.push({ offset: i });
      this.nonce = crypto.randomUUID();
      this.attribute = attribute + '-' + this.nonce;
      this.descriptors = [];
      this.bindings = [];
      this.editableTables = new Map();
      this.textSpecs = new WeakMap();
      this.readingTextSpecs = new WeakMap();
      this.textGroups = [];
      this.editableText = [];
      this.captureOwners = [];
      this.captureGaps = [];
      this.warnings = new Set();
      this.specials = { mermaid: [], raw: [] };
      this.protected = [];
      this.selection = identity();
    }
    originalOffset(position, segments = this.segments) { return originalOffsetIn(segments, position); }
    exactOriginalOffset(position, segments = this.segments) { return exactOriginalOffsetIn(segments, position); }
    offset(position) {
      const original = this.originalOffset(position);
      return original - upperBound(this.cr, original - 1, 'offset');
    }
    replace(regex, replacer, outsideRaw = false) {
      const edits = [];
      const gap = (from, to) => this.text.slice(from, to).replace(regex, (...args) => {
        args[args.length - 2] += from;
        const match = args[0], start = args[args.length - 2];
        const text = replacer(...args);
        edits.push({ from: start, to: start + match.length, text });
        return text;
      });
      let next;
      if (outsideRaw && this.protected.length) {
        const pieces = [];
        let cursor = 0;
        for (const span of this.protected) {
          pieces.push(gap(cursor, span.start), this.text.slice(span.start, span.end));
          cursor = span.end;
        }
        pieces.push(gap(cursor, this.text.length));
        next = pieces.join('');
      } else next = gap(0, this.text.length);
      if (!edits.length) return this.text;
      let changed = 0, delta = 0;
      const moved = position => {
        while (changed < edits.length && edits[changed].to <= position) {
          const edit = edits[changed++];
          delta += edit.text.length - (edit.to - edit.from);
        }
        if (changed < edits.length && edits[changed].from < position) {
          throw new Error('Raw table boundary was crossed by source preprocessing');
        }
        return position + delta;
      };
      this.protected = this.protected.map(span => ({ start: moved(span.start), end: moved(span.end) }));
      const segments = [];
      let cursor = 0, output = 0, index = 0;
      const copy = end => {
        while (cursor < end) {
          while (index < this.segments.length - 1 && this.segments[index].to <= cursor) index++;
          const s = this.segments[index], stop = Math.min(end, s.to);
          segments.push({ from: output, to: output + stop - cursor,
            start: this.originalOffset(cursor), end: this.originalOffset(stop), linear: s.linear,
            exactStart: this.exactOriginalOffset(cursor), exactEnd: this.exactOriginalOffset(stop) });
          output += stop - cursor;
          cursor = stop;
        }
      };
      for (const edit of edits) {
        copy(edit.from);
        if (edit.text === this.text.slice(edit.from, edit.to)) { copy(edit.to); continue; }
        if (edit.text.length) segments.push({ from: output, to: output + edit.text.length,
          start: this.originalOffset(edit.from), end: this.originalOffset(edit.to), linear: false,
          exactStart: this.exactOriginalOffset(edit.from), exactEnd: this.exactOriginalOffset(edit.to) });
        output += edit.text.length;
        cursor = edit.to;
      }
      copy(this.text.length);
      this.text = next;
      this.segments = segments.length ? segments : [{ from: 0, to: 0, start: 0, end: 0,
        linear: false, exactStart: false, exactEnd: false }];
      return next;
    }
    prepare(parseEmoji, marked = window.marked, rawHtmlFence) {
      this.replace(/^\uFEFF/, () => '');
      this.protected = window.MarkalooTableMarked.protectedRanges(this.text, marked, rawHtmlFence);
      this.replace(/:([a-zA-Z0-9_+-]+):/g, match => parseEmoji(match), true);
      return this.text;
    }
    replaceSpecial(kind, regex, replacer) {
      return this.replace(regex, (...args) => {
        const from = args[args.length - 2];
        this.specials[kind].push({ start: this.offset(from),
          end: this.offset(from + args[0].length), lines: [] });
        return replacer(...args);
      }, true);
    }
    mark(html, descriptor) {
      const index = this.descriptors.push(descriptor) - 1;
      return html.replace(/<([a-z][\w-]*)(?=[\s>])/i,
        match => `${match} ${this.attribute}="${this.nonce}:${index}"`);
    }
    warn(reason) {
      if (this.warnings.has(reason)) return;
      this.warnings.add(reason);
      console.warn('Editor scroll mapping kept container boundaries: ' + reason);
    }
    parse(marked) {
      // Marked normalizes newlines before lexing; the offset map must do so too.
      this.replace(/\r\n?/g, () => '\n');
      const spans = new WeakMap();
      const segments = this.segments.map(segment => ({ ...segment })), cr = [...this.cr];
      const rootView = offsetView(this.text, segments, cr);
      const codeBody = (token, view) => {
        const width = /^`+/.exec(token.raw)[0].length;
        let body = replaceView(sliceView(view, width, token.raw.length - width), /\n/g, () => ' ');
        if (/^ .* $/.test(body.text) && /[^ ]/.test(body.text)) body = sliceView(body, 1, body.text.length - 1);
        return body;
      };
      const fencedReadingCode = (token, view) => {
        const opening = /^( {0,3})(`{3,}|~{3,})[^\n]*\n/.exec(token.raw);
        if (!opening || token.codeBlockStyle === 'indented') return null;
        const delimiter = opening[2][0], width = opening[2].length, start = opening[0].length;
        const closing = new RegExp('(?:^|\\n) {0,3}' + delimiter + '{' + width + ',}[ \\t]*(?:\\n)?$')
          .exec(token.raw.slice(start));
        const stop = closing ? start + closing.index + (closing[0][0] === '\n' ? 1 : 0) : token.raw.length;
        const rawLines = token.raw.slice(start, stop).split('\n'), rows = [];
        let sourceOffset = start, output = 0;
        const lines = rawLines.map(raw => {
          const indentation = opening[1].length && raw.startsWith(opening[1]) ? opening[1].length : 0;
          const text = raw.slice(indentation);
          rows.push({ from: output, view: sliceView(view, sourceOffset + indentation, sourceOffset + raw.length), text });
          sourceOffset += raw.length + 1; output += text.length + 1;
          return text;
        });
        const body = lines.join('\n').replace(/\n$/, '');
        if (body !== token.text) return null;
        const retained = token.text.replace(/\n$/, ''), display = retained + '\n';
        const runs = rows.filter(row => row.text.length && row.from < retained.length).map(row => ({
          from: row.from, display: row.text, view: row.view, kind: 'code',
        }));
        return runs.every(run => run.from + run.display.length <= retained.length &&
          run.view.text === run.display && run.view.exact(0) && run.view.exact(run.display.length)) ? { display, runs } : null;
      };
      const captureBody = (descriptor, view) => {
        if (descriptor.view.exact(0) && descriptor.view.exact(descriptor.view.text.length) &&
            view.exact(0) && view.exact(view.text.length)) {
          descriptor.captureBody = { start: view.at(0), end: view.at(view.text.length) };
        }
      };
      const containsHtml = token => token.type === 'html' ||
        [...(token.tokens || []), ...(token.items || [])].some(containsHtml);
      const containsFoldHeading = token => token.type === 'heading' ||
        (token.type === 'html' && /<h[1-6]\b/i.test(token.raw)) ||
        [...(token.tokens || []), ...(token.items || [])].some(containsFoldHeading);
      let finishReadingRoot, readingRoots, skippedReading, quotedBlocks;
      const intersectsSkipped = (start, end) =>
        (skippedReading?.[upperBound(skippedReading, start, 'end')]?.start ?? Infinity) < end;
      const literalHtmlParagraph = view => {
        const literal = /^( {0,3})<p>([^<\n\0]+)<\/p>[ \t\n]*$/i.exec(view.text);
        if (literal) {
          const start = literal[1].length + 3;
          return sliceView(view, start, start + literal[2].length);
        }
      };
      const exactBlock = (candidate, raw, end) => candidate.exact(0) && candidate.exact(end) &&
        this.source.slice(candidate.at(0), candidate.at(end)) === raw.slice(0, end);
      const locate = (items, view, topLevel = false, inline = false, opaque = false, owner = null, readingOnly = false,
        quoted = false, listOwned = false) => {
        let cursor = 0, aligned = true;
        const proveQuote = quoted && !inline && view.text.includes(']:');
        const quoteSpans = proveQuote ? quotedBlocks?.(items, view.text)?.spans : null;
        const listProof = listOwned && !quoted && !inline && view.text.includes(']:')
          ? quotedBlocks?.(items, view.text) : null;
        for (const token of items || []) {
          if (!token.raw || token.type === 'checkbox') continue;
          const end = token.raw.trimEnd().length;
          const proof = topLevel && !readingOnly && readingRoots?.spans.get(token);
          const proved = proof && view.text.slice(proof.start, proof.end) === token.raw ? proof : null;
          const quoteSpan = quoteSpans?.get(token) ?? listProof?.spans.get(token);
          // Correct a fold-bearing container's raw twin without relocating
          // legacy Edit/Search bindings in containers unrelated to folds.
          const provedListStart = token.type === 'list' && proved && containsFoldHeading(token) ? proved.start : undefined;
          let at = quoteSpan?.start ?? provedListStart ?? view.text.indexOf(token.raw, cursor);
          while (topLevel && token.type !== 'space' && at > 0 && view.text[at - 1] !== '\n') at = view.text.indexOf(token.raw, at + 1);
          if (at < 0) {
            aligned = false;
            this.warn('unmatched ' + token.type + ' child input');
            // A later legacy match can advance past valid roots. Reuse their
            // existing projection in a bounded view without moving that cursor.
            if (proved && (token.type === 'html' ||
                (token.type === 'heading' && token.tokens?.length === 1 && token.tokens[0].type === 'text'))) {
              const readingView = sliceView(view, proved.start, proved.end);
              if (exactBlock(readingView, token.raw, end) &&
                  (token.type !== 'html' || literalHtmlParagraph(readingView))) {
                locate([token], readingView, true, false, false, null, 'root');
              }
            }
            // An uncertain subtree must not borrow a later repeated occurrence.
            const lines = token.raw.split('\n').length - 1;
            for (let i = 0; i < lines && cursor < view.text.length; i++) {
              const next = view.text.indexOf('\n', cursor);
              cursor = next < 0 ? view.text.length : next + 1;
            }
            continue;
          }
          const tokenView = sliceView(view, at, at + token.raw.length);
          // A repeated definition can disappear without breaking source ownership.
          // Do not skip anything the lexer has not proved it consumed.
          if (at > cursor && !isProvedBlockGap(view.text, cursor, at, listProof?.skipped ?? [])) aligned = false;
          if (!readingOnly && topLevel && at > cursor && /^\s*$/.test(view.text.slice(cursor, at)) &&
              view.exact(cursor) && view.exact(at)) {
            this.captureGaps.push({ start: view.at(cursor), end: view.at(at) });
          }
          if (!readingOnly && ['space', 'br'].includes(token.type) && tokenView.exact(0) &&
              tokenView.exact(token.raw.length)) {
            this.captureGaps.push({ start: tokenView.at(0), end: tokenView.at(token.raw.length) });
          }
          const tokenOwner = topLevel ? {} : owner;
          const rows = token.type === 'table' ? [...token.raw.trimEnd().matchAll(/[^\n]+/g)].map(match => ({
            start: tokenView.at(match.index), end: tokenView.at(match.index + match[0].length),
          })) : [];
          let codeOffset = 0;
          const codeStart = token.type === 'code' ? token.raw.indexOf(token.text) : -1;
          spans.set(token, { start: tokenView.at(0), end: tokenView.at(end), kind: token.type, inline, opaque,
            owner: tokenOwner, root: topLevel, view: tokenView, ...(readingOnly ? { readingOnly } : {}),
            rows: token.type === 'table' ? [rows[0], ...rows.slice(2)] : [],
            codeLines: codeStart >= 0
              ? token.text.split('\n').map(line => {
                const entry = { offset: tokenView.at(codeStart + codeOffset), textOffset: codeOffset };
                codeOffset += line.length + 1;
                return entry;
              }) : [],
            ...(token.type === 'code' && readingEnabled ? { readingCode: fencedReadingCode(token, tokenView) } : {}),
            lines: token.type === 'paragraph' ? [...token.raw.trimEnd().matchAll(/\n/g)]
              .map(match => tokenView.at(match.index + 1)) : [] });
          const descriptor = spans.get(token);
          if (token.type === 'heading') descriptor.setext = /\n {0,3}(?:=+|-+)$/.test(token.raw.trimEnd());
          const hiddenCopy = intersectsSkipped(descriptor.start, descriptor.end);
          const verifiedQuote = quoted && (proveQuote ? !!quoteSpan : aligned);
          if (verifiedQuote && !inline && !hiddenCopy && token.type === 'html') {
            descriptor.quotedHtmlView = sliceView(tokenView, 0, end);
          }
          if ((quoted === null || (proveQuote && !quoteSpan)) && token.type === 'heading' && !inline) {
            descriptor.foldSpan = null;
          }
          if (topLevel && token.type === 'html' && hiddenCopy) descriptor.authoredSpan = null;
          if (hiddenCopy || (topLevel && readingRoots?.discontinuous.has(token)) || (proved && proved.start !== at)) {
            descriptor.readingSpan = null;
            if (topLevel) descriptor.readingDisplacement = null;
            if (token.type === 'code') descriptor.readingCode = null;
          }
          if (readingOnly === 'root' && token.type === 'html') {
            descriptor.readingHtmlParagraph = literalHtmlParagraph(tokenView);
          }
          if (proved && ['html', 'heading', 'paragraph', 'code'].includes(token.type) &&
              (token.type === 'html' || proved.start !== at)) {
            const readingView = sliceView(view, proved.start, proved.end);
            const exact = exactBlock(readingView, token.raw, end);
            if (token.type === 'html') {
              // The legacy lookup may point at a hidden twin of the lexer-owned block.
              if (!intersectsSkipped(readingView.at(0), readingView.at(end))) {
                descriptor.foldHtmlView = sliceView(readingView, 0, end);
              }
              descriptor.authoredSpan = exact ? { start: readingView.at(0), end: readingView.at(end) } : null;
              if (exact) descriptor.readingHtmlParagraph = literalHtmlParagraph(readingView);
            } else if (token.type === 'code') {
              descriptor.readingCode = exact ? fencedReadingCode(token, readingView) : null;
            } else {
              // Keep the inline projection, but place it in the occurrence the parser consumed.
              // Null refuses reading if either copy cannot be tied to the exact normalized block.
              descriptor.readingDisplacement = exact && exactBlock(tokenView, token.raw, end) ? {
                start: tokenView.at(0), end: tokenView.at(end), shift: readingView.at(0) - tokenView.at(0),
              } : null;
            }
            if (token.type !== 'html' || descriptor.readingHtmlParagraph) {
              descriptor.readingSpan = exact ? { view: readingView, start: readingView.at(0), end: readingView.at(end) } : null;
            }
          }
          if (token.type === 'markalooRawTable') {
            const descriptor = spans.get(token), read = token.syntax;
            descriptor.kind = read.kind === 'complete' ? 'table' : 'literal';
            const span = read.kind === 'complete' ? read.value.span : read.span;
            descriptor.start = tokenView.at(span.start - token.at);
            descriptor.end = tokenView.at(span.end - token.at);
            if (read.kind === 'complete') {
              const rows = [read.value.header, ...read.value.rows], cells = [token.header, ...token.rows];
              descriptor.rows = rows.map(row => ({ start: tokenView.at(row.span.start - token.at),
                end: tokenView.at(row.span.end - token.at) }));
              if (readingEnabled) descriptor.readingTable = cells;
              for (let r = 0; r < cells.length; r++) for (let c = 0; c < cells[r].length; c++) {
                const cell = cells[r][c];
                if (cell === null) continue;
                const syntax = cell.syntax;
                let view = sliceView(tokenView, syntax.content.start - token.at, syntax.content.end - token.at);
                if (syntax.kind === 'inline') view = replaceView(view, /\\\|/g, () => '|');
                const child = { start: view.at(0), end: view.at(view.text.length), view, kind: 'cell',
                  row: r, column: c, owner: tokenOwner, root: false, inline: true, readingOnly: true };
                spans.set(cell, child);
                if (syntax.kind === 'inline') locate(cell.tokens, view, false, true, false, tokenOwner, true);
              }
            }
          }
          if (!readingOnly && token.type === 'codespan') captureBody(spans.get(token), codeBody(token, tokenView));
          cursor = at + token.raw.length;
          const opaqueChildren = opaque || (this.coarseHtml && topLevel && containsHtml(token));
          if (token.type === 'table' && readingEnabled && !opaqueChildren) {
            const index = window.MarkalooTableCells?.index;
            if (typeof index !== 'function') this.warn('reading table parser unavailable');
            else {
              const model = index(tokenView.text, marked, value => value), table = model.tables[0];
              const expected = [token.header, ...token.rows];
              if (model.tables.length === 1 && !model.otherTables.length && table.start === 0 &&
                  table.end === token.raw.trimEnd().length && table.token.raw.trimEnd() === token.raw.trimEnd() &&
                  table.rows.length === expected.length &&
                  [table.token.header, ...table.token.rows].every((row, r) => row.length === expected[r].length &&
                    row.every((cell, c) => cell.text === expected[r][c].text))) {
                const cells = expected.map((row, r) => row.map((cell, c) => {
                  const actual = table.rows[r].cells[c];
                  if (!actual) return { text: cell.text, synthetic: true };
                  const view = replaceView(sliceView(tokenView, actual.start, actual.end), /\\\|/g, () => '|');
                  if (view.text !== cell.text || !view.exact(0) || !view.exact(view.text.length)) return null;
                  return { text: cell.text, start: view.at(0), end: view.at(view.text.length), view, token: cell };
                }));
                if (cells.every(row => row.every(Boolean))) {
                  spans.get(token).readingTable = cells;
                  for (let r = 0; r < cells.length; r++) for (let c = 0; c < cells[r].length; c++) {
                    const cell = cells[r][c];
                    if (cell.synthetic) continue;
                    spans.set(cell.token, { ...cell, kind: 'cell', row: r, column: c, readingOnly: true,
                      owner: tokenOwner, root: false, inline: true });
                    locate(cell.token.tokens, cell.view, false, true, false, tokenOwner, true);
                  }
                } else this.warn('unverified reading table cell projection');
              } else this.warn('unverified reading table structure');
            }
          }
          const provedListRange = listOwned && aligned && !hiddenCopy;
          if (token.items) {
            // A deindented list view can own a nested quote only if the list
            // and every intervening item trace to the visible source.
            const verifiedList = token.type === 'list' && (topLevel
              ? exactBlock(tokenView, token.raw, end) && !hiddenCopy && (proved ? proved.start === at : aligned)
              : tokenView.exact(0) && tokenView.exact(end) && (verifiedQuote || provedListRange));
            locate(token.items, tokenView, false, false, opaqueChildren, tokenOwner, readingOnly, quoted, verifiedList);
          }
          if (!token.tokens || token.type === 'image') continue;
          let children = tokenView;
          let listChildrenOwned = false;
          let quotedChildren = quoted === null ? null : verifiedQuote;
          if (token.type === 'blockquote') {
            // The raw quote can also occur inside a consumed reference title.
            const quoteView = proved && containsFoldHeading(token) ? sliceView(view, proved.start, proved.end) : tokenView;
            const verified = childView(quoteView, token.text, 'quote');
            quotedChildren = !!verified && (proved
              ? exactBlock(quoteView, token.raw, end)
              : !hiddenCopy && (topLevel ? aligned : verifiedQuote || provedListRange));
            if (!quotedChildren && (quoted === null || (verified?.text ?? token.text).includes(']:'))) {
              quotedChildren = null;
            }
            children = verified || replaceView(tokenView, /^ {0,3}>[ \t]?/gm, () => '');
          } else if (token.type === 'list_item') {
            let text = token.text;
            // Task rendering removes the checkbox from text but retains it in
            // the child block's raw input. It is real source, not a new token.
            const raw = token.tokens.find(child => child.type !== 'checkbox' && child.type !== 'space')?.raw;
            const checkbox = token.task && raw && /^\[[ xX]\][ \t]+/.exec(raw)?.[0];
            if (checkbox && raw.startsWith(checkbox + text.split('\n')[0])) text = checkbox + text;
            children = childView(tokenView, text, 'list', token.task);
            listChildrenOwned = !!children && provedListRange;
          } else if (['strong', 'em', 'del'].includes(token.type)) {
            const width = token.type === 'em' ? 1 : 2;
            children = sliceView(tokenView, width, token.raw.length - width);
          } else if (token.type === 'link' && token.raw[0] === '[') {
            let depth = 1, close = 1;
            for (; close < token.raw.length; close++) {
              if (token.raw[close] === '\\') { close++; continue; }
              if (token.raw[close] === '[') depth++;
              if (token.raw[close] === ']' && --depth === 0) break;
            }
            children = replaceView(sliceView(tokenView, 1, close), /\\([[\]])/g, (match, char) => char);
          } else if (token.type === 'link' && token.raw.startsWith('<') && token.raw.endsWith('>')) {
            children = sliceView(tokenView, 1, token.raw.length - 1);
          }
          if (!readingOnly && children?.omissions) this.captureGaps.push(...children.omissions);
          if (!readingOnly && children && ['strong', 'em', 'del', 'link'].includes(token.type)) {
            captureBody(spans.get(token), children);
          }
          if (children) locate(token.tokens, children, false,
            inline || !['list_item', 'blockquote'].includes(token.type), opaqueChildren, tokenOwner, readingOnly,
            quotedChildren, listChildrenOwned);
          else this.warn('unverified ' + token.type + ' prefix removal');
        }
      };
      const hooks = new marked.Hooks();
      hooks.processAllTokens = tokens => {
        readingRoots = finishReadingRoot?.(tokens);
        skippedReading = readingRoots?.skipped.map(({ start, end }) => ({ start: rootView.at(start), end: rootView.at(end) }));
        this.captureGaps = [];
        locate(tokens, rootView, true);
        return tokens;
      };
      const renderer = new marked.Renderer();
      for (const name of ['heading', 'paragraph', 'code', 'list', 'listitem', 'blockquote',
        'table', 'tablecell', 'html', 'hr', 'image', 'strong', 'em', 'del', 'link']) {
        const render = renderer[name];
        renderer[name] = function (token) {
          let html = render.call(this, token);
          const descriptor = spans.get(token);
          if (!descriptor || descriptor.opaque) return html;
          if (descriptor.root && name === 'html') descriptor.html = html;
          if (name === 'table') {
            let row = 0;
            html = html.replace(/<tr>/g, tag => {
              const span = descriptor.rows[row++];
              return span ? source.mark(tag, { ...span, kind: 'row', lines: [], owner: descriptor.owner }) : tag;
            });
          }
          const special = /^(MERMAID_BLOCK_|RAWHTML_BLOCK_)[A-Za-z0-9_]+$/.exec(token.text?.trim() || '');
          if (special) return html;
          return source.mark(html, descriptor);
        };
      }
      for (const name of ['text', 'codespan']) {
        const render = renderer[name];
        renderer[name] = function (token) {
          const html = render.call(this, token), descriptor = spans.get(token);
          if (!descriptor || descriptor.opaque || token.tokens?.length || !html ||
              /(?:MERMAID_BLOCK_|RAWHTML_BLOCK_)[A-Za-z0-9_]+/.test(token.raw)) return html;
          let view = descriptor.view;
          if (token.type === 'escape') view = replaceView(view, /^\\([\s\S])$/, (match, char) => char);
          if (name === 'codespan') {
            view = codeBody(token, view);
            const body = source.mark(`<span>${html.slice(6, -7)}</span>`,
              { ...descriptor, kind: 'text', view, temporary: true });
            return source.mark(`<code>${body}</code>`, descriptor);
          }
          return source.mark(name === 'text' ? `<span>${html}</span>` : html,
            { ...descriptor, kind: 'text', view, temporary: name === 'text' });
        };
      }
      const source = this;
      const annotate = (kind, span, html, token) => {
        const table = spans.get(token);
        if (!table || table.opaque) return html;
        if (kind === 'table' || kind === 'literal') return source.mark(html, table);
        const view = sliceView(table.view, span.start, span.end);
        const descriptor = { start: view.at(0), end: view.at(view.text.length), view,
          kind, lines: [], owner: table.owner, root: false };
        if (kind === 'code' && readingEnabled) {
          descriptor.readingCode = { display: view.text,
            runs: view.text ? [{ from: 0, display: view.text, view, kind: 'code' }] : [] };
        }
        return source.mark(html, descriptor);
      };
      this.renderMapping = coarseHtml => {
        this.coarseHtml = coarseHtml;
        this.descriptors = [];
        const parser = window.MarkalooTableMarked.create(marked, { annotate });
        // Only literal HTML and reference definitions need the extra provenance.
        finishReadingRoot = ((readingEnabled && (rootView.text.includes(']:') || /<p>/i.test(rootView.text))) ||
          /<h[1-6](?=[\s>])/i.test(rootView.text)) ?
          observeReadingRoots(parser, rootView.text) : null;
        quotedBlocks = rootView.text.includes(']:') ? observeQuotedBlocks(parser) : null;
        return parser.parse(this.text, { renderer, hooks, ...(finishReadingRoot ? { silent: false } : {}) });
      };
      const captureLinks = window.markaloo?.wysiwygPocEnabled ? new marked.Hooks() : undefined;
      if (captureLinks) captureLinks.processAllTokens = tokens => {
        this.visualTableLinks = tokens.links;
        return tokens;
      };
      const html = window.MarkalooTableMarked.create(marked).parse(this.text, captureLinks ? { hooks: captureLinks } : undefined);
      try {
        this.mappingHtml = this.renderMapping(false);
      } catch (error) {
        this.warn('metadata render failed: ' + error.message);
        this.mappingHtml = null;
      }
      this.restorations = [];
      return html;
    }
    restoreMapping(html, { blocks, kind, replacements, unwrap }) {
      return blocks.restore(html, (code, index) => {
        const descriptor = this.specials[kind][index], replacement = replacements[index];
        return descriptor ? this.mark(replacement, { ...descriptor, kind, lines: [], root: true, owner: {} }) : replacement;
      }, unwrap);
    }
    restore(blocks, kind, html, build, unwrap) {
      const replacements = [];
      const output = blocks.restore(html, (code, index) => {
        const replacement = build(code);
        replacements[index] = replacement;
        return replacement;
      }, unwrap);
      const restoration = { blocks, kind, replacements, unwrap };
      this.restorations.push(restoration);
      if (this.mappingHtml !== null) {
        try {
          this.mappingHtml = this.restoreMapping(this.mappingHtml, restoration);
        } catch (error) {
          this.warn('metadata replacement failed: ' + error.message);
          this.mappingHtml = null;
        }
      }
      return output;
    }
    detach(root, sanitize) {
      this.foldHtmlSpans = new WeakMap();
      if (this.mappingHtml === null) return new WeakMap();
      try {
        return this.verifyMapping(root, sanitize);
      } catch (error) {
        this.textSpecs = new WeakMap();
        this.readingTextSpecs = new WeakMap();
        this.warn('metadata verification failed: ' + error.message);
        return new WeakMap();
      }
    }
    verifyMapping(root, sanitize) {
      const read = html => {
        const template = document.createElement('template');
        const copy = document.createElement('div');
        template.content.append(copy);
        copy.innerHTML = sanitize(html);
        this.textSpecs = new WeakMap();
        this.readingTextSpecs = new WeakMap();
        this.invalidAnnotations = false;
        const foldHtmlSpans = new WeakMap();
        const bindings = this.detachAnnotations(copy, new Set(), sanitize, foldHtmlSpans);
        copy.normalize();
        return { copy, bindings, foldHtmlSpans, valid: !this.invalidAnnotations };
      };
      const equal = (a, b) => {
        if (!a.isEqualNode(b)) return false;
        const left = a.querySelectorAll('template'), right = b.querySelectorAll('template');
        return [...left].every((node, i) => equal(node.content, right[i].content));
      };
      let metadata = read(this.mappingHtml);
      let verified = metadata.valid && equal(root, metadata.copy);
      if (!verified) {
        // Foreign/raw-text HTML can parse an inserted span as authored content.
        // Keep those token subtrees opaque in the metadata copy, not in the UI.
        this.mappingHtml = this.renderMapping(true);
        for (const restoration of this.restorations) {
          this.mappingHtml = this.restoreMapping(this.mappingHtml, restoration);
        }
        metadata = read(this.mappingHtml);
        verified = metadata.valid && equal(root, metadata.copy);
      }
      const bindings = new WeakMap(), specs = this.textSpecs, readingSpecs = this.readingTextSpecs;
      this.textSpecs = new WeakMap();
      this.readingTextSpecs = new WeakMap();
      if (!verified) {
        this.warn('unverified authored HTML structure');
        return bindings;
      }
      const actual = [root, ...root.querySelectorAll('*')];
      const copies = [metadata.copy, ...metadata.copy.querySelectorAll('*')];
      for (let i = 0; i < actual.length; i++) {
        const descriptor = metadata.bindings.get(copies[i]);
        if (descriptor) bindings.set(actual[i], descriptor);
        const foldHtml = metadata.foldHtmlSpans.get(copies[i]);
        if (foldHtml) this.foldHtmlSpans.set(actual[i], foldHtml);
        const text = specs.get(copies[i]);
        if (text) this.textSpecs.set(actual[i], text);
        const reading = readingSpecs.get(copies[i]);
        if (reading) this.readingTextSpecs.set(actual[i], reading);
      }
      return bindings;
    }
    detachAnnotations(root, consumed, sanitize, foldHtmlSpans = new WeakMap()) {
      const bindings = new WeakMap();
      const runs = [], codeRuns = [], readingOnlyRoots = [];
      const certifiedReading = new Set();
      for (const node of root.querySelectorAll(`[${this.attribute}]`)) {
        const value = node.getAttribute(this.attribute);
        if (!value.startsWith(this.nonce + ':')) continue;
        const index = Number(value.slice(this.nonce.length + 1));
        const descriptor = this.descriptors[index];
        if (!Number.isSafeInteger(index) || !descriptor || consumed.has(index)) {
          this.invalidAnnotations = true;
          continue;
        }
        consumed.add(index);
        node.removeAttribute(this.attribute);
        if (descriptor.kind !== 'text') {
          if (descriptor.root && descriptor.kind === 'html') {
            const expected = document.createElement('template');
            expected.innerHTML = sanitize(descriptor.html);
            const nodes = [...expected.content.childNodes].filter(child =>
              child.nodeType !== Node.TEXT_NODE || child.data.trim());
            const foldRoots = nodes.length === 1 && /^H[1-6]$/.test(nodes[0].tagName) || nodes.length > 1;
            if (foldRoots && descriptor.foldHtmlView && node.parentNode === root) {
              const siblings = [];
              let sibling = node;
              for (const expectedNode of nodes) {
                if (!sibling?.isEqualNode(expectedNode)) break;
                siblings.push(sibling);
                sibling = sibling.nextSibling;
                while (sibling?.nodeType === Node.TEXT_NODE && !sibling.data.trim()) sibling = sibling.nextSibling;
              }
              // Use the same tag edges for single and adjacent headings.
              // This receipt does not admit a reading stop or editor mapping.
              if (siblings.length === nodes.length && siblings.some(sibling => /^H[1-6]$/.test(sibling.tagName))) {
                const ranges = authoredHeadingRoots(descriptor.foldHtmlView, this.source, nodes, sanitize, this.attribute);
                siblings.forEach((sibling, i) => {
                  if (ranges[i] && /^H[1-6]$/.test(sibling.tagName)) foldHtmlSpans.set(sibling, ranges[i]);
                });
              }
            }
            if (nodes.length !== 1 || !node.isEqualNode(nodes[0])) {
              this.warn('opaque multi-root HTML block');
              continue;
            }
            const view = descriptor.readingHtmlParagraph;
            if (view && node.parentNode === root && node.tagName === 'P' && node.childNodes.length === 1 &&
                node.firstChild.nodeType === Node.TEXT_NODE && node.firstChild.data === view.text) {
              this.readingTextSpecs.set(node, { text: view.text, runs: [{ from: 0, display: view.text, view }] });
              certifiedReading.add(node);
            }
          }
          bindings.set(node, descriptor);
          if (descriptor.readingOnly === 'root') readingOnlyRoots.push(node);
          if (descriptor.readingCode) codeRuns.push({ node, descriptor });
          continue;
        }
        let block = node;
        while (block.parentNode !== root) block = block.parentNode;
        runs.push({ node, block, descriptor, display: node.textContent });
      }
      const owners = new Map();
      for (const node of root.querySelectorAll('*')) {
        const descriptor = bindings.get(node);
        if (descriptor?.root) owners.set(descriptor.owner, node);
      }
      const positions = new Map();
      const leaves = new WeakMap(runs.map(run => [run.node, run.descriptor]));
      for (const node of root.querySelectorAll('*')) {
        const descriptor = bindings.get(node) || leaves.get(node);
        if (descriptor && !descriptor.root && !owners.get(descriptor.owner)?.contains(node)) {
          this.invalidAnnotations = true;
        }
        if (descriptor && ['text', 'image', 'mermaid', 'raw'].includes(descriptor.kind)) {
          const previous = positions.get(descriptor.owner) ?? -1;
          if (descriptor.start < previous) this.invalidAnnotations = true;
          positions.set(descriptor.owner, descriptor.start);
        }
      }
      const blocks = new Map(), editingBlocks = new Set();
      for (const run of runs) {
        if (!blocks.has(run.block)) {
          const content = textNodes(run.block);
          blocks.set(run.block, { positions: new Map(content.nodes.map(entry => [entry.node, entry.start])), text: content.text });
          if (readingEnabled) this.readingTextSpecs.set(run.block, { text: content.text, runs: [] });
        }
        if (!run.descriptor.readingOnly && !editingBlocks.has(run.block)) {
          this.textSpecs.set(run.block, { text: blocks.get(run.block).text, runs: [] });
          editingBlocks.add(run.block);
        }
        const child = run.node.firstChild;
        const first = child?.nodeType === Node.TEXT_NODE ? child :
          document.createTreeWalker(run.node, NodeFilter.SHOW_TEXT).nextNode();
        const from = blocks.get(run.block).positions.get(first);
        let view = run.descriptor.view;
        if (view.text !== run.display && /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/i.test(view.text)) {
          const decoder = document.createElement('textarea');
          view = replaceView(view, /&(?:#\d+|#x[\da-f]+|[a-z][\da-z]+);/gi, match => {
            decoder.innerHTML = match;
            return decoder.value;
          });
        }
        if (from !== undefined && view.text === run.display) {
          if (!run.descriptor.readingOnly) this.textSpecs.get(run.block).runs.push({ from, display: run.display, view });
          if (readingEnabled) {
            const displacement = bindings.get(run.block)?.readingDisplacement;
            const rootReading = run.descriptor.readingOnly === 'root';
            if (displacement === undefined && run.descriptor.readingSpan !== null &&
                (!rootReading || owners.get(run.descriptor.owner) === run.block)) {
              this.readingTextSpecs.get(run.block).runs.push({
                from, display: run.display, view, ...(run.descriptor.readingOnly === true ? { kind: 'table' } : {}),
              });
              if (rootReading) certifiedReading.add(run.block);
            } else if (displacement && owners.get(run.descriptor.owner) === run.block &&
                view.at(0) >= displacement.start && view.at(view.text.length) <= displacement.end) {
              const readingView = { ...view, at: offset => view.at(offset) + displacement.shift };
              this.readingTextSpecs.get(run.block).runs.push({ from, display: run.display, view: readingView });
              certifiedReading.add(run.block);
            }
          }
        } else if (from !== undefined) {
          this.warn('unverified inline text transformation');
        }
        if (run.descriptor.temporary) run.node.replaceWith(...run.node.childNodes);
      }
      if (readingEnabled) {
        for (const { node, descriptor } of codeRuns) {
          const codes = node.querySelectorAll('code'), code = codes[0];
          if (node.tagName !== 'PRE' || codes.length !== 1 || code.parentNode !== node ||
              code.textContent !== descriptor.readingCode.display ||
              [...code.childNodes].some(child => child.nodeType !== Node.TEXT_NODE)) continue;
          let block = node;
          while (block.parentNode !== root) block = block.parentNode;
          const content = textNodes(block), codeContent = textNodes(code);
          const from = content.nodes.find(entry => entry.node === codeContent.nodes[0]?.node)?.start;
          if (from === undefined || (node !== block && bindings.get(block)?.readingDisplacement === null)) continue;
          const specs = this.readingTextSpecs.get(block) || { text: content.text, runs: [] };
          specs.runs.push(...descriptor.readingCode.runs.map(run => ({ ...run, from: from + run.from })));
          specs.runs.sort((a, b) => a.from - b.from);
          this.readingTextSpecs.set(block, specs);
          if (descriptor.readingSpan) certifiedReading.add(block);
        }
      }
      if (certifiedReading.size) {
        // A newly proved group must not invalidate unrelated history if a different
        // kind of block still has an older projection. Never fall back to a known wrong copy.
        let previousEnd = -1;
        const pending = [];
        const flush = nextStart => {
          for (const [node, group] of pending) {
            const last = group.at(-1), end = last.view.at(last.display.length);
            if (group[0].view.at(0) >= previousEnd && end <= nextStart) previousEnd = end;
            else this.readingTextSpecs.delete(node);
          }
          pending.length = 0;
        };
        for (const node of root.children) {
          const group = this.readingTextSpecs.get(node)?.runs;
          if (!group?.length) continue;
          if (certifiedReading.has(node)) pending.push([node, group]);
          else {
            flush(group[0].view.at(0));
            const last = group.at(-1);
            previousEnd = last.view.at(last.display.length);
          }
        }
        flush(Infinity);
      }
      // These annotations proved a reading run, not a binding for the renderer or editor.
      for (const node of readingOnlyRoots) bindings.delete(node);
      for (const template of root.querySelectorAll('template')) this.detachAnnotations(template.content, consumed, sanitize);
      return bindings;
    }
    adopt(fresh, adopted, bindings) {
      const table = bindings?.get(fresh);
      if (fresh.tagName === 'TABLE' && table?.kind === 'table' && table.root) {
        const target = fresh === adopted ? fresh :
          adopted.tagName === 'TABLE' ? adopted :
          adopted.classList.contains('table-container') ? adopted.querySelector(':scope > table') : null;
        const previous = target && tableReceipts.get(target);
        // Hash/LCS matching is a rendering optimization, not edit authority.
        if (target && (target === fresh || (previous?.canonical === fresh.innerHTML &&
            previous.presented === tablePresentation(target)))) {
          this.editableTables.set(target, { start: table.start, end: table.end,
            canonical: fresh.innerHTML });
        }
      }
      const nodes = [fresh, ...fresh.querySelectorAll('*')];
      const counts = new Map(), adoptedTags = new Map();
      for (const node of nodes) {
        const tag = node.tagName, ordinal = counts.get(tag) || 0;
        counts.set(tag, ordinal + 1);
        const descriptor = bindings.get(node);
        if (!descriptor) continue;
        let target = node;
        if (fresh !== adopted) {
          if (!adoptedTags.has(tag)) adoptedTags.set(tag,
            [...(adopted.tagName === tag ? [adopted] : []), ...adopted.querySelectorAll(tag)]);
          target = adoptedTags.get(tag)[ordinal];
        }
        if (target && !descriptor.readingOnly) {
          const editingDescriptor = { ...descriptor, element: target, block: adopted };
          if (readingEnabled) {
            delete editingDescriptor.readingCode;
            delete editingDescriptor.readingTable;
            delete editingDescriptor.readingSpan;
          }
          if (descriptor.captureBody) this.captureOwners.push(editingDescriptor);
          else this.bindings.push(editingDescriptor);
        }
        const bounds = readingBounds(descriptor);
        if (readingEnabled && bounds?.view &&
            (fresh === adopted || (node === fresh && fresh.isEqualNode(adopted))) &&
            bounds.view.exact(0) && bounds.view.exact(bounds.view.text.trimEnd().length)) {
          const owners = readingOwners.get(this) || [];
          owners.push({ element: fresh === adopted ? node : adopted, start: bounds.start, end: bounds.end,
            kind: descriptor.kind, tag: (fresh === adopted ? node : adopted).tagName, role: 'body' });
          readingOwners.set(this, owners);
        }
      }
      const specs = this.textSpecs.get(fresh);
      if (specs) {
        this.textGroups.push({ element: adopted, ...specs });
        const previous = textReceipts.get(adopted);
        if (fresh === adopted || fresh.isEqualNode(adopted) ||
            (fresh.tagName === adopted.tagName && previous?.canonical === fresh.outerHTML &&
             previous.presented === adopted.innerHTML)) {
          this.editableText.push({ element: adopted, canonical: fresh.outerHTML, ...specs });
        }
      }
      const reading = this.readingTextSpecs.get(fresh);
      if (readingEnabled && reading) {
        const bodies = readingBodies.get(this) || new Map();
        bodies.set(fresh, { fresh, adopted, specs: reading, tree: readingTree(fresh),
          bindings: nodes.map(node => ({ node, descriptor: bindings.get(node) })).filter(entry => entry.descriptor) });
        readingBodies.set(this, bodies);
      }
      if (readingEnabled && reading &&
          (fresh === adopted || fresh.isEqualNode(adopted))) {
        const groups = readingAdoptions.get(this) || [];
        groups.push({ element: adopted, ...reading, shape: readingShape(adopted), elements: readingElements(adopted) });
        readingAdoptions.set(this, groups);
      }
    }
  }

  function usable() {
    return active() && !frozen() && !pendingSource && committed &&
      committed.selection === identity();
  }
  // Reading publication is opt-in and independent of pending editor text.
  // Renderer lifecycle/revision binding and all restoration are still unwired.
  const readingLimits = { atom: 256, display: 128, context: 32, nested: 4 };
  function readingTree(root) {
    if (root.nodeType === Node.TEXT_NODE) return root.data;
    return { node: root, tag: root.tagName, attributes: [...root.attributes].map(attr => [attr.name, attr.value]).sort(),
      children: [...root.childNodes].map(readingTree) };
  }
  function readingHighlight(node) {
    const attributes = [...node.attributes];
    return node.tagName === 'SPAN' && attributes.length === 1 && attributes[0].name === 'class' &&
      /^(?:search-highlight(?: current)?|current search-highlight)$/.test(attributes[0].value);
  }
  function tablePresentation(table) {
    const selector = 'span.search-highlight';
    const editor = 'td[contenteditable],th[contenteditable],td[tabindex],th[tabindex]';
    if (!table.querySelector(selector) && !table.querySelector(editor)) return table.innerHTML;
    const copy = table.cloneNode(true);
    // Search wrappers are presentation only, including before deferred Prism runs.
    for (const span of copy.querySelectorAll(selector)) {
      if (readingHighlight(span)) span.replaceWith(...span.childNodes);
    }
    // Visual's caret and keyboard bindings are not authored table markup.
    for (const cell of copy.querySelectorAll(editor)) {
      if (cell.getAttribute('contenteditable') === 'true') cell.removeAttribute('contenteditable');
      if (cell.getAttribute('tabindex') === '0') cell.removeAttribute('tabindex');
    }
    return copy.innerHTML;
  }
  function readingElements(root, controls = new Set()) {
    return [root, ...root.querySelectorAll('*')].filter(node => {
      if (readingHighlight(node)) return false;
      for (let parent = node.parentElement; parent && parent !== root.parentElement; parent = parent.parentElement) {
        if (controls.has(parent)) return false;
      }
      return true;
    });
  }
  function sameReadingElements(elements, root, controls) {
    const current = readingElements(root, controls);
    return current.length === elements.length && current.every((node, index) => node === elements[index]);
  }
  const readingHtmlNamespace = 'http://www.w3.org/1999/xhtml';
  const readingAttributes = node => [...node.attributes].map(attr => [attr.name, attr.value]).sort();
  function readingShape(root, controls = new Set(), foreignAttributes) {
    const parts = [];
    let text = '';
    const flush = () => { if (text) { parts.push(text); text = ''; } };
    const visit = node => {
      if (node.nodeType === Node.TEXT_NODE) { text += node.data; return; }
      if (node.nodeType !== Node.ELEMENT_NODE) { flush(); parts.push(['other', node.nodeType]); return; }
      if (controls.has(node)) { flush(); parts.push(['control', node.tagName]); return; }
      const attributes = readingAttributes(node);
      if (foreignAttributes && node.namespaceURI !== readingHtmlNamespace) foreignAttributes.push([node, attributes]);
      const transparent = readingHighlight(node);
      if (!transparent) { flush(); parts.push(['open', node.tagName, attributes]); }
      for (const child of node.childNodes) visit(child);
      if (!transparent) { flush(); parts.push(['close']); }
    };
    visit(root); flush();
    return JSON.stringify(parts);
  }
  function readingContext() {
    if (!readingEnabled) return null;
    const value = presentation();
    const scalar = part => (typeof part === 'string' && part.length > 0 && part.length <= 128) ||
      (typeof part === 'number' && Number.isSafeInteger(part) && part >= 0);
    return value && scalar(value.owner) && scalar(value.revision)
      ? { owner: value.owner, revision: value.revision } : null;
  }
  function sameReadingContext(a, b) {
    return !!a && !!b && a.owner === b.owner && a.revision === b.revision;
  }
  function readingState(source) {
    if (!readingEnabled) return null;
    // Only external authority reads are caught. Their failure is an explicit API refusal.
    try {
      const context = readingContext();
      if (source === null) return { context };
      const selection = identity(), held = frozen(), key = readingSourceIdentity(source);
      return context && typeof key === 'string' && key.length > 0 && key.length <= 128
        ? { context, selection, frozen: held, key } : null;
    } catch {
      return null;
    }
  }
  function readingFailure(status, reason) { return Object.freeze({ status, reason }); }
  function bindReadingPresentation(source, context, associations) {
    const observation = typeof readingPublicationObservation === 'undefined' ? null : readingPublicationObservation;
    const observedAttempt = observation?.bindingOp || 0;
    const observedAdmission = observation?.admission ?? null;
    if (!(source instanceof Source)) return readingFailure('unavailable', 'presentation-unbound');
    const entered = readingEpoch, enteredBinding = bindingEpoch, state = readingState(source);
    if (!state || entered !== readingEpoch || enteredBinding !== bindingEpoch ||
        !sameReadingContext(context, state.context) || source.selection !== state.selection ||
        state.frozen || !Array.isArray(associations)) {
      return readingFailure('unavailable', 'presentation-unbound');
    }
    const ticket = ++bindingEpoch, proofs = readingBodies.get(source);
    readingFinal.delete(source);
    if (!proofs?.size || associations.length !== proofs.size) return readingFailure('unsupported', 'incomplete-body-associations');
    const registry = readingGroupRegistry();
    const { groups, owners, usedControls, imageControls, pseudos, translatedHeaders, translatedTables } = registry;
    for (const association of associations) {
      const failure = bindReadingGroup(proofs.get(association?.fresh), association, registry,
        observation, observedAttempt, observedAdmission);
      if (failure) return failure;
    }
    if (!orderedReadingGroups(groups)) return readingFailure('unsupported', 'final-text-order');
    // A callback can replace the binding without publishing. Check both generations after the last callback.
    const finalState = readingState(source);
    if (ticket !== bindingEpoch || entered !== readingEpoch || !finalState || finalState.frozen ||
        !sameReadingContext(state.context, finalState.context) || source.selection !== finalState.selection ||
        state.key !== finalState.key) {
      return readingFailure('unavailable', 'presentation-changed');
    }
    readingFinal.set(source, { groups, owners, context: state.context, key: state.key,
      controls: usedControls, controlParents: new Map([...usedControls].map(node => [node, node.parentElement])),
      imageControls,
      pseudos, translatedHeaders, translatedTables,
      shape: readingShape(preview, usedControls), elements: readingElements(preview, usedControls) });
    return Object.freeze({ status: 'bound' });
  }
  function readingGroupRegistry() {
    return { groups: [], owners: [], usedBodies: new Set(), usedFresh: new Set(), usedWrappers: new Set(),
      usedControls: new Set(), usedSections: new Set(), imageControls: new Map(), pseudos: new Map(),
      translatedHeaders: new Set(), translatedTables: new Set() };
  }
  function bindReadingGroup(proof, association, registry, observation = null, observedAttempt = 0, observedAdmission = null) {
    const { groups, owners, usedBodies, usedFresh, usedWrappers, usedControls, usedSections,
      imageControls, pseudos, translatedHeaders, translatedTables } = registry;
    const body = association?.body;
    {
      if (!proof || usedFresh.has(proof.fresh) || !(body instanceof Element) || !body.isConnected ||
          !preview.contains(body) || usedBodies.has(body) || !Array.isArray(association.owners) ||
          (association.sections !== undefined && !Array.isArray(association.sections)) ||
          (association.images !== undefined && !Array.isArray(association.images))) {
        return readingFailure('unsupported', 'unverified-body-association');
      }
      usedFresh.add(proof.fresh); usedBodies.add(body);
      const targets = new Map(), codeBodies = new Map(), tableBodies = new Set(), controls = new Set(), ownerPairs = new Map(), wrappers = new Map();
      const sections = new Map(), images = new Map(), tableDecorations = new Set();
      for (const pair of association.sections || []) {
        const tree = findReadingTree(proof.tree, pair?.fresh), section = pair?.section;
        if (!tree || !/^H[1-6]$/.test(tree.tag) || sections.has(pair.fresh) ||
            !(pair.header instanceof Element) || !body.contains(pair.header) ||
            !(section instanceof Element) || !section.isConnected || !preview.contains(section) ||
            usedSections.has(section) || pair.header.nextElementSibling !== section ||
            JSON.stringify([...section.attributes].map(attr => [attr.name, attr.value]).sort()) !== pair.attributes) {
          return readingFailure('unsupported', 'unverified-producer-section');
        }
        sections.set(pair.fresh, pair.header);
        usedSections.add(section);
      }
      for (const pair of association.images || []) {
        const tree = findReadingTree(proof.tree, pair?.fresh), image = pair?.body;
        const wrapper = pair?.wrapper, control = pair?.control;
        if (!tree || tree.tag !== 'IMG' || images.has(pair.fresh) ||
            !(image instanceof Element) || image.tagName !== 'IMG' || !body.contains(image) ||
            !(wrapper instanceof Element) || wrapper.tagName !== 'DIV' || !body.contains(wrapper) ||
            usedWrappers.has(wrapper) || image.parentElement !== wrapper ||
            !(control instanceof Element) || control.tagName !== 'BUTTON' ||
            usedControls.has(control) || control.parentElement !== wrapper ||
            wrapper.childNodes.length !== 2 || wrapper.childNodes[0] !== image || wrapper.childNodes[1] !== control ||
            JSON.stringify([...wrapper.attributes].map(attr => [attr.name, attr.value]).sort()) !== pair.attributes ||
            typeof pair.controlMarkup !== 'string' || control.outerHTML !== pair.controlMarkup) {
          return readingFailure('unsupported', 'unverified-image-container');
        }
        images.set(pair.fresh, image);
        wrappers.set(wrapper, image); usedWrappers.add(wrapper);
        controls.add(control); usedControls.add(control);
        imageControls.set(control, pair.controlMarkup);
      }
      const authoredAttributes = new Map();
      for (const change of association.attributes || []) {
        if (!(change?.body instanceof Element) || !body.contains(change.body) ||
            !['id', 'class', 'style', 'tabindex'].includes(change.name) ||
            (change.value !== null && typeof change.value !== 'string') ||
            change.body.getAttribute(change.name) !== change.value) {
          return readingFailure('unsupported', 'unverified-producer-attribute');
        }
        let attributes = authoredAttributes.get(change.body);
        if (!attributes) authoredAttributes.set(change.body, attributes = new Set());
        if (attributes.has(change.name)) return readingFailure('unsupported', 'duplicate-producer-attribute');
        attributes.add(change.name);
      }
      for (const pseudo of association.pseudos || []) {
        if (!(pseudo?.body instanceof Element) || !body.contains(pseudo.body) ||
            !/^H[1-6]$/.test(pseudo.body.tagName) || pseudo.name !== '::before' ||
            getComputedStyle(pseudo.body, pseudo.name).content !== pseudo.content) {
          return readingFailure('unsupported', 'unverified-producer-pseudo');
        }
        pseudos.set(pseudo.body, pseudo.content);
      }
      for (const pair of association.owners) {
        const bound = proof.bindings.find(entry => entry.node === pair?.fresh);
        const descriptor = bound?.descriptor, target = pair?.body;
        if (!descriptor || (!descriptor.readingCode && !descriptor.readingTable) ||
            ownerPairs.has(pair.fresh) || !(target instanceof Element) || !body.contains(target) ||
            !Array.isArray(pair.controls) || !Array.isArray(pair.decorations)) {
          return readingFailure('unsupported', 'unverified-owner-association');
        }
        ownerPairs.set(pair.fresh, pair);
        for (const control of pair.controls) {
          if (!(control instanceof Element) ||
              (control.tagName !== 'BUTTON' && !(pair.overlay === control && control.tagName === 'DIV' &&
                textNodes(control).text === '')) || usedControls.has(control) ||
              (control.parentElement !== target && control.parentElement !== pair.wrapper)) {
            return readingFailure('unsupported', 'unverified-generated-control');
          }
          controls.add(control); usedControls.add(control);
        }
        if (pair.wrapper !== null) {
          const wrapper = pair.wrapper;
          if (!(wrapper instanceof Element) || !wrapper.isConnected || !preview.contains(wrapper) ||
              target.parentElement !== wrapper || usedWrappers.has(wrapper) || wrapper === body ||
              [...wrapper.childNodes].some(node => node !== target && !controls.has(node) &&
                (node.nodeType !== Node.TEXT_NODE || /\S/.test(node.data)))) {
            return readingFailure('unsupported', 'unverified-generated-container');
          }
          usedWrappers.add(wrapper);
          wrappers.set(wrapper, target);
          const bounds = readingBounds(descriptor);
          if (bounds) owners.push({ element: wrapper, start: bounds.start, end: bounds.end,
            kind: descriptor.kind, tag: wrapper.tagName, role: 'scroller' });
        }
        if (pair.breakout !== undefined && pair.breakout !== null) {
          if (!descriptor.readingTable || pair.breakout !== pair.wrapper) {
            return readingFailure('unsupported', 'unverified-table-breakout');
          }
          translatedTables.add(pair.wrapper);
        }
        if (descriptor.readingCode) {
          const code = pair.code, decorations = new Set(pair.decorations);
          if (!(code instanceof Element) || code.tagName !== 'CODE' || code.parentElement !== target ||
              textNodes(code).text !== descriptor.readingCode.display || decorations.size !== pair.decorations.length ||
              [...code.querySelectorAll('*')].some(node => !readingHighlight(node) &&
                (node.tagName !== 'SPAN' || !decorations.has(node))) ||
              [...decorations].some(node => node.tagName !== 'SPAN' || !code.contains(node))) {
            return readingFailure('unsupported', 'unverified-final-code');
          }
          const originalCode = proof.tree.node === bound.node ? proof.tree.children.find(child => typeof child !== 'string' && child.tag === 'CODE') :
            findReadingTree(proof.tree, bound.node)?.children.find(child => typeof child !== 'string' && child.tag === 'CODE');
          if (!originalCode) return readingFailure('unsupported', 'unverified-code-source-body');
          codeBodies.set(originalCode.node, { code, display: descriptor.readingCode.display });
        } else {
          if (pair.code !== null || new Set(pair.decorations).size !== pair.decorations.length ||
              pair.decorations.some(node => !(node instanceof Element) || node.tagName !== 'SPAN' ||
                !target.contains(node) || node.closest('table') !== target ||
                !node.closest('th code, td code'))) {
            return readingFailure('unsupported', 'unverified-table-decoration');
          }
          for (const node of pair.decorations) tableDecorations.add(node);
          tableBodies.add(target);
          if (pair.header !== undefined && pair.header !== null) {
            if (pair.header.tagName !== 'THEAD' || pair.header.parentElement !== target) {
              return readingFailure('unsupported', 'unverified-dynamic-table-header');
            }
            translatedHeaders.add(pair.header);
          }
        }
      }
      const parts = element => {
        const children = [];
        const append = node => {
          if (controls.has(node)) return;
          if (wrappers.has(node)) append(wrappers.get(node));
          else if (node.nodeType === Node.TEXT_NODE) {
            if (typeof children.at(-1) === 'string') children[children.length - 1] += node.data;
            else children.push(node.data);
          } else if (node.nodeType === Node.ELEMENT_NODE && (readingHighlight(node) || tableDecorations.has(node))) {
            for (const child of node.childNodes) append(child);
          } else children.push(node);
        };
        for (const child of element.childNodes) append(child);
        return children;
      };
      const match = (tree, element) => {
        if (!(element instanceof Element) || tree.tag !== element.tagName) return false;
        if (sections.has(tree.node) && sections.get(tree.node) !== element) return false;
        if (images.has(tree.node) && images.get(tree.node) !== element) return false;
        targets.set(tree.node, element);
        const code = codeBodies.get(tree.node);
        if (code) return element === code.code && textNodes(element).text === code.display;
        const paired = ownerPairs.get(tree.node);
        if (paired && paired.body !== element) return false;
        const attributes = [...element.attributes].map(attr => [attr.name, attr.value]).sort();
        // Renderer table sizing changes classes. Text/structure, not a class, proves the source association.
        const styled = paired || (/^(?:THEAD|TBODY|TFOOT|TR|TH|TD)$/.test(element.tagName) &&
          [...tableBodies].some(table => table.contains(element)));
        const changes = authoredAttributes.get(element);
        const keep = ([name]) => !(styled && name === 'class') && !changes?.has(name);
        const expectedAttributes = tree.attributes.filter(keep);
        const expectedAttributeValue = JSON.stringify(expectedAttributes);
        const actualAttributes = attributes.filter(keep);
        const actualAttributeValue = JSON.stringify(actualAttributes);
        if (expectedAttributeValue !== actualAttributeValue) {
          if (observation && observedAttempt && observation.active && observation.admission === observedAdmission &&
              observation.attemptAdmission === observedAdmission &&
              observation.attempt === observedAttempt && observation.bindingOp === observedAttempt) {
            if (expectedAttributeValue.length + actualAttributeValue.length > 2048) {
              observation.attrFailure = 'over-bound';
              observation.diagnosticInvalid = true;
            } else {
              const expectedStyle = expectedAttributes.find(([name]) => name === 'style');
              const expectedStyleValue = JSON.stringify(expectedStyle);
              const actualStyle = actualAttributes.find(([name]) => name === 'style');
              const other = pairs => JSON.stringify(pairs.filter(([name]) => name !== 'style'));
              const styleDiffers = expectedStyleValue !== JSON.stringify(actualStyle);
              observation.attrFailure = styleDiffers
                ? (other(expectedAttributes) !== other(actualAttributes) ? 'style-and-other' : 'style')
                : 'other';
              if (styleDiffers) {
                const tag = tree.tag;
                const category = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'LI',
                  'PRE', 'CODE', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'SPAN', 'A'].includes(tag)
                  ? tag : 'OTHER';
                const state = pair => !pair ? 'absent' : pair[1] === '' ? 'empty' : 'nonempty';
                // "mapped" records identity inequality, not reuse or association history.
                observation.attrPair = `${category}_${tree.node === element ? 'same' : 'mapped'}_${state(expectedStyle)}_${state(actualStyle)}`;
                if (tree.tag === 'TABLE') projectReadingMeasurement(element, observation, observedAdmission, observedAttempt);
              }
            }
          }
          return false;
        }
        const expected = [];
        for (const child of tree.children) {
          if (typeof child === 'string' && typeof expected.at(-1) === 'string') expected[expected.length - 1] += child;
          else expected.push(child);
        }
        const actual = parts(element);
        return expected.length === actual.length && expected.every((child, index) =>
          typeof child === 'string' ? child === actual[index] : match(child, actual[index]));
      };
      if (!match(proof.tree, body) || textNodes(body).text !== proof.specs.text ||
          proof.bindings.some(({ node, descriptor }) => (descriptor.readingCode || descriptor.readingTable) && !ownerPairs.has(node))) {
        return readingFailure('unsupported', 'final-body-does-not-match-source');
      }
      for (const { node, descriptor } of proof.bindings) {
        const target = targets.get(node), bounds = readingBounds(descriptor);
        if (target && bounds?.view && bounds.end > bounds.start && bounds.view.exact(0) &&
            bounds.view.exact(bounds.view.text.trimEnd().length)) {
          owners.push({ element: target, start: bounds.start, end: bounds.end,
            kind: descriptor.kind, tag: target.tagName, role: 'body' });
        }
      }
      groups.push({ element: body, ...proof.specs,
        shape: readingShape(body, usedControls), elements: readingElements(body, usedControls) });
    }
    return null;
  }
  function findReadingTree(tree, node) {
    if (typeof tree === 'string') return null;
    if (tree.node === node) return tree;
    for (const child of tree.children) {
      const found = findReadingTree(child, node);
      if (found) return found;
    }
    return null;
  }
  function orderedReadingGroups(groups) {
    const nodes = textNodes(preview).nodes, positions = new Map(nodes.map((entry, index) => [entry.node, index]));
    let previousNode = -1, previousSource = -1;
    for (const group of groups) {
      const content = textNodes(group.element), first = positions.get(content.nodes[0]?.node);
      if (first === undefined || first <= previousNode) return false;
      previousNode = positions.get(content.nodes[content.nodes.length - 1].node);
      let end = 0;
      for (const run of group.runs) {
        if (!Number.isSafeInteger(run.from) || run.from < end || !run.display.length ||
            content.text.slice(run.from, run.from + run.display.length) !== run.display ||
            run.view.text !== run.display || run.view.at(0) < previousSource) return false;
        end = run.from + run.display.length;
        previousSource = run.view.at(run.display.length);
      }
    }
    return true;
  }
  function publishTextSource(source, context) {
    if (source !== null && !(source instanceof Source)) return readingFailure('unavailable', 'presentation-unbound');
    const entered = readingEpoch, enteredBinding = bindingEpoch, state = readingState(source);
    if (!state || !sameReadingContext(context, state.context) || entered !== readingEpoch || enteredBinding !== bindingEpoch) {
      return readingFailure('unavailable', 'presentation-unbound');
    }
    if (source === null) {
      readingEpoch++;
      publishedText = null;
      return readingFailure('retired', 'explicit-retirement');
    }
    if (source.selection !== state.selection || !preview.isConnected || state.frozen) {
      return readingFailure('unavailable', 'presentation-unbound');
    }
    const epoch = ++readingEpoch;
    publishedText = null;
    const final = readingFinal.get(source);
    if (final && (!sameReadingContext(final.context, state.context) || final.key !== state.key)) return readingFailure('unavailable', 'stale-final-binding');
    if (final && (readingShape(preview, final.controls) !== final.shape ||
        !sameReadingElements(final.elements, preview, final.controls) ||
        [...final.imageControls].some(([node, markup]) => node.outerHTML !== markup))) {
      return readingFailure('unsupported', 'final-presentation-changed');
    }
    if (!final && Array.from(readingBodies.get(source)?.values() || []).some(proof => proof.bindings.some(({ descriptor }) =>
      descriptor.readingCode || descriptor.readingTable))) return readingFailure('unsupported', 'final-binding-required');
    const groups = (final?.groups || readingAdoptions.get(source))?.map(group => ({ ...group,
      runs: group.runs.map(run => ({ ...run, view: { text: run.view.text, at: run.view.at, exact: run.view.exact } })) }));
    if (!groups?.length || groups.some(group => !group.element.isConnected ||
        !preview.contains(group.element) || readingShape(group.element, final?.controls) !== group.shape ||
        !sameReadingElements(group.elements, group.element, final?.controls) ||
        textNodes(group.element).text !== group.text) || !orderedReadingGroups(groups)) {
      return readingFailure('unsupported', 'unverified-text-publication');
    }
    const finalState = readingState(source);
    if (epoch !== readingEpoch || enteredBinding !== bindingEpoch || !finalState || finalState.frozen ||
        !sameReadingContext(state.context, finalState.context) || source.selection !== finalState.selection ||
        state.key !== finalState.key) {
      return readingFailure('unavailable', 'presentation-changed');
    }
    const owners = (final?.owners || readingOwners.get(source) || []).map(owner => ({ ...owner }));
    publishedText = { source, groups, owners, context: state.context, epoch,
      controls: final?.controls || new Set(), controlParents: final?.controlParents || new Map(),
      imageControls: final?.imageControls || new Map(),
      pseudos: final?.pseudos || new Map(), translatedHeaders: final?.translatedHeaders || new Set(),
      translatedTables: final?.translatedTables || new Set(),
      shape: readingShape(preview, final?.controls), elements: readingElements(preview, final?.controls), key: state.key };
    return Object.freeze({ status: 'published', sourceKey: publishedText.key });
  }
  const editPublicationProofs = new WeakMap();
  function beginEditPublicationProof(sourceKey, admitted) {
    const publication = publishedText;
    const epoch = readingEpoch, binding = bindingEpoch, document = preview.ownerDocument;
    if (!publication || publication.key !== sourceKey || publication.source.source !== editor.value ||
        preview.namespaceURI !== readingHtmlNamespace || preview.getRootNode() !== document ||
        typeof MutationObserver.prototype.takeRecords !== 'function') return null;
    let foreign = null, dirty = false;
    const parents = new Map(), handle = Object.freeze({});
    for (let node = preview; node.parentNode; node = node.parentNode) parents.set(node.parentNode, node);
    const observer = new MutationObserver(invalidate);
    function invalidate(records) {
      dirty ||= records.some(record => {
        const child = parents.get(record.target);
        return !child || [...record.addedNodes, ...record.removedNodes].includes(child);
      });
    }
    function current() {
      invalidate(observer.takeRecords());
      return !dirty && admitted() && publishedText === publication && readingEpoch === epoch &&
        bindingEpoch === binding && editor.value === publication.source.source && preview.ownerDocument === document &&
        preview.isConnected && [...parents].every(([parent, node]) => node.parentNode === parent);
    }
    observer.observe(preview, { subtree: true, childList: true, characterData: true, attributes: true });
    for (const parent of parents.keys()) observer.observe(parent, { childList: true });
    editPublicationProofs.set(handle, {
      matches(value) {
        if (value !== publication || !current()) {
          dirty = true;
          return matchesReadingRoot(value);
        }
        if (foreign !== null) {
          // Blink can serialize changes to animated SVG attributes without a mutation record.
          const unchanged = foreign.every(([node, attributes]) => {
            const live = readingAttributes(node);
            return live.length === attributes.length && live.every(([name, value], i) =>
              name === attributes[i][0] && value === attributes[i][1]);
          });
          if (unchanged && current()) return true;
          dirty = true;
          return matchesReadingRoot(value);
        }
        // Seal the foreign attributes from the verification itself, not a second walk.
        const snapshot = [];
        if (!matchesReadingRoot(value, snapshot)) return false;
        if (current()) foreign = snapshot;
        return true;
      },
      close() { observer.disconnect(); },
    });
    return handle;
  }
  function endEditPublicationProof(handle) {
    editPublicationProofs.get(handle)?.close();
    editPublicationProofs.delete(handle);
  }
  function matchesReadingRoot(publication, foreignAttributes) {
    return readingShape(preview, publication.controls, foreignAttributes) === publication.shape &&
      sameReadingElements(publication.elements, preview, publication.controls);
  }
  function currentReadingPublication(expected, handle) {
    const publication = publishedText, entered = readingEpoch, enteredBinding = bindingEpoch;
    if (!publication) return null;
    const state = readingState(publication.source);
    const proof = editPublicationProofs.get(handle);
    if (publication !== publishedText || entered !== readingEpoch || enteredBinding !== bindingEpoch) return null;
    if (!state || state.frozen || state.key !== publication.key ||
        publication.source.selection !== state.selection || !preview.isConnected ||
        !sameReadingContext(publication.context, state.context) ||
        !(proof ? proof.matches(publication) : matchesReadingRoot(publication)) ||
        [...publication.controlParents].some(([node, parent]) => !node.isConnected || node.parentElement !== parent) ||
        [...publication.imageControls].some(([node, markup]) => node.outerHTML !== markup) ||
        publication.owners.some(owner => !owner.element.isConnected || !preview.contains(owner.element) || owner.element.tagName !== owner.tag) ||
        publication.groups.some(group => !group.element.isConnected || !preview.contains(group.element) ||
          readingShape(group.element, publication.controls) !== group.shape || textNodes(group.element).text !== group.text)) {
      if (publishedText === publication && entered === readingEpoch && enteredBinding === bindingEpoch) publishedText = null;
      return null;
    }
    return publication === publishedText && entered === readingEpoch && enteredBinding === bindingEpoch &&
      (expected === undefined || sameReadingContext(state.context, expected)) ? publication : null;
  }
  function splitsReadingScalar(text, offset) {
    return /[\uD800-\uDBFF]/.test(text[offset - 1] || '') && /[\uDC00-\uDFFF]/.test(text[offset] || '');
  }
  function readingContextText(text, start, end) {
    let before = Math.max(0, start - readingLimits.context), after = Math.min(text.length, end + readingLimits.context);
    if (splitsReadingScalar(text, before)) before++;
    if (splitsReadingScalar(text, after)) after--;
    return { before: text.slice(before, start), after: text.slice(end, after) };
  }
  function readingAtom(publication, group, run, index) {
    const view = run.view, text = publication.source.source;
    if (view.text !== run.display || index < 0 || index >= run.display.length) return null;
    let from = index, to = index + (run.display.codePointAt(index) > 0xFFFF ? 2 : 1);
    while (from > 0 && (!view.exact(from) || splitsReadingScalar(run.display, from))) from--;
    while (to < run.display.length && (!view.exact(to) || splitsReadingScalar(run.display, to))) to++;
    if (!view.exact(from) || !view.exact(to) || to - from > readingLimits.display) return null;
    const start = view.at(from), end = view.at(to);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start ||
        end > text.length || end - start > readingLimits.atom ||
        splitsReadingScalar(text, start) || splitsReadingScalar(text, end)) return null;
    return { group, run, from, to, start, end, atom: text.slice(start, end),
      display: run.display.slice(from, to), blockKind: group.element.tagName, runKind: run.kind || 'text' };
  }
  function readingRange(candidate) {
    const content = textNodes(candidate.group.element);
    if (content.text !== candidate.group.text) return null;
    const point = (position, end) => {
      for (const entry of content.nodes) {
        const stop = entry.start + entry.node.length;
        if (position >= entry.start && (position < stop || (end && position === stop))) {
          return { node: entry.node, offset: position - entry.start };
        }
      }
      return null;
    };
    const first = point(candidate.run.from + candidate.from, false);
    const last = point(candidate.run.from + candidate.to, true);
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first.node, first.offset); range.setEnd(last.node, last.offset);
    return range.toString() === candidate.display ? range : null;
  }
  function readingLayout(parent, scroller, publication, cache = new Map(), modePseudoBefore = null,
    allowOffscreenUnowned = false, translatedDiagram = null, exactScrollZoom = false) {
    if (cache.has(parent)) return cache.get(parent);
    if (!(scroller instanceof Element) || !scroller.isConnected ||
        (scroller !== preview && !scroller.contains(preview)) ||
        !/^(auto|scroll)$/.test(getComputedStyle(scroller).overflowY)) return null;
    const doc = preview.ownerDocument, view = doc?.defaultView;
    if (!view || doc !== document || view.frameElement || view.visualViewport?.scale !== 1) return null;
    const clip = { left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight };
    if (![clip.right, clip.bottom].every(value => Number.isFinite(value) && value > 0)) return null;
    const chain = [], nested = [], rounded = [];
    const ancestry = [];
    for (let node = parent; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none') {
        const hidden = { hidden: true };
        cache.set(parent, hidden);
        return hidden;
      }
      ancestry.push({ node, style });
    }
    // Computed visibility belongs to this text's parent; descendants may override an ancestor's hidden value.
    if (ancestry[0]?.style.visibility === 'hidden') {
      const hidden = { hidden: true };
      cache.set(parent, hidden);
      return hidden;
    }
    let reached = false, inFlow = true, unownedClip = null;
    for (const { node, style } of ancestry) {
      if (node === scroller) reached = true;
      if (['IFRAME', 'SVG', 'MATH', 'CANVAS', 'SCRIPT', 'STYLE', 'TEMPLATE'].includes(node.tagName) ||
          style.display === 'contents' || !['visible', 'hidden'].includes(style.visibility) || Number(style.opacity) !== 1 ||
          (style.transform !== 'none' && !((publication?.translatedHeaders.has(node) &&
            /^matrix\(1,\s*0,\s*0,\s*1,\s*0,\s*-?(?:\d+(?:\.\d+)?|\.\d+)\)$/.test(style.transform)) ||
            ((node === translatedDiagram || publication?.translatedTables.has(node)) &&
            /^matrix\(1,\s*0,\s*0,\s*1,\s*-(?:\d+(?:\.\d+)?|\.\d+),\s*0\)$/.test(style.transform)))) ||
          style.perspective !== 'none' || style.clipPath !== 'none' ||
          style.clip !== 'auto' || style.maskImage !== 'none' || /paint|strict|content/.test(style.contain) ||
          style.contentVisibility !== 'visible' || style.writingMode !== 'horizontal-tb' ||
          style.position === 'fixed' || style.position === 'sticky' ||
          (exactScrollZoom && [style.rotate, style.scale, style.translate, style.offsetPath].some(value => value !== 'none')) ||
          ['::before', '::after'].some(pseudo => {
            const content = getComputedStyle(node, pseudo).content;
            return !['none', 'normal', '""'].includes(content) &&
              !(pseudo === '::before' &&
                (publication?.pseudos.get(node) === content || modePseudoBefore?.(node) === content));
          })) return null;
      const box = node.getBoundingClientRect();
      const zoom = scale(node);
      if (!(zoom > 0) || ![zoom, box.left, box.top, box.width, box.height, node.scrollTop, node.scrollLeft].every(Number.isFinite)) return null;
      const xClip = /^(auto|scroll|hidden|clip)$/.test(style.overflowX);
      const yClip = /^(auto|scroll|hidden|clip)$/.test(style.overflowY);
      if ((!xClip && style.overflowX !== 'visible') || (!yClip && style.overflowY !== 'visible')) return null;
      const scrollsY = yClip && node.scrollHeight > node.clientHeight;
      const scrollsX = xClip && node.scrollWidth > node.clientWidth;
      const scrollableY = /^(auto|scroll)$/.test(style.overflowY);
      const scrollableX = /^(auto|scroll)$/.test(style.overflowX);
      // Rewrap can start or stop overflow without changing this source-backed owner.
      if (node !== scroller && !node.contains(scroller) && (scrollsY || scrollsX || scrollableY || scrollableX)) {
        if ((scrollsY && !/^(auto|scroll)$/.test(style.overflowY)) ||
            (scrollsX && !/^(auto|scroll)$/.test(style.overflowX))) return null;
        const owners = publication?.owners.filter(owner => owner.element === node) || [];
        if (owners.length === 0 && allowOffscreenUnowned) {
          // Defer this refusal until the active scrollport is known.
          if (unownedClip || !inFlow || !scrollsY || !(node.clientHeight > 0) || !(box.height > 0) ||
              !/^(block|inline-block|flow-root|flex|inline-flex|grid|inline-grid)$/.test(style.display)) return null;
          unownedClip = box;
        } else {
          if (owners.length !== 1 || nested.length >= readingLimits.nested) return null;
          const owner = owners[0];
          if (publication.owners.filter(other => other.start === owner.start && other.end === owner.end &&
              other.kind === owner.kind && other.tag === owner.tag && other.role === owner.role).length !== 1) return null;
          nested.push({ scroller: node, start: owner.start, end: owner.end, kind: owner.kind, tag: owner.tag, role: owner.role });
        }
      }
      if (allowOffscreenUnowned && (!/^(static|relative)$/.test(style.position) || style.cssFloat !== 'none')) inFlow = false;
      if (xClip || yClip) {
        const borders = [style.borderLeftWidth, style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth]
          .map(value => typeof value === 'string' && /^\d+(?:\.\d+)?px$/.test(value) ? parseFloat(value) * zoom : NaN);
        if (!borders.every(Number.isFinite)) return null;
        const radii = [style.borderTopLeftRadius, style.borderTopRightRadius,
          style.borderBottomRightRadius, style.borderBottomLeftRadius].map(value => {
          const parts = value.trim().split(/\s+/);
          if (parts.length > 2 || parts.some(part => !/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)?$/.test(part))) return null;
          return [parts[0], parts[1] || parts[0]].map((part, axis) =>
            parseFloat(part) * (part.endsWith('%') ? (axis ? box.height : box.width) / 100 : zoom));
        });
        if (radii.some(value => value === null)) return null;
        const factor = Math.min(1, box.width / Math.max(1, radii[0][0] + radii[1][0]),
          box.width / Math.max(1, radii[3][0] + radii[2][0]),
          box.height / Math.max(1, radii[0][1] + radii[3][1]),
          box.height / Math.max(1, radii[1][1] + radii[2][1]));
        radii.forEach(([x, y], index) => {
          const left = index === 0 || index === 3, top = index < 2;
          const borderX = borders[left ? 0 : 2], borderY = borders[top ? 1 : 3];
          const rx = Math.max(0, x * factor - borderX), ry = Math.max(0, y * factor - borderY);
          if (rx && ry) rounded.push({ x: left ? box.left + borderX + rx : box.right - borderX - rx,
            y: top ? box.top + borderY + ry : box.bottom - borderY - ry,
            rx, ry, left, top });
        });
      }
      if (xClip) {
        clip.left = Math.max(clip.left, box.left + node.clientLeft * zoom);
        clip.right = Math.min(clip.right, box.left + (node.clientLeft + node.clientWidth) * zoom);
      }
      if (yClip) {
        clip.top = Math.max(clip.top, box.top + node.clientTop * zoom);
        clip.bottom = Math.min(clip.bottom, box.top + (node.clientTop + node.clientHeight) * zoom);
      }
      chain.push([node, node.scrollTop, node.scrollLeft, box.left, box.top, box.width, box.height, zoom,
        node.clientWidth, node.clientHeight, node.scrollWidth, node.scrollHeight, node.clientLeft, node.clientTop]);
    }
    if (!reached) return null;
    if (unownedClip) {
      // The border box encloses the scrollport without rounding its edges.
      const [, , , , top, , height] = chain.find(row => row[0] === scroller);
      if (!(scroller.clientHeight > 0) || !(height > 0) ||
          !(unownedClip.bottom <= top || unownedClip.top >= top + height)) return null;
      const hidden = { hidden: true, offscreenUnowned: true };
      cache.set(parent, hidden);
      return hidden;
    }
    const layout = { clip, chain, nested, rounded };
    cache.set(parent, layout);
    return layout;
  }
  function readingRects(range) {
    const rects = [...range.getClientRects()];
    return rects.some(rect => ![rect.left, rect.right, rect.top, rect.bottom].every(Number.isFinite)) ? null :
      rects.filter(rect => rect.right > rect.left && rect.bottom > rect.top);
  }
  function readingIntersects(rect, clip, vertical = true) {
    return clip.right > clip.left && rect.left < clip.right && rect.right > clip.left &&
      (!vertical || (clip.bottom > clip.top && rect.top < clip.bottom && rect.bottom > clip.top));
  }
  function readingGeometry(range, scroller, requireVisible, publication, candidate, failure = null) {
    const refuse = (stage, details = null) => {
      if (failure) Object.assign(failure, { stage }, details);
      return null;
    };
    if (range.startContainer.parentElement !== range.endContainer.parentElement) return refuse('endpoint-parents');
    const layout = readingLayout(range.startContainer.parentElement, scroller, publication);
    if (!layout || layout.hidden) {
      refuse(layout ? 'hidden-layout' : 'unverifiable-layout');
      return layout;
    }
    const rects = readingRects(range);
    if (!rects) return refuse('nonfinite-fragments');
    // A transformed atom can span lines without an exact interior source boundary.
    // Do not choose one fragment by rectangle order.
    if (rects.length > 1) return refuse('multiple-fragments', { rectCount: rects.length });
    const fragment = rects[0];
    if (!fragment) {
      refuse('no-fragments', { rectCount: 0 });
      return { hidden: true };
    }
    const bounds = () => ({ rectCount: rects.length,
      fragment: Object.freeze({ left: fragment.left, right: fragment.right, top: fragment.top, bottom: fragment.bottom }),
      clip: Object.freeze({ ...layout.clip }) });
    if (requireVisible && !readingIntersects(fragment, layout.clip)) {
      refuse('outside-clip', failure ? bounds() : null);
      return { hidden: true };
    }
    // Text inside the padding clears the real corner arcs; clipped corner text
    // is refused rather than treated as if the rounded clip were rectangular.
    const clippedCorner = readingIntersects(fragment, layout.clip) && layout.rounded.find(corner => [fragment.left, fragment.right].some(x =>
      [fragment.top, fragment.bottom].some(y => (corner.left ? x < corner.x : x > corner.x) &&
        (corner.top ? y < corner.y : y > corner.y) &&
        ((x - corner.x) / corner.rx) ** 2 + ((y - corner.y) / corner.ry) ** 2 > 1)));
    if (clippedCorner) return refuse('rounded-corner', failure
      ? { ...bounds(), corner: Object.freeze({ ...clippedCorner }) } : null);
    if (layout.nested.some(owner => owner.start > candidate.start || owner.end < candidate.end)) {
      return refuse('outside-owner', { nestedCount: layout.nested.length });
    }
    const localTop = element => {
      const row = layout.chain.find(row => row[0] === element);
      return (fragment.top - row[4]) / row[7] - element.clientTop;
    };
    return { ...layout, fragment, nested: layout.nested.map(entry => ({ ...entry, top: localTop(entry.scroller) })),
      top: localTop(scroller) };
  }
  function firstVisibleReadingOffset(node, clip) {
    const range = document.createRange();
    const find = (from, to) => {
      range.setStart(node, from); range.setEnd(node, to);
      const rects = readingRects(range);
      if (!rects) return { unsupported: true };
      if (!rects.some(rect => readingIntersects(rect, clip))) return null;
      const width = node.data.codePointAt(from) > 0xFFFF ? 2 : 1;
      if (to - from === width) return { index: from, end: to, rect: rects.length === 1 ? rects[0] : null };
      let middle = (from + to) >>> 1;
      if (splitsReadingScalar(node.data, middle)) middle--;
      if (middle <= from) middle = from + width;
      if (middle >= to) return { unsupported: true };
      return find(from, middle) || find(middle, to);
    };
    return find(0, node.length);
  }
  function captureModeCharacter(node, { index, end, rect }, layout, scroller, modePseudoBefore) {
    if (!rect || layout.nested.length) return null;
    const [, , , , oldTop, , , oldScale] = layout.chain.find(row => row[0] === scroller);
    // Keep the offset in viewport pixels: the two scrollports can have different scales.
    const offset = rect.top - oldTop - scroller.clientTop * oldScale;
    if (!Number.isFinite(offset)) return null;
    const parent = node.parentElement, data = node.data;
    return target => {
      if (!node.isConnected || node.parentElement !== parent || node.data !== data || !preview.contains(node)) return null;
      const current = readingLayout(parent, target, null, undefined, modePseudoBefore);
      if (!current || current.hidden || !(target.clientHeight > 0)) return null;
      const range = document.createRange();
      range.setStart(node, index); range.setEnd(node, end);
      const rects = readingRects(range);
      if (rects?.length !== 1 || !readingIntersects(rects[0], current.clip, false)) return null;
      const [, , , , top, , , targetScale] = current.chain.find(row => row[0] === target);
      return (rects[0].top - top - target.clientTop * targetScale - offset) / targetScale;
    };
  }
  function readingReceipt(publication, candidate, range, scroller, geometry, alignment, exactEntry = false) {
    const nested = Object.freeze(geometry.nested.map((entry, index) =>
      Object.freeze({ scroller: entry.scroller, top: alignment.nested[index].top })));
    const receipt = Object.freeze({ range, scroller, alignment, nested });
    readingReceipts.set(receipt, { epoch: publication.epoch, candidate: {
      start: candidate.start, end: candidate.end, atom: candidate.atom, display: candidate.display,
      blockKind: candidate.blockKind, runKind: candidate.runKind,
    }, geometry, exactEntry });
    return receipt;
  }
  function captureVisibleText(scroller, onModeCharacter = null, modePseudoBefore = null) {
    lastReadingCaptureFailure = null;
    const entered = readingEpoch, enteredBinding = bindingEpoch;
    return scanVisibleText(scroller, currentReadingPublication(), onModeCharacter, modePseudoBefore, entered, enteredBinding);
  }
  function viewTableTextLayout(parent, clip, publication) {
    const table = parent.closest('table');
    const header = table && [...publication.translatedHeaders].find(node => node.parentElement === table);
    if (!header) return { clip, shift: 0 };
    const transform = getComputedStyle(header).transform;
    const translation = /^matrix\(1,\s*0,\s*0,\s*1,\s*0,\s*(\d+(?:\.\d+)?|\.\d+)\)$/.exec(transform);
    if (transform !== 'none' && !translation) return null;
    const offset = transform === 'none' ? 0 : Number(translation[1]);
    if (!offset) return { clip, shift: 0 };
    const box = header.getBoundingClientRect(), inside = header.contains(parent);
    const shift = inside ? offset * scale(header) : 0;
    if (![shift, box.left, box.right, box.top, box.bottom].every(Number.isFinite)) return null;
    // The pinned header covers body text and is itself not a reading stop.
    if (inside || readingIntersects(box, clip)) {
      clip = { ...clip, top: inside ? clip.bottom : Math.max(clip.top, box.bottom) };
    }
    return { clip, shift };
  }
  // Prove this body locally, without borrowing the Edit/Search publication.
  function viewBookmarkText(source, association, scroller, saved = null) {
    const state = readingState(source);
    if (!state || state.frozen || source.selection !== state.selection) return null;
    const proof = readingBodies.get(source)?.get(association.fresh);
    const registry = readingGroupRegistry();
    if (bindReadingGroup(proof, association, registry)) return null;
    const [group] = registry.groups;
    const publication = { ...registry, source, key: state.key };
    let candidate;
    if (saved) {
      // Exact offsets only. Never use the Edit path's context matching.
      const matches = readingCandidates(publication, { ...saved, sourceKey: state.key });
      if (matches.length !== 1) return null;
      [candidate] = matches;
    } else {
      const layouts = new Map();
      for (const { node, start } of textNodes(group.element).nodes) {
        const layout = readingLayout(node.parentElement, scroller, publication, layouts);
        if (!layout) return null;
        if (layout.hidden) continue;
        const table = viewTableTextLayout(node.parentElement, layout.clip, publication);
        if (!table) return null;
        if (table.clip.top >= table.clip.bottom) continue;
        const visible = firstVisibleReadingOffset(node, table.clip);
        if (!visible) continue;
        if (visible.unsupported) return null;
        const position = start + visible.index;
        const run = group.runs.find(run => position >= run.from && position < run.from + run.display.length);
        candidate = run && readingAtom(publication, group, run, position - run.from);
        if (!candidate) return null;
        break;
      }
      if (!candidate) {
        // Only text containers/decorations can prove empty padding. A body
        // containing other content (e.g. a rule or SVG) may still be painted.
        if ([group.element, ...group.element.querySelectorAll('*')].some(node =>
          !registry.usedControls.has(node) &&
          !/^(?:P|H[1-6]|BLOCKQUOTE|UL|OL|LI|PRE|CODE|TABLE|THEAD|TBODY|TFOOT|TR|TH|TD|SPAN|A|EM|STRONG|DEL|BR)$/.test(node.tagName))) return null;
        return { empty: true };
      }
    }
    if (!candidate) return null;
    const range = readingRange(candidate);
    const geometry = range && readingGeometry(range, scroller, !saved, publication, candidate);
    if (!geometry || geometry.hidden) return null;
    const { start, end, atom, display, blockKind, runKind } = candidate;
    const { fragment, clip, top, nested } = geometry;
    const table = viewTableTextLayout(range.startContainer.parentElement, clip, publication);
    if (!table) return null;
    const naturalTop = (element, measured) => measured - table.shift / geometry.chain.find(row => row[0] === element)[7];
    const current = readingState(source);
    if (!current || current.frozen || current.key !== state.key ||
        current.selection !== state.selection || !sameReadingContext(current.context, state.context)) return null;
    return { value: { start, end, atom, display, blockKind, runKind }, node: group.element,
      first: range.startContainer, last: range.endContainer, fragment, clip, visibleClip: table.clip,
      shift: table.shift, top, naturalTop: naturalTop(scroller, top),
      nested: nested.map(owner => ({ ...owner, naturalTop: naturalTop(owner.scroller, owner.top) })) };
  }
  function viewBookmarkDiagram(element, scroller, saved = null, artwork = null) {
    // The renderer-owned breakout wrapper can translate horizontally, never vertically.
    const restoringArtwork = !!(saved && artwork);
    const exactScrollZoom = restoringArtwork && scroller === preview;
    const layout = readingLayout(element, scroller, null, new Map(), null, false, element, restoringArtwork);
    if (!layout || layout.hidden) return null;
    const { clip, nested } = layout;
    const fragment = (artwork || element).getBoundingClientRect();
    if (!(fragment.width > 0) || !(fragment.height > 0) ||
        ![fragment.left, fragment.right, fragment.top, fragment.bottom].every(Number.isFinite)) return null;
    // The wrapper's padding can still be visible above the next source block.
    if (artwork && !saved && (fragment.bottom <= clip.top || fragment.top >= clip.bottom)) return { empty: true };
    if (artwork) {
      const pre = artwork.parentElement, style = getComputedStyle(pre);
      const bounds = pre.getBoundingClientRect(), zoom = scale(pre);
      // The PRE can clip the drawing even when its outer wrapper is visible.
      for (const [axis, from, to, border, size] of [
        ['overflowX', 'left', 'right', 'clientLeft', 'clientWidth'],
        ['overflowY', 'top', 'bottom', 'clientTop', 'clientHeight'],
      ]) {
        if (style[axis] === 'visible') continue;
        const start = bounds[from] + pre[border] * zoom, end = start + pre[size] * zoom;
        if (!Number.isFinite(start) || !(end > start)) return null;
        clip[from] = Math.max(clip[from], start);
        clip[to] = Math.min(clip[to], end);
      }
    }
    if (!saved && !readingIntersects(fragment, clip)) return null;
    // Center the witness within the first two viewport pixels of the visible
    // slice. Mode switches use SVG artwork; Reader history uses the wrapper.
    const begin = Math.max(fragment.top, clip.top), end = Math.min(fragment.bottom, clip.bottom);
    const fraction = saved ? saved.fraction : (begin + Math.min(1, (end - begin) / 2) - fragment.top) / fragment.height;
    const [, , , , portTop, , , layoutZoom] = layout.chain.find(row => row[0] === scroller);
    // Rounded box heights can drift over a long scroll. Use the pane's
    // effective CSS zoom for the saved point's translation, not its clip.
    const zoom = exactScrollZoom ? scroller.currentCSSZoom : layoutZoom;
    if (!Number.isFinite(zoom) || zoom <= 0) return null;
    const point = fragment.top + fragment.height * fraction;
    return { fraction, node: artwork || element, fragment, clip, point, nested,
      top: (point - portTop) / zoom - scroller.clientTop,
      ...(exactScrollZoom ? { scrollScale: zoom } : {}) };
  }
  function offscreenMermaidText(parent, scroller, clips) {
    const svg = parent.closest('svg');
    if (!svg || !ownsMermaidSvg(svg)) return false;
    if (!clips.has(svg)) clips.set(svg, mermaidClipAboveViewport(svg, scroller));
    if (!clips.get(svg)) return false;
    // A top-layer element can paint outside its DOM ancestors' clips.
    for (let node = parent; node !== svg; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overlay !== 'none' ||
          (node.namespaceURI === 'http://www.w3.org/1999/xhtml' &&
            !/^(static|relative)$/.test(style.position))) return false;
    }
    return true;
  }
  function mermaidClipAboveViewport(svg, scroller) {
    const view = preview.ownerDocument.defaultView;
    if (preview.ownerDocument !== document || !view || view.frameElement || view.visualViewport?.scale !== 1 ||
        !scroller?.isConnected || !scroller.contains(svg) || !preview.contains(svg) ||
        !scroller.contains(preview) || !/^(auto|scroll)$/.test(getComputedStyle(scroller).overflowY)) return false;
    const clip = getComputedStyle(svg);
    // The PRE and breakout wrapper can overflow. Only the SVG viewport clips the labels.
    if (clip.overflowX !== 'hidden' || clip.overflowY !== 'hidden' ||
        !['0px', 'content-box'].includes(clip.overflowClipMargin)) return false;
    let reachedScroller = false;
    for (let node = svg; node; node = node.parentElement) {
      const style = node === svg ? clip : getComputedStyle(node);
      if (node === scroller) reachedScroller = true;
      if ((!reachedScroller && !/^(static|relative)$/.test(style.position)) ||
          style.overlay !== 'none' || style.filter !== 'none' || style.backdropFilter !== 'none' ||
          style.webkitBoxReflect !== 'none' || style.offsetPath !== 'none' || style.perspective !== 'none' ||
          style.transformStyle !== 'flat' || style.translate !== 'none' || style.rotate !== 'none' ||
          style.scale !== 'none' ||
          (style.transform !== 'none' && (node === svg ||
            !/^matrix\(1,\s*0,\s*0,\s*1,\s*-?(?:\d+(?:\.\d+)?|\.\d+),\s*0\)$/.test(style.transform)))) return false;
    }
    // Both border boxes are in viewport pixels, including live zoom and breakout.
    const { bottom, width, height } = svg.getBoundingClientRect();
    const port = scroller.getBoundingClientRect();
    return reachedScroller && scroller.clientHeight > 0 && port.height > 0 &&
      [bottom, width, height, port.top, port.height].every(Number.isFinite) &&
      width > 0 && height > 0 && bottom < Math.max(0, port.top);
  }
  function scanVisibleText(scroller, publication, onModeCharacter, modePseudoBefore, entered, enteredBinding) {
    let sourceRefusal = publication ? null : readingFailure('unavailable', 'presentation-unbound-or-stale');
    if (sourceRefusal && !onModeCharacter) return sourceRefusal;
    const groups = new Map(publication?.groups.map(group => [group.element, group])), contents = new Map(), layouts = new Map();
    let mermaidClips;
    for (const { node } of textNodes(preview).nodes) {
      // The unbound mode scan can recognize heading decoration without a Source publication.
      const layout = readingLayout(node.parentElement, scroller, publication, layouts,
        publication ? null : modePseudoBefore, !!onModeCharacter);
      if (!layout) {
        if (ownsMermaidSvg && offscreenMermaidText(node.parentElement, scroller, mermaidClips ??= new Map())) continue;
        // A partial publication may not own an earlier heading's decoration.
        // Recheck from the top for mode alignment only; it cannot grant a reading receipt.
        if (publication && onModeCharacter && entered === readingEpoch && enteredBinding === bindingEpoch) {
          scanVisibleText(scroller, null, onModeCharacter, modePseudoBefore, entered, enteredBinding);
        }
        return sourceRefusal || readingFailure('unsupported', 'unverifiable-clipping-chain');
      }
      // Skipping this box permits mode geometry, not an exact-source receipt.
      if (layout.offscreenUnowned) sourceRefusal ??= readingFailure('unsupported', 'unverifiable-clipping-chain');
      if (layout.hidden) continue;
      const visible = firstVisibleReadingOffset(node, layout.clip);
      if (!visible) continue;
      if (visible.unsupported) return sourceRefusal || readingFailure('unsupported', 'unverifiable-text-fragments');
      let candidate;
      if (!sourceRefusal) {
        let element = node.parentElement;
        while (element && element !== preview && !groups.has(element)) element = element.parentElement;
        const group = groups.get(element);
        if (group && !contents.has(group)) contents.set(group, textNodes(group.element));
        const content = contents.get(group);
        const base = content?.nodes.find(entry => entry.node === node)?.start;
        const position = base + visible.index;
        const run = group?.runs.find(run => position >= run.from && position < run.from + run.display.length);
        candidate = run && readingAtom(publication, group, run, position - run.from);
      }
      if (!candidate) {
        if (onModeCharacter && entered === readingEpoch && enteredBinding === bindingEpoch) {
          const measure = captureModeCharacter(node, visible, layout, scroller, modePseudoBefore);
          if (measure) onModeCharacter(measure);
        }
        return sourceRefusal || readingFailure('unsupported', 'visible-text-without-exact-bounded-provenance');
      }
      const failure = { stage: 'range-reconstruction', blockKind: candidate.blockKind, runKind: candidate.runKind };
      const range = readingRange(candidate), geometry = range && readingGeometry(range, scroller, true, publication, candidate, failure);
      if (!geometry || geometry.hidden) {
        lastReadingCaptureFailure = Object.freeze(failure);
        return readingFailure('unsupported', 'unverifiable-atom-fragment');
      }
      if (currentReadingPublication() !== publication || entered !== readingEpoch || enteredBinding !== bindingEpoch) {
        return readingFailure('unavailable', 'presentation-changed');
      }
      const alignment = Object.freeze({ top: geometry.top,
        nested: Object.freeze(geometry.nested.map(({ start, end, kind, tag, role, top }) => Object.freeze({ start, end, kind, tag, role, top }))) });
      const value = Object.freeze({ version: 1, sourceKey: publication.key, start: candidate.start, end: candidate.end,
        atom: candidate.atom, display: candidate.display, ...readingContextText(publication.source.source, candidate.start, candidate.end),
        blockKind: candidate.blockKind, runKind: candidate.runKind, alignment });
      return Object.freeze({ status: 'captured', value,
        receipt: readingReceipt(publication, candidate, range, scroller, geometry, alignment) });
    }
    return sourceRefusal || readingFailure('missing', 'no-visible-text');
  }
  function validReadingValue(value) {
    const keys = (value, names) => value && typeof value === 'object' &&
      Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
    return keys(value, ['version', 'sourceKey', 'start', 'end', 'atom', 'display', 'before', 'after', 'blockKind', 'runKind', 'alignment']) &&
      value.version === 1 && typeof value.sourceKey === 'string' && value.sourceKey.length > 0 && value.sourceKey.length <= 128 &&
      Number.isSafeInteger(value.start) && value.start >= 0 && Number.isSafeInteger(value.end) && value.end > value.start &&
      typeof value.atom === 'string' && value.atom.length === value.end - value.start && value.atom.length <= readingLimits.atom &&
      typeof value.display === 'string' && value.display.length > 0 && value.display.length <= readingLimits.display &&
      typeof value.before === 'string' && value.before.length <= readingLimits.context &&
      typeof value.after === 'string' && value.after.length <= readingLimits.context &&
      typeof value.blockKind === 'string' && /^[A-Z0-9]{1,16}$/.test(value.blockKind) && ['text', 'code', 'table'].includes(value.runKind) &&
      keys(value.alignment, ['top', 'nested']) && Number.isFinite(value.alignment.top) && Array.isArray(value.alignment.nested) &&
      value.alignment.nested.length <= readingLimits.nested && Array.from(value.alignment.nested).every(entry =>
        keys(entry, ['start', 'end', 'kind', 'tag', 'role', 'top']) &&
        Number.isSafeInteger(entry.start) && entry.start >= 0 && Number.isSafeInteger(entry.end) && entry.end > entry.start &&
        typeof entry.kind === 'string' && /^[a-z_]{1,16}$/.test(entry.kind) &&
        typeof entry.tag === 'string' && /^[A-Z0-9]{1,16}$/.test(entry.tag) && ['body', 'scroller'].includes(entry.role) && Number.isFinite(entry.top));
  }
  function readingCandidates(publication, saved, contextOnly = false, exactEntry = false) {
    const matches = [];
    const sameSource = !contextOnly && publication.key === saved.sourceKey;
    for (const group of publication.groups) {
      if (group.element.tagName !== saved.blockKind) continue;
      // An exact source interval cannot come from outside a run's monotone view.
      // Keep the full atom and uniqueness checks in every eligible run.
      const runs = exactEntry && sameSource ? group.runs.filter(run =>
        !(run.view.at(0) > saved.start || run.view.at(run.display.length) < saved.end)) : group.runs;
      for (const run of runs) for (let index = 0; index < run.display.length;) {
        const candidate = readingAtom(publication, group, run, index);
        index = candidate ? candidate.to : index + (run.display.codePointAt(index) > 0xFFFF ? 2 : 1);
        if (!candidate || candidate.atom !== saved.atom || candidate.display !== saved.display || candidate.runKind !== saved.runKind) continue;
        if (sameSource) {
          if (candidate.start !== saved.start || candidate.end !== saved.end) continue;
        } else {
          const context = readingContextText(publication.source.source, candidate.start, candidate.end);
          // A short context can reach the old document edge. Preserve its
          // surviving suffix/prefix, then still require uniqueness and the full owner chain.
          const beforeBoundary = saved.before.length < readingLimits.context && saved.before.length === saved.start;
          const beforeMatches = beforeBoundary ? context.before.endsWith(saved.before) : context.before === saved.before;
          const afterMatches = saved.after.length < readingLimits.context
            ? context.after.startsWith(saved.after) : context.after === saved.after;
          if (!beforeMatches || !afterMatches) continue;
        }
        matches.push(candidate);
        if (matches.length > 1) return matches;
      }
    }
    return matches;
  }
  function prepareModeTextCorrespondence(saved, source, key, context) {
    if (!validReadingValue(saved) || !(source instanceof Source) ||
        typeof key !== 'string' || !key.length || key.length > 128) {
      return readingFailure('unsupported', 'invalid-mode-source-pair');
    }
    const entered = readingEpoch, enteredBinding = bindingEpoch;
    const publication = currentReadingPublication(context);
    if (!publication || publication.key !== saved.sourceKey ||
        source.selection !== publication.source.selection) return readingFailure('unavailable', 'mode-origin-stale');
    const candidates = readingCandidates(publication, saved, true);
    if (candidates.length !== 1 || candidates[0].start !== saved.start || candidates[0].end !== saved.end) {
      return readingFailure('unsupported', 'mode-origin-context-not-unique');
    }
    const before = publication.source.source, after = source.source;
    if (before.length === after.length || key === publication.key) return readingFailure('unsupported', 'not-pure-source-indel');
    const insertion = after.length > before.length;
    const shorter = insertion ? before : after, longer = insertion ? after : before;
    const length = longer.length - shorter.length;
    let prefix = 0, suffix = 0;
    while (prefix < shorter.length && shorter[prefix] === longer[prefix]) prefix++;
    while (suffix < shorter.length && shorter[shorter.length - suffix - 1] === longer[longer.length - suffix - 1]) suffix++;
    const first = shorter.length - suffix, lastEnd = prefix + (insertion ? 0 : length);
    if (first > prefix || lastEnd >= saved.start - saved.before.length ||
        saved.alignment.nested.some(owner => [owner.start, owner.end].some(boundary =>
          boundary >= first && boundary <= lastEnd))) {
      return readingFailure('unsupported', 'mode-indel-touches-protected-context-or-owner');
    }
    if (currentReadingPublication(context) !== publication || entered !== readingEpoch || enteredBinding !== bindingEpoch) {
      return readingFailure('unavailable', 'presentation-changed');
    }
    return Object.freeze({ status: 'prepared', correspondence: Object.freeze({
      fromKey: publication.key, toKey: key, at: first,
      oldEnd: first + (insertion ? 0 : length), newEnd: first + (insertion ? length : 0),
    }) });
  }
  function mappedReadingBoundary(mapping, boundary) {
    return boundary < mapping.at ? boundary :
      boundary > mapping.oldEnd ? boundary + mapping.newEnd - mapping.oldEnd : null;
  }
  function validModeCorrespondence(mapping, saved, publication) {
    return mapping && Object.keys(mapping).length === 5 &&
      ['fromKey', 'toKey', 'at', 'oldEnd', 'newEnd'].every(key => Object.hasOwn(mapping, key)) &&
      mapping.fromKey === saved.sourceKey && mapping.toKey === publication.key &&
      [mapping.at, mapping.oldEnd, mapping.newEnd].every(value => Number.isSafeInteger(value) && value >= 0) &&
      ((mapping.oldEnd === mapping.at && mapping.newEnd > mapping.at) ||
       (mapping.newEnd === mapping.at && mapping.oldEnd > mapping.at)) &&
      mapping.newEnd <= publication.source.source.length &&
      mapping.oldEnd < saved.start - saved.before.length &&
      saved.alignment.nested.every(owner => [owner.start, owner.end].every(boundary =>
        mappedReadingBoundary(mapping, boundary) !== null));
  }
  function resolveVisibleText(saved, scroller, context, correspondence = null, exactEntry = false, proof) {
    if (!validReadingValue(saved)) return readingFailure('unsupported', 'invalid-bounded-value');
    const entered = readingEpoch, enteredBinding = bindingEpoch;
    const publication = currentReadingPublication(context, proof);
    if (!publication) return readingFailure('unavailable', 'presentation-unbound-or-stale');
    if (correspondence && !validModeCorrespondence(correspondence, saved, publication)) {
      return readingFailure('unsupported', 'invalid-mode-correspondence');
    }
    exactEntry = exactEntry && publication.key === saved.sourceKey;
    const candidates = readingCandidates(publication, saved, false, exactEntry);
    if (candidates.length !== 1) return readingFailure(candidates.length ? 'ambiguous' : 'missing', 'verified-text-match');
    const candidate = candidates[0], range = readingRange(candidate);
    if (correspondence && (candidate.start !== mappedReadingBoundary(correspondence, saved.start) ||
        candidate.end !== mappedReadingBoundary(correspondence, saved.end))) {
      return readingFailure('unsupported', 'mode-candidate-interval-changed');
    }
    const geometry = range && readingGeometry(range, scroller, false, publication, candidate);
    if (!geometry || geometry.hidden) return readingFailure('unsupported', 'unverifiable-target-geometry');
    const shift = saved.sourceKey === publication.key ? 0 : candidate.start - saved.start;
    if (geometry.nested.length !== saved.alignment.nested.length || geometry.nested.some((entry, index) => {
      const previous = saved.alignment.nested[index];
      const start = correspondence ? mappedReadingBoundary(correspondence, previous.start) : previous.start + shift;
      const end = correspondence ? mappedReadingBoundary(correspondence, previous.end) : previous.end + shift;
      return entry.start !== start || entry.end !== end ||
        ['kind', 'tag', 'role'].some(key => entry[key] !== previous[key]);
    })) {
      return readingFailure('unsupported', 'nested-owner-chain-changed');
    }
    if (currentReadingPublication(context, proof) !== publication || entered !== readingEpoch || enteredBinding !== bindingEpoch) {
      return readingFailure('unavailable', 'presentation-changed');
    }
    const alignment = Object.freeze({ top: saved.alignment.top,
      nested: Object.freeze(saved.alignment.nested.map(entry => Object.freeze({ start: entry.start, end: entry.end,
        kind: entry.kind, tag: entry.tag, role: entry.role, top: entry.top }))) });
    return Object.freeze({ status: 'resolved', receipt: readingReceipt(publication, candidate, range, scroller, geometry, alignment, exactEntry) });
  }
  function isTextLocationCurrent(receipt, proof) {
    const entered = readingEpoch, enteredBinding = bindingEpoch;
    const sealed = readingReceipts.get(receipt), publication = currentReadingPublication(undefined, proof);
    if (!sealed || !publication || sealed.epoch !== publication.epoch) return false;
    const saved = { ...sealed.candidate, sourceKey: publication.key };
    const candidates = readingCandidates(publication, saved, false, sealed.exactEntry);
    if (candidates.length !== 1) return false;
    const range = readingRange(candidates[0]), original = receipt.range;
    if (!range || range.startContainer !== original.startContainer || range.startOffset !== original.startOffset ||
        range.endContainer !== original.endContainer || range.endOffset !== original.endOffset) return false;
    const geometry = readingGeometry(range, receipt.scroller, false, publication, candidates[0]), previous = sealed.geometry;
    return !!geometry && !geometry.hidden &&
      geometry.nested.length === previous.nested.length && geometry.nested.every((entry, index) =>
        ['scroller', 'start', 'end', 'kind', 'tag', 'role'].every(key => entry[key] === previous.nested[index][key])) &&
      ['left', 'right', 'top', 'bottom'].every(key => geometry.fragment[key] === previous.fragment[key] && geometry.clip[key] === previous.clip[key]) &&
      geometry.chain.length === previous.chain.length && geometry.chain.every((row, i) =>
        row.every((part, j) => part === previous.chain[i][j])) && currentReadingPublication(undefined, proof) === publication &&
      entered === readingEpoch && enteredBinding === bindingEpoch;
  }
  function sealTextSource(source) {
    if (source !== committed || source.selection !== identity() || source.source !== editor.value) return false;
    const groups = [];
    for (const group of source.editableText) {
      if (!group.element.isConnected || !preview.contains(group.element) ||
          textNodes(group.element).text !== group.text) continue;
      const receipt = Object.freeze({ ...group, tag: group.element.tagName,
        presented: group.element.innerHTML,
        runs: Object.freeze(group.runs.map(run => Object.freeze({ ...run }))),
        owners: Object.freeze(source.captureOwners.filter(owner => owner.block === group.element).map(owner =>
          Object.freeze({ start: owner.start, end: owner.end, body: Object.freeze({ ...owner.captureBody }),
            element: owner.element }))) });
      textReceipts.set(group.element, receipt);
      groups.push(receipt);
    }
    sourceTextReceipts.set(source, Object.freeze({ groups: Object.freeze(groups),
      gaps: Object.freeze(source.captureGaps.map(gap => Object.freeze({ ...gap }))) }));
    return true;
  }

  const shiftedPreviewViews = new WeakMap();
  function rebaseTablePreview(before, exact, table, row, column, start, end, insert, tableFrom, tableTo, canonicalBefore) {
    const refuse = reason => { tablePreviewRefusal = reason; return null; };
    const prior = committed, known = tableReceipts.get(table);
    const sealed = prior && sourceTextReceipts.get(prior);
    const receipt = prior?.editableTables.get(table) ?? (known?.canonical === canonicalBefore ? known : null);
    if (!active() || frozen() || !prior || prior.original !== before || prior.selection !== identity()) return refuse('source');
    if (!receipt || !known) return refuse('receipt');
    if (!sealed) return refuse('text-seal');
    if (!table.isConnected || !preview.contains(table)) return refuse('mounted');
    if (!/^[A-Za-z0-9 .,!()/-]*$/.test(before.slice(start, end)) ||
        !/^[A-Za-z0-9 .,!()/-]*$/.test(insert) || /[\r\n]/.test(before.slice(start, end) + insert)) return refuse('literal');
    const next = new Source(exact);
    if (next.source !== editor.value) return refuse('editor');
    const segment = prior.segments.find(item => item.linear && item.start <= start && end <= item.end &&
      (start !== item.start || item.exactStart) && (end !== item.end || item.exactEnd));
    if (!segment) return refuse('segment');
    const a = segment.from + start - segment.start, b = segment.from + end - segment.start;
    if (prior.text.slice(a, b) !== before.slice(start, end)) return refuse('text');
    const delta = insert.length - (end - start);
    const normalized = position => before.slice(0, position).replace(/\r\n?/g, '\n').length;
    const left = normalized(start), right = normalized(end);
    const shift = position => position >= right ? position + delta : position;
    const span = item => {
      if (item.start >= right) return { ...item, start: item.start + delta, end: item.end + delta };
      if (item.end <= left) return item;
      if (item.start <= left && right <= item.end) return { ...item, end: item.end + delta };
      return null;
    };
    const shiftView = view => {
      if (!view) return view;
      const first = view.at(0), last = view.at(view.text.length);
      if (first >= right) return { ...view, at: offset => view.at(offset) + delta };
      if (last <= left) return view;
      return null;
    };
    const rebaseRun = run => {
      const view = shiftView(run.view);
      return view ? { ...run, view } : null;
    };
    const rebaseGroup = group => {
      if (group.element === table || table.contains(group.element)) return null;
      const runs = group.runs.map(rebaseRun);
      const owners = group.owners?.map(entry => {
        const moved = span(entry), body = entry.body && span(entry.body);
        return moved && (!entry.body || body) ? { ...moved, ...(entry.body && { body }) } : null;
      });
      return runs.includes(null) || owners?.includes(null) ? null : { ...group, runs, ...(owners && { owners }) };
    };
    next.text = prior.text.slice(0, a) + insert + prior.text.slice(b);
    next.segments = [];
    for (const item of prior.segments) {
      if (item.to <= a) next.segments.push(item);
      else if (item.from >= b) next.segments.push({ ...item, from: item.from + delta, to: item.to + delta,
        start: item.start + delta, end: item.end + delta });
      else if (item === segment) {
        if (a > item.from) next.segments.push({ ...item, to: a, end: start, exactEnd: true });
        if (insert.length) next.segments.push({ from: a, to: a + insert.length, start, end: start + insert.length,
          linear: true, exactStart: true, exactEnd: true });
        if (b < item.to) next.segments.push({ ...item, from: a + insert.length, to: item.to + delta,
          start: start + insert.length, end: item.end + delta, exactStart: true });
      } else return refuse('split-segment');
    }
    if (!next.segments.length) return refuse('segments');
    next.protected = prior.protected.map(item => {
      if (item.start >= b) return { start: item.start + delta, end: item.end + delta };
      if (item.end <= a) return item;
      return null;
    });
    if (next.protected.includes(null)) return refuse('protected');
    next.specials = Object.fromEntries(Object.entries(prior.specials).map(([kind, entries]) =>
      [kind, entries.map(item => ({ ...item, start: shift(item.start), end: shift(item.end),
        lines: item.lines.map(shift) }))]));
    next.warnings = new Set(prior.warnings);
    next.visualTableLinks = prior.visualTableLinks;
    next.bindings = prior.bindings.map(binding => {
      const moved = span(binding);
      return moved && { ...moved, lines: binding.lines.map(shift),
        ...(binding.codeLines && { codeLines: binding.codeLines.map(line => ({ ...line, offset: shift(line.offset) })) }) };
    });
    if (next.bindings.includes(null)) return refuse('bindings');
    next.textGroups = prior.textGroups.map(rebaseGroup).filter(Boolean);
    const editable = sealed.groups.map(rebaseGroup);
    if (editable.includes(null) && sealed.groups.some((group, i) => !editable[i] &&
        group.element !== table && !table.contains(group.element))) return refuse('text-groups');
    next.editableText = editable.filter(Boolean);
    next.captureOwners = prior.captureOwners.map(binding => span(binding));
    if (next.captureOwners.includes(null)) return refuse('owners');
    next.captureGaps = prior.captureGaps.map(span);
    if (next.captureGaps.includes(null)) return refuse('gaps');
    next.editableTables = new Map();
    for (const [item, value] of prior.editableTables) {
      const moved = span(value);
      if (!moved) return refuse('tables');
      next.editableTables.set(item, moved);
    }
    if (!next.editableTables.has(table)) {
      const start = before.slice(0, tableFrom).replace(/\r\n?/g, '\n').length;
      const end = before.slice(0, tableTo).replace(/\r\n?/g, '\n').length;
      next.editableTables.set(table, { ...receipt, start, end: end + delta });
    }
    const canonical = document.createElement('template');
    canonical.innerHTML = receipt.canonical;
    const original = canonical.content.querySelector('tr');
    if (!original || !canonical.content.querySelectorAll('tr')[row]?.children[column]) return refuse('canonical');
    const cell = canonical.content.querySelectorAll('tr')[row].children[column];
    return () => {
      if (committed !== prior || prior.selection !== identity() || !table.isConnected || !preview.contains(table) ||
          !table.rows[row]?.cells[column]) return refuse('mounted');
      cell.innerHTML = table.rows[row].cells[column].innerHTML;
      const value = { ...next.editableTables.get(table), canonical: canonical.innerHTML };
      next.editableTables.set(table, value);
      committed = next;
      pendingSource = false;
      tableReceipts.set(table, { ...value, presented: tablePresentation(table) });
      sourceTextReceipts.set(next, Object.freeze({ groups: next.editableText, gaps: next.captureGaps }));
      for (const group of next.editableText) textReceipts.set(group.element, group);
      invalidate();
      tablePreviewRefusal = null;
      return { prior, source: next };
    };
  }
  function preparePlainPreviewUpdate(before, exact, body, from, to, text, marker = '') {
    const prior = committed, sealed = prior && sourceTextReceipts.get(prior);
    if (!active() || frozen() || !sealed || prior.original !== before || prior.selection !== identity()) return null;
    const next = new Source(exact);
    if (next.source !== editor.value) return null;
    const start = before.slice(0, from).replace(/\r\n?/g, '\n').length;
    const end = before.slice(0, to).replace(/\r\n?/g, '\n').length, textStart = start + marker.length;
    const delta = text.length - (end - textStart);
    if (prior.source.slice(start, textStart) !== marker || prior.source.slice(textStart, end) !== body.textContent ||
        prior.source.slice(0, textStart) + text + prior.source.slice(end) !== next.source) return null;

    // Shift only sealed spans outside the replacement. An overlap other than
    // the known paragraph would make the local update ambiguous.
    let overlaps = false;
    const shift = (first, last) => {
      if (last <= start) return 0;
      if (first >= end) return delta;
      overlaps = true;
      return 0;
    };
    const span = (record, offset = shift(record.start, record.end)) => {
      return offset ? { ...record, start: record.start + offset, end: record.end + offset } : record;
    };
    const view = { text, at: offset => textStart + offset, exact: offset => offset >= 0 && offset <= text.length };
    const runs = [{ from: 0, display: text, view }];
    const shiftView = (view, offset) => {
      if (!view || !offset) return view;
      // A typing session must not build a chain of nested offset functions.
      const base = shiftedPreviewViews.get(view) || { view, offset: 0 };
      const total = base.offset + offset;
      const moved = { ...base.view, at: index => base.view.at(index) + total };
      shiftedPreviewViews.set(moved, { view: base.view, offset: total });
      return moved;
    };
    const rebaseRuns = group => group.runs.map(run => {
      const offset = shift(run.view.at(0), run.view.at(run.display.length));
      return offset ? { ...run, view: shiftView(run.view, offset) } : run;
    });
    let bound = false;
    next.bindings = prior.bindings.map(binding => {
      if (binding.root && binding.element === body && (binding.kind === 'paragraph' || binding.kind === 'heading' && marker) &&
          binding.start === start && binding.end === end && !binding.lines.length) {
        bound = true;
        return { ...binding, end: end + delta, view };
      }
      const offset = shift(binding.start, binding.end);
      return offset ? { ...span(binding, offset), lines: binding.lines.map(line => line + offset),
        codeLines: binding.codeLines?.map(line => ({ ...line, offset: line.offset + offset })) } : binding;
    });
    if (!bound) return null;
    next.textGroups = prior.textGroups.map(group => group.element === body ? { ...group, text, runs }
      : { ...group, runs: rebaseRuns(group) });
    next.captureGaps = sealed.gaps.map(gap => span(gap));
    next.editableTables = new Map(Array.from(prior.editableTables, ([table, receipt]) => [table, span(receipt)]));
    next.warnings = prior.warnings;
    const groups = sealed.groups.map(group => {
      if (group.element === body) {
        if (group.owners.length) overlaps = true;
        return { ...group, text, runs };
      }
      return { ...group, runs: rebaseRuns(group),
        owners: group.owners.map(entry => ({ ...span(entry), body: span(entry.body) })) };
    });
    const oldProofs = readingBodies.get(prior), newProofs = oldProofs && new Map();
    let paragraphProof;
    const bounds = record => {
      const offset = shift(record.start, record.end);
      return offset ? { ...span(record, offset), view: shiftView(record.view, offset) } : record;
    };
    for (const [fresh, proof] of oldProofs || []) {
      if (proof.adopted === body) {
        const oldRun = proof.specs.runs[0], root = proof.bindings[0];
        if (paragraphProof || proof.tree.tag !== body.tagName || proof.bindings.length !== 1 || root.node !== fresh ||
            (root.descriptor.kind !== 'paragraph' && (root.descriptor.kind !== 'heading' || !marker)) ||
            readingBounds(root.descriptor) !== root.descriptor ||
            root.descriptor.start !== start || root.descriptor.end !== end || proof.specs.text !== body.textContent ||
            proof.specs.runs.length !== 1 || oldRun.from !== 0 || oldRun.display !== body.textContent ||
            oldRun.view.at(0) !== textStart || oldRun.view.at(oldRun.display.length) !== end) return null;
        paragraphProof = { ...proof,
          specs: { ...proof.specs, text, runs: [{ ...oldRun, display: text, view }] },
          bindings: [{ ...root, descriptor: { ...root.descriptor, end: end + delta, view } }] };
        newProofs.set(fresh, paragraphProof);
      } else {
        newProofs.set(fresh, { ...proof, specs: { ...proof.specs, runs: rebaseRuns(proof.specs) },
          bindings: proof.bindings.map(({ node, descriptor }) => {
            const range = readingBounds(descriptor);
            return { node, descriptor: range === descriptor ? bounds(descriptor)
              : range ? { ...descriptor, readingSpan: bounds(range) } : descriptor };
          }) });
      }
    }
    if (overlaps) return null;

    return canonical => {
      next.editableText = groups.map(group => Object.freeze(group.element === body
        ? { ...group, canonical: canonical.outerHTML, presented: body.innerHTML } : group));
      for (const group of next.editableText) textReceipts.set(group.element, group);
      // Keep the old table seal, rather than blessing current live markup.
      // tableSource uses the rebased span and still verifies that seal.
      sourceTextReceipts.set(next, Object.freeze({ groups: next.editableText, gaps: next.captureGaps }));
      if (newProofs) {
        if (paragraphProof) paragraphProof.tree = { ...readingTree(canonical), node: paragraphProof.fresh };
        for (const [fresh, proof] of newProofs) next.readingTextSpecs.set(fresh, proof.specs);
        readingBodies.set(next, newProofs);
      }
      committed = next;
      pendingSource = false;
      invalidate();
      return { prior, source: next, end, delta };
    };
  }

  function normalizedRangeBoundary(node, offset, end) {
    while (node !== preview) {
      const length = node.nodeType === Node.TEXT_NODE ? node.length :
        node.nodeType === Node.ELEMENT_NODE ? node.childNodes.length : 0;
      if (!length || (offset !== 0 && offset !== length)) break;
      const parent = node.parentNode;
      if (!parent || (parent !== preview && !preview.contains(parent))) break;
      const after = offset === length && (offset !== 0 || end);
      offset = [...parent.childNodes].indexOf(node) + (after ? 1 : 0);
      node = parent;
    }
    return { node, offset };
  }
  function captureTextRange(range) {
    if (!usable() || committed.source !== editor.value || !range || range.collapsed ||
        !preview.isConnected || !preview.contains(range.startContainer) ||
        !preview.contains(range.endContainer)) return null;
    const sealed = sourceTextReceipts.get(committed);
    if (!sealed) return null;
    const selected = [], used = new Set(), coverage = [];
    const groups = new Map(sealed.groups.map(group => [group.element, group])), content = new Map();
    const root = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode : range.commonAncestorContainer;
    for (const { node } of textNodes(root).nodes) {
      if (range.comparePoint(node, node.length) < 0 || range.comparePoint(node, 0) > 0) continue;
      const from = range.startContainer === node ? range.startOffset : 0;
      const to = range.endContainer === node ? range.endOffset : node.length;
      if (from >= to) continue;
      let container = node.parentNode;
      while (container !== preview && !groups.has(container)) container = container.parentNode;
      const group = groups.get(container);
      if (!group) {
        if (/\S/.test(node.data.slice(from, to))) return null;
        continue;
      }
      if (!used.has(group)) {
        const found = textNodes(group.element);
        content.set(group, { ...found, positions: new Map(found.nodes.map(entry => [entry.node, entry.start])) });
        if (group.element.tagName !== group.tag || group.element.innerHTML !== group.presented ||
            content.get(group).text !== group.text) return null;
        used.add(group);
      }
      const offset = content.get(group).positions.get(node);
      if (offset === undefined) return null;
      let cursor = offset + from;
      const stop = offset + to;
      for (const run of group.runs) {
        const start = Math.max(cursor, run.from), end = Math.min(stop, run.from + run.display.length);
        if (start >= end) continue;
        if (start > cursor && /\S/.test(group.text.slice(cursor, start))) return null;
        if (!run.view.exact(start - run.from) || !run.view.exact(end - run.from)) return null;
        const part = { start: run.view.at(start - run.from), end: run.view.at(end - run.from) };
        if (part.end <= part.start || (selected.length && part.start < selected[selected.length - 1].end)) return null;
        selected.push(part);
        cursor = end;
      }
      if (cursor < stop && /\S/.test(group.text.slice(cursor, stop))) return null;
    }
    if (!selected.length) return null;
    let start = selected[0].start, end = selected[selected.length - 1].end;
    coverage.push(...selected, ...sealed.gaps);
    const normalized = document.createRange();
    const first = normalizedRangeBoundary(range.startContainer, range.startOffset, false);
    const last = normalizedRangeBoundary(range.endContainer, range.endOffset, true);
    normalized.setStart(first.node, first.offset); normalized.setEnd(last.node, last.offset);
    const ownsNode = node => {
      if (!node.isConnected || !preview.contains(node)) return false;
      const other = document.createRange(); other.selectNode(node);
      return normalized.compareBoundaryPoints(Range.START_TO_START, other) <= 0 &&
        normalized.compareBoundaryPoints(Range.END_TO_END, other) >= 0;
    };
    const owners = [...used].flatMap(group => group.owners);
    for (const group of used) for (const owner of group.owners) {
      if (end <= owner.start || start >= owner.end) continue;
      if (!group.element.contains(owner.element)) return null;
      let matched = false;
      for (const leaf of content.get(group).nodes) {
        if (!owner.element.contains(leaf.node)) continue;
        const from = leaf.start, to = from + leaf.node.length;
        for (const run of group.runs) {
          const first = Math.max(from, run.from), last = Math.min(to, run.from + run.display.length);
          if (first >= last) continue;
          if (run.view.at(first - run.from) < owner.body.start ||
              run.view.at(last - run.from) > owner.body.end) return null;
          matched = true;
        }
      }
      if (!matched && owner.body.start !== owner.body.end) return null;
    }
    // Balance a completely selected edge owner, never a partial formatted body.
    let expanded;
    do {
      expanded = false;
      for (const owner of owners) {
        if (start >= owner.body.start && end <= owner.body.end) continue;
        if (!ownsNode(owner.element)) continue;
        if (start === owner.body.start && start > owner.start && end >= owner.end) {
          start = owner.start; expanded = true;
        }
        if (end === owner.body.end && end < owner.end && start <= owner.start) {
          end = owner.end; expanded = true;
        }
      }
    } while (expanded);
    for (const owner of owners) {
      if (end <= owner.start || start >= owner.end) continue;
      if (start >= owner.body.start && end <= owner.body.end) continue;
      if (start > owner.start || end < owner.end || !ownsNode(owner.element)) return null;
      coverage.push({ start: owner.start, end: owner.body.start }, { start: owner.body.end, end: owner.end });
    }
    const splitScalar = offset => /[\uD800-\uDBFF]/.test(committed.source[offset - 1] || '') &&
      /[\uDC00-\uDFFF]/.test(committed.source[offset] || '');
    if (splitScalar(start) || splitScalar(end)) return null;
    coverage.sort((a, b) => a.start - b.start || b.end - a.end);
    let cursor = start;
    for (const part of coverage) {
      if (part.end <= cursor) continue;
      if (part.start > cursor) break;
      cursor = part.end;
      if (cursor >= end) return Object.freeze({ start, end, source: committed.source });
    }
    return null;
  }
  function schedule() {
    if (!active() || frame) return;
    frame = requestAnimationFrame(flush);
  }
  function invalidate() {
    dirty = true;
    pendingNestedWheel = null;
    schedule();
  }
  const resize = new ResizeObserver(entries => {
    if (entries.some(entry => {
      const previous = measuredSizes.get(entry.target), size = entry.borderBoxSize[0];
      return !previous || !size || Math.abs(previous.width - size.inlineSize) > 1 ||
        Math.abs(previous.height - size.blockSize) > 1;
    })) invalidate();
  });
  const mutations = new MutationObserver(invalidate);
  function observe() {
    resize.disconnect();
    if (!active()) return;
    resize.observe(editor);
    resize.observe(preview);
    const elements = new Set([...(committed?.bindings || []), ...(committed?.textGroups || [])].map(binding => binding.element));
    for (const element of elements) {
      if (element.isConnected) resize.observe(element);
    }
    if (!observing) {
      mutations.observe(preview, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'src', 'width', 'height'] });
      observing = true;
    }
  }
  function sourceGeometry(source = committed.source, bindings = committed.bindings) {
    const started = performance.now();
    const style = getComputedStyle(editor);
    const keys = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant',
      'lineHeight', 'letterSpacing', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight',
      'whiteSpace', 'overflowWrap', 'wordBreak', 'tabSize', 'textIndent', 'textTransform'];
    const key = [editor.clientWidth, ...keys.map(name => style[name])].join('|');
    const styled = performance.now();
    if (!mirror) {
      mirror = document.createElement('div');
      mirror.setAttribute('aria-hidden', 'true');
      mirror.inert = true;
      Object.assign(mirror.style, { position: 'fixed', left: '-100000px', top: '0',
        visibility: 'hidden', pointerEvents: 'none', height: 'auto', border: '0', boxSizing: 'border-box' });
      document.body.append(mirror);
    }
    if (key !== mirrorKey) {
      for (const name of keys) mirror.style[name] = style[name];
      mirror.style.width = editor.clientWidth + 'px';
      mirrorKey = key;
    }
    const boundaries = [...new Set([0, source.length, ...bindings.flatMap(binding =>
      [binding.start, binding.end, ...binding.lines, ...(binding.codeLines || []).map(line => line.offset)])])]
      .sort((a, b) => a - b);
    const offsets = [];
    for (let i = 0; i < boundaries.length; i++) {
      let from = boundaries[i], end = boundaries[i + 1] ?? source.length;
      offsets.push(from);
      while (end - from > 512) {
        let stop = from + 512;
        while (stop > from && !/\s/.test(source[stop - 1])) stop--;
        if (stop === from) stop = from + 512;
        if (/[\uDC00-\uDFFF]/.test(source[stop])) stop--;
        offsets.push(stop);
        from = stop;
      }
    }
    const offsetKey = offsets.join(',');
    if (mirrorText !== source || mirrorOffsets !== offsetKey) {
      const previous = sourceMarkers;
      const matches = (before, after) => {
        const oldFrom = previous[before].from, newFrom = offsets[after];
        return (oldFrom === mirrorText.length) === (newFrom === source.length) &&
          mirrorText.slice(oldFrom, previous[before + 1]?.from ?? mirrorText.length) ===
            source.slice(newFrom, offsets[after + 1] ?? source.length);
      };
      let prefix = 0, suffix = 0;
      while (prefix < previous.length && prefix < offsets.length && matches(prefix, prefix)) prefix++;
      while (suffix < previous.length - prefix && suffix < offsets.length - prefix &&
        matches(previous.length - suffix - 1, offsets.length - suffix - 1)) suffix++;
      const retainsContent = (prefix > 0 && previous[0].from < mirrorText.length) ||
        (suffix > 0 && previous[previous.length - suffix].from < mirrorText.length);
      if (!retainsContent) prefix = suffix = 0;
      const fragment = document.createDocumentFragment();
      const markers = [];
      for (let i = 0; i < offsets.length; i++) {
        let span;
        if (i < prefix) span = previous[i].span;
        else if (i >= offsets.length - suffix) span = previous[i - offsets.length + previous.length].span;
        else {
          span = document.createElement('span');
          span.textContent = source.slice(offsets[i], offsets[i + 1] ?? source.length) ||
            (offsets[i] === source.length ? '\u200b' : '');
          fragment.append(span);
        }
        markers.push({ from: offsets[i], span });
      }
      if (prefix || suffix) {
        for (let i = prefix; i < previous.length - suffix; i++) previous[i].span.remove();
        mirror.insertBefore(fragment, suffix ? previous[previous.length - suffix].span : null);
      } else {
        mirror.replaceChildren(fragment);
      }
      sourceMarkers = markers;
      mirrorText = source;
      mirrorOffsets = offsetKey;
    }
    const written = performance.now();
    const top = mirror.getBoundingClientRect().top, positions = new Map(), range = document.createRange();
    stats.lastBuildPhases = { editorLayoutMs: styled - started, mirrorWriteMs: written - styled,
      mirrorLayoutMs: performance.now() - written };
    return offset => {
      if (!positions.has(offset)) {
        const marker = sourceMarkers[Math.max(0, upperBound(sourceMarkers, offset, 'from') - 1)];
        const text = marker.span.firstChild, at = offset - marker.from;
        range.setStart(text, at);
        range.setEnd(text, at + 1);
        positions.set(offset, range.getBoundingClientRect().top - top);
      }
      return positions.get(offset);
    };
  }
  function sourceLineAt(clientX, clientY, { live = false } = {}) {
    const source = editor.value, mapped = usable() && committed.source === source;
    if ((!mapped && !(live && active() && !frozen())) ||
        !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
    const rect = editor.getBoundingClientRect(), style = getComputedStyle(editor);
    const scaleX = rect.width / editor.offsetWidth, scaleY = rect.height / editor.offsetHeight;
    if (!(scaleX > 0) || !(scaleY > 0)) return null;
    const x = (clientX - rect.left) / scaleX - editor.clientLeft;
    const y = (clientY - rect.top) / scaleY - editor.clientTop;
    const paddingTop = parseFloat(style.paddingTop), lineHeight = parseFloat(style.lineHeight);
    if (x < (live ? 0 : parseFloat(style.paddingLeft)) ||
        x >= editor.clientWidth - (live ? 0 : parseFloat(style.paddingRight)) ||
        y < paddingTop || y >= editor.clientHeight ||
        !Number.isFinite(lineHeight) || lineHeight <= 0) return null;
    if (y >= editor.clientHeight - parseFloat(style.paddingBottom)) {
      // Only Insert can use bottom padding at EOF. Rounded heights can differ from scrollTop by one CSS pixel.
      const atEnd = editor.scrollHeight - editor.clientHeight - editor.scrollTop <= 1;
      return live && atEnd ? { start: source.length, end: source.length } : null;
    }
    // Click placement needs the textarea layout, not a committed preview parse.
    const sourceY = mapped ? sourceGeometry() : sourceGeometry(source, []), starts = [0];
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '\n') starts.push(i + 1);
    }
    const contentY = y + editor.scrollTop;
    let low = 0, high = starts.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (sourceY(starts[middle]) <= contentY) low = middle + 1;
      else high = middle;
    }
    if (!low) return null;
    if (contentY >= sourceY(source.length) + lineHeight) {
      return live ? { start: source.length, end: source.length } : null;
    }
    const index = low - 1, start = starts[index];
    const end = index + 1 < starts.length ? starts[index + 1] - 1 : source.length;
    return { start, end };
  }

  function positionEditEntry(source, offset, current, movePreview, tablePlacement = false) {
    const ready = () => usable() && committed === source && editor.isConnected &&
      editor.value === source.source && current();
    if (!ready() || !Number.isSafeInteger(offset) || offset < 0 || offset >= source.source.length ||
        !(editor.clientWidth > 0 && editor.clientHeight > 0)) return false;
    const top = sourceGeometry()(offset), lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
    if (!Number.isFinite(top) || !(lineHeight > 0) || !ready() || !movePreview() || !ready()) return false;
    editor.scrollTop = top;
    // Do not feed this paired placement back into the interpolated scroll map.
    lastEditor = editor.scrollTop;
    lastPreview = preview.scrollTop;
    const placed = top + lineHeight > lastEditor && top < lastEditor + editor.clientHeight;
    if (placed && tablePlacement) {
      // Keep stale browser anchoring out of the verified placement without
      // changing the Preview subtree sealed by the reading-history proof.
      previewAnchorHost = preview.parentElement;
      previewAnchorHost.setAttribute('data-paired-table-scroll', '');
    }
    if (placed && deferPassiveSync) {
      explicitGeometry = true;
      schedule();
    }
    return placed;
  }

  function positionPresentation(offset) {
    if (!active() || frozen() || !editor.clientWidth || !editor.clientHeight) return;
    const top = sourceGeometry(editor.value, [])(offset);
    if (Number.isFinite(top)) editor.scrollTop = top;
    lastEditor = editor.scrollTop;
    lastPreview = preview.scrollTop;
  }

  function rebuild() {
    const started = performance.now();
    dirty = false;
    clearGeometry();
    if (!usable() || editor.value !== committed.source) return;
    const sourceY = sourceGeometry(), rect = preview.getBoundingClientRect(), zoom = scale(preview);
    measuredSizes.set(editor, { width: editor.offsetWidth, height: editor.offsetHeight });
    measuredSizes.set(preview, { width: rect.width / zoom, height: rect.height / zoom });
    const previewTop = preview.scrollTop - preview.clientTop;
    const previewY = y => (y - rect.top) / zoom + previewTop;
    const pairs = [];
    const lineHeight = parseFloat(getComputedStyle(editor).lineHeight);
    const add = (offset, y, end = false, priority = 0, block = null) => pairs.push({
      offset, editor: sourceY(offset) + (end ? lineHeight : 0), preview: previewY(y), priority, block,
    });
    const geometryStarted = performance.now();
    for (const binding of committed.bindings) {
      const { element, start, end, lines } = binding;
      if (!preview.contains(element) || !element.getClientRects().length) continue;
      const box = element.getBoundingClientRect();
      measuredSizes.set(element, { width: box.width / zoom, height: box.height / zoom });
      if (!box.height) continue;
      const atomic = ['image', 'mermaid', 'raw'].includes(binding.kind), priority = atomic ? 3 : 0;
      add(start, box.top, false, priority, binding.block);
      // Physical prose lines have exact rendered counterparts with breaks:true.
      // Other pixels interpolate only inside their own semantic block.
      if (lines.length) {
        const breaks = element.querySelectorAll('br');
        if (breaks.length === lines.length) {
          const range = document.createRange(), walker = document.createTreeWalker(element,
            NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
          let node, line = 0, offset;
          while ((node = walker.nextNode())) {
            if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR') offset = lines[line++];
            else if (offset !== undefined && node.nodeType === Node.TEXT_NODE && node.length) {
              range.setStart(node, 0);
              range.setEnd(node, 1);
              const box = range.getBoundingClientRect();
              if (box.height) {
                add(offset, box.top);
                offset = undefined;
              }
            }
          }
        }
      }
      if (binding.codeLines?.length) {
        const code = element.querySelector('code');
        if (code) {
          const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT), nodes = [];
          let textOffset = 0, node;
          while ((node = walker.nextNode())) {
            nodes.push({ node, start: textOffset });
            textOffset += node.length;
          }
          const range = document.createRange();
          for (const line of binding.codeLines) {
            const i = Math.max(0, upperBound(nodes, line.textOffset, 'start') - 1), entry = nodes[i];
            if (!entry || !entry.node.length) continue;
            const at = Math.min(entry.node.length - 1, line.textOffset - entry.start);
            range.setStart(entry.node, at);
            range.setEnd(entry.node, at + 1);
            add(line.offset, range.getBoundingClientRect().top);
          }
        }
      }
      add(end, box.bottom, !binding.inline, priority, binding.block);
    }
    const range = document.createRange();
    for (const group of committed.textGroups) {
      if (!preview.contains(group.element) || !group.element.getClientRects().length) continue;
      const content = textNodes(group.element);
      if (content.text !== group.text) {
        committed.warn('changed reused text shape');
        continue;
      }
      const style = getComputedStyle(group.element);
      const renderedLine = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
      for (const run of group.runs) {
        const samples = new Map();
        const sample = requested => {
          let i = requested;
          if (i > 0 && /[\uDC00-\uDFFF]/.test(run.display[i])) i--;
          if (samples.has(i)) return samples.get(i);
          const position = run.from + i;
          const entry = content.nodes[Math.max(0, upperBound(content.nodes, position, 'start') - 1)];
          const at = position - entry.start, width = run.display.codePointAt(i) > 0xFFFF ? 2 : 1;
          range.setStart(entry.node, at);
          range.setEnd(entry.node, at + width);
          const box = range.getBoundingClientRect();
          const point = box.height ? { index: i, offset: run.view.at(i), preview: previewY(box.top),
            editor: sourceY(run.view.at(i)), priority: 2, block: group.element } : null;
          samples.set(i, point);
          return point;
        };
        const subdivide = (a, b) => {
          if (!a || !b || b.index - a.index <= 1 ||
              (Math.abs(b.editor - a.editor) <= lineHeight * 1.1 &&
               Math.abs(b.preview - a.preview) <= renderedLine * 1.1)) return;
          const middle = sample((a.index + b.index) >>> 1);
          if (!middle || middle.index <= a.index || middle.index >= b.index) return;
          subdivide(a, middle);
          subdivide(middle, b);
        };
        if (!run.display.length) continue;
        subdivide(sample(0), sample(run.display.length - 1));
        for (const point of samples.values()) if (point) pairs.push(point);
      }
    }
    stats.lastBuildPhases.bindingGeometryMs = performance.now() - geometryStarted;
    pairs.sort((a, b) => a.offset - b.offset || b.priority - a.priority || a.preview - b.preview);
    let previous = { editor: 0, preview: 0, priority: 0 };
    anchors.push(previous);
    for (const pair of pairs) {
      while (anchors.length > 1 && pair.block === previous.block && pair.priority > previous.priority &&
          (pair.editor < previous.editor || pair.preview < previous.preview)) {
        anchors.pop();
        previous = anchors[anchors.length - 1];
      }
      if (pair.editor < previous.editor || pair.preview < previous.preview) continue;
      if (pair.editor === previous.editor && pair.preview === previous.preview) {
        if (pair.priority > previous.priority) anchors[anchors.length - 1] = previous = pair;
        continue;
      }
      anchors.push(pair);
      previous = pair;
    }
    for (const side of ['editor', 'preview']) {
      const points = [];
      for (const point of anchors) {
        const last = points[points.length - 1];
        if (!last || point[side] !== last[side]) points.push(point);
        // A collapsed source/image or preview/text row has no unique inverse.
        // Keep its leading precise boundary, not the last character on it.
        else if (point.priority > last.priority) points[points.length - 1] = point;
      }
      scrollPoints[side] = points;
    }
    editorMax = Math.max(0, editor.scrollHeight - editor.clientHeight);
    previewMax = Math.max(0, preview.scrollHeight - preview.clientHeight);
    stats.builds++;
    stats.lastBuildMs = performance.now() - started;
    stats.buildMs ||= [];
    stats.buildMs.push(stats.lastBuildMs);
    if (stats.buildMs.length > 32) stats.buildMs.shift();
  }
  let editorMax = 0, previewMax = 0;
  function sync() {
    if (!anchors.length || !owner) return;
    const from = owner, to = from === 'editor' ? 'preview' : 'editor';
    const driver = from === 'editor' ? editor : preview, follower = to === 'editor' ? editor : preview;
    const max = from === 'editor' ? editorMax : previewMax, otherMax = to === 'editor' ? editorMax : previewMax;
    if (max <= 1) return;
    const position = driver.scrollTop;
    let target;
    if (position <= 1) target = 0;
    else if (position >= max - 1) target = otherMax;
    else {
      const points = scrollPoints[from];
      const i = Math.max(0, upperBound(points, position, from) - 1);
      const a = points[i], b = points[Math.min(i + 1, points.length - 1)];
      const fraction = b[from] > a[from] ? Math.min(1, (position - a[from]) / (b[from] - a[from])) : 0;
      target = a[to] + fraction * (b[to] - a[to]);
    }
    target = Math.min(otherMax, Math.max(0, target));
    if (Math.abs(follower.scrollTop - target) > .75) {
      pendingNestedWheel = null;
      follower.scrollTop = target;
      stats.writes++;
    }
    lastEditor = editor.scrollTop;
    lastPreview = preview.scrollTop;
  }
  function flush() {
    frame = 0;
    if (!usable()) return;
    if (dirty && (!deferPassiveSync || explicitGeometry)) rebuild();
    if (deferPassiveSync) {
      explicitGeometry = false;
      return;
    }
    const start = performance.now();
    sync();
    stats.callbacks.push(performance.now() - start);
    if (stats.callbacks.length > 256) stats.callbacks.shift();
  }
  function resumePassiveSync() {
    deferPassiveSync = false;
    explicitGeometry = false;
    previewAnchorHost?.removeAttribute('data-paired-table-scroll');
    previewAnchorHost = null;
  }
  function resetScrollState() {
    pendingSource = true;
    committed = null;
    clearGeometry();
    resumePassiveSync();
    owner = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function releasePreviewBindings(source) {
    if (!source) return;
    // A copy-control timer can still hold a key whose value is this Source.
    // Dropping the committed pointer alone would retain the rest of the tree.
    for (const table of source.editableTables.keys()) tableReceipts.delete(table);
    for (const { element } of source.editableText) textReceipts.delete(element);
    source.bindings.length = source.textGroups.length = source.editableText.length = source.captureOwners.length = 0;
    source.editableTables.clear();
    source.textSpecs = new WeakMap();
    source.readingTextSpecs = new WeakMap();
    sourceTextReceipts.delete(source);
    readingAdoptions.delete(source);
    readingOwners.delete(source);
    readingBodies.delete(source);
    readingFinal.delete(source);
  }
  function claim(side) {
    pendingNestedWheel = null;
    if (!active() || frozen()) return;
    // A no-motion claim must not retarget a callback queued for the previous driver.
    if (owner !== side && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    resumePassiveSync();
    owner = side;
    if (side === 'editor') {
      window.dispatchEvent(new Event('editor-scroll-intent'));
    }
  }
  function nestedScroller(target, pane) {
    let nested = null;
    for (let node = target instanceof Element ? target : target.parentElement; node && node !== pane; node = node.parentElement) {
      const max = node.scrollHeight - node.clientHeight;
      if (max <= 1) continue;
      const style = getComputedStyle(node);
      if (!/auto|scroll/.test(style.overflowY)) continue;
      if (/contain|none/.test(style.overscrollBehaviorY)) return 'contained';
      nested = 'chainable';
    }
    return nested;
  }
  for (const [side, pane] of [['editor', editor], ['preview', preview]]) {
    pane.addEventListener('wheel', event => {
      pendingNestedWheel = null;
      if (event.ctrlKey || event.metaKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
          event.defaultPrevented) return;
      const nested = nestedScroller(event.target, pane);
      if (nested) {
        // Native endpoints can differ from rounded DOM ranges. Claim only actual
        // outer travel; the deadline prevents an old wheel owning a later scroll.
        if (nested === 'chainable' && usable()) pendingNestedWheel = {
          side, direction: Math.sign(event.deltaY), top: pane.scrollTop,
          source: committed, selection: identity(), until: performance.now() + 250,
        };
        return;
      }
      claim(side);
    }, { passive: true });
    pane.addEventListener('pointerdown', event => {
      pendingNestedWheel = null;
      if (!nestedScroller(event.target, pane)) claim(side);
    }, { passive: true });
    pane.addEventListener('keydown', event => {
      pendingNestedWheel = null;
      if (side === 'editor' && event.key === ' ') return;
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) claim(side);
    });
    pane.addEventListener('scroll', event => {
      if (event.target !== pane) return;
      if (!usable()) { pendingNestedWheel = null; return; }
      const last = side === 'editor' ? lastEditor : lastPreview;
      if (Math.abs(pane.scrollTop - last) < .5) return; // Horizontal scrolling is independent.
      const intent = pendingNestedWheel;
      if (intent && performance.now() > intent.until) pendingNestedWheel = null;
      else if (intent?.side === side && intent.source === committed && intent.selection === identity() &&
          (pane.scrollTop - intent.top) * intent.direction > .5) claim(side);
      if (deferPassiveSync) return;
      if (!owner) owner = side;
      if (side !== owner) return; // A follower never takes ownership from a scroll event.
      stats.scrolls++;
      schedule();
    }, { passive: true });
  }
  document.fonts?.addEventListener('loadingdone', invalidate);
  return {
    source: text => new Source(text),
    preparePlainPreviewUpdate,
    rebaseTablePreview,
    matchesSource(text) { return committed?.original === text && committed.selection === identity(); },
    readySource(text) { return !!usable() && committed.original === text; },
    bindReadingPresentation,
    publishTextSource,
    captureVisibleText, viewBookmarkText, viewBookmarkDiagram,
    prepareModeTextCorrespondence,
    beginEditPublicationProof, endEditPublicationProof,
    resolveVisibleText,
    isTextLocationCurrent,
    start() { pendingSource = true; clearGeometry(); },
    commit(source, { textPending = false } = {}) {
      pendingNestedWheel = null;
      if (committed?.selection !== source.selection && !deferPassiveSync) {
        resumePassiveSync();
        owner = 'preview';
      }
      committed = source;
      for (const [table, receipt] of source.editableTables) {
        tableReceipts.set(table, { ...receipt, presented: tablePresentation(table) });
      }
      pendingSource = false;
      sourceTextReceipts.delete(source);
      if (!textPending) sealTextSource(source);
      observe();
      invalidate();
    },
    changed() { pendingSource = true; clearGeometry(); claim('editor'); },
    reset() { resetScrollState(); },
    retirePreview(failed) {
      releasePreviewBindings(committed);
      if (failed !== committed) releasePreviewBindings(failed);
      resetScrollState();
      resize.disconnect();
      mutations.disconnect();
      observing = false;
      dirty = false;
    },
    enter(deferSync = false) {
      pendingNestedWheel = null;
      // Layout can move either pane after entry without any input to drive sync.
      resumePassiveSync();
      deferPassiveSync = deferSync;
      owner = deferSync ? null : 'preview';
      lastEditor = lastPreview = 0;
      observe();
      invalidate();
      return !!committed && committed.source === editor.value && committed.selection === identity() && !pendingSource;
    },
    positionEditEntry,
    positionPresentation,
    leave() {
      resumePassiveSync();
      owner = null;
      clearGeometry();
      resize.disconnect();
      mutations.disconnect();
      observing = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      mirror?.remove();
      mirror = null;
      mirrorText = mirrorKey = mirrorOffsets = null;
      sourceMarkers = [];
    },
    previewNavigation() { claim('preview'); schedule(); },
    isCurrentSource(text) { return !!usable() && committed.source === text; },
    captureTextRange,
    sealTextSource,
    captureTableDecoration(table) { return tablePresentation(table); },
    noteTableProjection(table, canonical, before) {
      const receipt = tableReceipts.get(table);
      if (!receipt || !table.isConnected || !preview.contains(table)) return false;
      tableReceipts.set(table, { ...receipt, canonical, presented: tablePresentation(table) });
      return true;
    },
    sealTableDecoration(source, table, before) {
      const receipt = source?.editableTables.get(table), sealed = tableReceipts.get(table);
      if (!receipt || source !== committed || source.selection !== identity() || source.source !== editor.value ||
          !table.isConnected || !preview.contains(table) || sealed?.presented !== before) return false;
      tableReceipts.set(table, { ...receipt, presented: tablePresentation(table) });
      return true;
    },
    sourceLineAt,
    tableSource(table) {
      if (!usable() || committed.source !== editor.value || !table.isConnected ||
          !preview.contains(table)) return null;
      const receipt = committed.editableTables.get(table);
      const sealed = tableReceipts.get(table);
      return receipt && sealed?.presented === tablePresentation(table)
        ? { start: receipt.start, end: receipt.end } : null;
    },
    invalidate,
    diagnostics() {
      return { ready: !!usable() && anchors.length > 0, pendingGeometry: dirty || !!frame, owner, anchors: anchors.length,
        lastReadingCaptureFailure, tablePreviewRefusal,
        pendingSource, builds: stats.builds, scrolls: stats.scrolls, writes: stats.writes,
        matchesSource: committed?.source === editor.value, selection: identity(),
        mappedSelection: committed?.selection ?? null,
        lastBuildMs: stats.lastBuildMs,
        lastBuildPhases: stats.lastBuildPhases,
        textGroups: committed?.textGroups.length || 0,
        mappingWarnings: committed ? [...committed.warnings] : [],
        buildMs: stats.buildMs?.slice() || [],
        callbacks: stats.callbacks.slice() };
    },
  };
};
