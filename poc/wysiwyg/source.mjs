import { Lexer } from 'marked';
import { Fragment, Schema } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { imageMarkdown, standaloneImage } from './images.mjs';

export const schema = new Schema({
  nodes: {
    doc: { content: '(section|opaque)+' },
    section: {
      attrs: { id: { default: -1 } }, content: 'block+', isolating: true,
      toDOM: () => ['section', 0],
    },
    opaque: {
      attrs: { label: {}, excerpt: {} }, atom: true,
      toDOM: ({ attrs }) => ['aside', { class: 'opaque', contenteditable: 'false' },
        ['strong', `${attrs.label} - read only`], ['pre', attrs.excerpt]],
    },
    paragraph: { group: 'block', content: 'text*', toDOM: () => ['p', 0] },
    heading: {
      group: 'block', attrs: { level: {} }, content: 'text*', defining: true,
      toDOM: ({ attrs }) => [`h${attrs.level}`, 0],
    },
    bullet_list: { group: 'block', content: 'list_item+', toDOM: () => ['ul', 0] },
    ordered_list: {
      group: 'block', attrs: { order: { default: 1 } }, content: 'list_item+',
      toDOM: ({ attrs }) => ['ol', { start: attrs.order }, 0],
    },
    list_item: { content: 'paragraph', defining: true, toDOM: () => ['li', 0] },
    code_block: {
      group: 'block', attrs: { lang: { default: '' } }, content: 'text*',
      marks: '', code: true, defining: true,
      toDOM: () => ['pre', ['code', 0]],
    },
    text: {},
  },
  marks: {
    strong: { toDOM: () => ['strong', 0] },
    em: { toDOM: () => ['em', 0] },
    code: { code: true, excludes: '_', inclusive: false, toDOM: () => ['code', 0] },
  },
});

const { nodes, marks } = schema;
const entity = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi;
const invalidText = /[\u0000-\u0009\u000b-\u001f\u007f]/;
const eols = /\r\n?|\n/g;
const blockGap = '\n\n';
const listSpace = '&#32;';
const emptyListSpace = '&#x20;';
const listGraphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const encodeListLeadingSpaces = text => text.replace(/^ +/, spaces => listSpace.repeat(spaces.length));
const recordIndex = records => records?.map(({ from, to, token, listText, listLinks }) =>
  ({ from, to, type: token.type, ...(listText && { listText, listLinks }) }));

function listLineEnd(source, end) {
  while (source[end] === ' ') end++;
  return end;
}

// Align one exact physical line per editable row. Split lists can also have
// separate one-line prose blocks (read-only) and multiple child list runs.
function listTextPlan(token, raw, split = false) {
  if (token.type !== 'list' ||
      !split && !token.items.some(item => item.task || item.tokens.some(t => t.type === 'list' ||
        t.type === 'text' && t.tokens?.some(child => child.type === 'link'))) &&
      !token.items.some(item => /^(?: {1,3}\S|(?:[+*]|\d{1,9}\))(?: |$))/.test(item.raw)) &&
      !(token.items.length===1 && /^\d{1,9}\.[ \t]*(?:[A-Za-z0-9 ,.!?:;'()-]*)$/.test(token.items[0].raw.trimEnd()))) return null;
  const lines = raw.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g);
  let run = 0, separated = false;
  function nextLine() {
    let line = lines.next().value;
    if (split) {
      while (line?.[0] && !line[0].trim()) line = lines.next().value;
    }
    return line;
  }
  function walk(list) {
    if (list.loose && !split) return null;
    const items = [];
    for (const item of list.items) {
      const line = nextLine();
      const lineText = line?.[0].replace(/(?:\r\n?|\n)$/, '') ?? '';
      const marker = /^( *)([-+*]|\d{1,9}[.)])( |$)/.exec(lineText);
      if (!marker) return null;
      let from = marker[0].length;
      const tokens = split ? item.tokens.filter(t => t.type !== 'space') : item.tokens.slice();
      const looseBody = split && item.task && tokens[0]?.type === 'paragraph' ? tokens[0] : null;
      const box = looseBody ? looseBody.tokens[0] : item.task ? tokens.shift() : null;
      if (item.task) {
        if (box?.type !== 'checkbox' || !line[0].startsWith(box.raw, from)) return null;
        from += box.raw.length;
      }
      const content = from;
      let body = tokens[0]?.type === 'text' || split && tokens[0]?.type === 'paragraph' ? tokens.shift() : null;
      if (looseBody) body = { ...body, text: body.text.slice(box.raw.length), tokens: body.tokens.slice(1) };
      if (!body && tokens[0]?.type === 'space' && from === lineText.length) tokens.shift();
      const [child, extra] = tokens;
      if ((!split && (extra || child && child.type !== 'list')) || !lineText.startsWith(body?.text ?? '', from)) return null;
      const parts = [];
      // A payload preserves checkboxes, nested dashes and one-line lists that
      // would merge into the preceding block as bare markers.
      const emptySpace = box || marker[2] === '-' && marker[1] || !line.index && lineText.length === raw.length;
      const placeholder = emptySpace && lineText.slice(content) === emptyListSpace ? emptyListSpace : '';
      if (placeholder) from = lineText.length;
      for (const part of placeholder ? [] : body?.tokens ?? []) {
        const escaped = !parts.length && /^(?:&#32;)+/.exec(part.raw)?.[0];
        const rest = part.raw.slice(escaped?.length ?? 0);
        if (part.type === 'text' && part.raw === part.text && part.text.trim() && !rest.match(entity)) {
          const leading = escaped ? escaped.length / listSpace.length : 0;
          parts.push({ run: run++, from: line.index + from, text: ' '.repeat(leading) + rest, ...(leading && { leading }) });
        } else if (part.type === 'link' && part.tokens.length === 1 &&
            part.tokens[0].type === 'text' && part.tokens[0].raw === part.text) {
          if (!parts.length) parts.push({ run: run++, from: line.index + from, text: '', painted: '', beforeLink: true });
          parts.push({ raw: part.raw, href: part.href, title: part.title, label: part.text });
        } else return null;
        if (!line[0].startsWith(part.raw, from)) return null;
        from += part.raw.length;
      }
      const tail = lineText.slice(from);
      if (/[^ ]/.test(tail) || tail && parts.at(-1)?.run == null) return null;
      if (!parts.length && (!body || placeholder)) {
        parts.push({ run: run++, from: line.index + content, text: '', painted: body ? ' ' : '',
          placeholder, fill: marker[3] ? '' : ' ' });
      } else if (!parts.length) return null;
      if (tail) {
        // Marked trims spaces from the final item. Keep the exact authored
        // suffix available at the caret so typing the next word can continue.
        const last = parts.at(-1);
        last.painted ??= last.text;
        last.text += tail;
      }
      let nested = null, following;
      if (split) {
        following = [];
        if (extra || child?.type === 'paragraph') separated = true;
        for (const token of tokens) {
          if (token.type === 'list') {
            const list = walk(token);
            if (!list) return null;
            following.push({ list });
          } else if (token.type === 'paragraph' && !token.text.includes('\n') &&
              listInline(token.tokens) !== null) {
            const prose = nextLine();
            if (!prose || prose[0].trim() !== token.text.trim()) return null;
            const text = prose[0].replace(/(?:\r\n?|\n)$/, '');
            following.push({ prose: listInline(token.tokens),
              line: { to: prose.index + text.length, ending: prose[0].slice(text.length) } });
          } else return null;
        }
      } else {
        nested = child ? walk(child) : null;
        if (child && !nested) return null;
      }
      items.push({ checked: box?.checked ?? null, parts, nested, ...(split && { following }), line: {
        from: line.index, to: line.index + lineText.length, content: line.index + content,
        indent: marker[1], marker: marker[2], ending: line[0].slice(lineText.length),
      } });
    }
    return { ordered: list.ordered, start: list.start, items, ...(split && { split, loose: list.loose }) };
  }
  const plan = walk(token);
  return plan && (!split || separated || token.loose) && !nextLine()?.[0] ? plan : null;
}

export function listTextLocation(plan, run, path = [], route = []) {
  for (const [index, item] of plan.items.entries()) {
    const part = item.parts.find(part => part.run === run);
    if (part) return { plan, index, item, part, path, route };
    const nested = item.nested && listTextLocation(item.nested, run, [...path, index],
      [...route, { index }]);
    if (nested) return nested;
    for (const [slot, { list }] of (item.following ?? []).entries()) {
      const nested = list && listTextLocation(list, run, [...path, index], [...route, { index, slot }]);
      if (nested) return nested;
    }
  }
  return null;
}

function listTextShape(plan, edit) {
  return {
    ordered: plan.ordered, start: plan.start,
    items: plan.items.flatMap(item => {
      const changed = edit?.(item);
      return (changed ?? [item]).map(({ checked, parts, nested, following }) => ({
        checked, parts: parts.flatMap(part => part.run == null ? [part] : part.text ? [part.text] : []),
        nested: nested && listTextShape(nested, edit),
        ...(following && { following: following.map(entry => entry.list ?
          { list: listTextShape(entry.list, edit) } : { prose: entry.prose }) }),
      }));
    }),
  };
}

function lastListTextLine(item) {
  const last = item.following?.at(-1);
  const nested = last?.list ?? item.nested;
  return nested ? lastListTextLine(nested.items.at(-1)) : last?.line ?? item.line;
}

function listTextOffset(part, offset) {
  return part.from + offset + Math.min(offset, part.leading ?? 0) * (listSpace.length - 1);
}

function listTextSpelling(part) {
  const leading = part.leading ?? 0;
  return part.placeholder || listSpace.repeat(leading) + part.text.slice(leading);
}

function listInline(tokens, prefix = '', indent = 0) {
  const signature = [];
  let text = prefix;
  for (const token of tokens) {
    if (token.type === 'text' && !token.escaped && token.text === token.raw) {
      text += token.raw.slice(indent);
      indent = 0;
    }
    else if (token.type === 'link') {
      signature.push(text, [token.raw, token.href, token.title, token.text]);
      text = '';
    } else return null;
  }
  signature.push(text.replace(/ +$/, ''));
  return JSON.stringify(signature);
}

function listToggleTree(plan, token) {
  return { plan, ordered: plan.ordered, start: plan.start, rows: plan.items.map((item, index) => {
    const tokens = token.items[index].tokens.filter(t => t.type !== 'checkbox' && t.type !== 'space');
    const body = ['text', 'paragraph'].includes(tokens[0]?.type) ? tokens.shift() : null;
    const lead = body?.tokens ?? [];
    const blocks = [{ item, tokens: lead[0]?.type === 'checkbox' ? lead.slice(1) : lead, checked: item.checked }];
    const following = item.following ?? (item.nested ? [{ list: item.nested }] : []);
    for (const [index, { list }] of following.entries()) {
      const token = tokens[index];
      blocks.push(list ? listToggleTree(list, token) :
        { tokens: token.tokens, checked: null, prefix: '', keepIndent: true });
    }
    return { item, blocks };
  }) };
}

function matchListToggle(expected, actual, locate, route = [], tight = false) {
  const blocks = actual.filter(token => token.type !== 'space');
  if (expected.length !== blocks.length) return false;
  return expected.every((block, index) => {
    const token = blocks[index];
    // Tight items paint their first body directly in the LI, not in a P.
    const path = route.length ? [...route, tight ? index - 1 : index] : route;
    if ('rows' in block) {
      return token.type === 'list' && block.ordered === token.ordered && block.start === token.start &&
        block.rows.length === token.items.length && block.rows.every((row, i) => {
          const item = token.items[i];
          const checked = row.blocks[0].checked;
          const content = item.tokens.filter(t => t.type !== 'checkbox' && t.type !== 'space');
          const hasBody = ['text', 'paragraph'].includes(content[0]?.type);
          const noBody = !row.blocks[0].tokens.length && !hasBody;
          if (noBody) locate.set(row.item, { route: [...path, i, -1], prefix: 0 });
          const expected = noBody ? row.blocks.slice(1) : row.blocks;
          return (item.task ? item.checked : null) === checked &&
            matchListToggle(expected, content, locate, [...path, i], !token.loose && hasBody);
        });
    }
    if (token.type !== (tight && index === 0 ? 'text' : 'paragraph') || !token.tokens) return false;
    const checkbox = token.tokens[0]?.type === 'checkbox';
    const indent = block.prefix == null || block.keepIndent ? 0 : /^ */.exec(token.text)[0].length;
    const body = listInline(token.tokens.slice(Number(checkbox)), '', indent);
    if (body === null || body !== listInline(block.tokens, block.prefix)) return false;
    if (block.item)             if (block.item) locate.set(block.item, { route: path,
      prefix: indent + (block.prefix?.length ?? (block.checked !== null ? 1 : 0)),
      beforeLink: block.prefix == null && block.item.parts[0]?.beforeLink });
    return true;
  });
}

function planListToggle(source, at, record, token, anchor, head, ordered, marker, leadingGap) {
  const a = listTextLocation(record.listText, anchor.run), b = listTextLocation(record.listText, head.run);
  const valid = (location, { offset }) => location && Number.isInteger(offset) && offset >= 0 &&
    offset <= location.part.text.length && source.startsWith(listTextSpelling(location.part), at + location.part.from);
  if (!valid(a, anchor) || !valid(b, head) || a.plan !== b.plan) return null;
  const tree = listToggleTree(record.listText, token);
  const find = (tree, parent, index) => {
    if (tree.plan === a.plan) return { target: tree, parent, index };
    for (const row of tree.rows) {
      for (const [index, block] of row.blocks.entries()) {
        const match = block.rows && find(block, row.blocks, index);
        if (match) return match;
      }
    }
  };
  const { target, parent, index: childIndex } = find(tree);
  const pointOffset = ({ item, part }, point, painted = false) =>
    item.parts.slice(0, item.parts.indexOf(part)).reduce((offset, piece) => offset + (piece.label ?? piece.text).length,
      Math.min(point.offset, (painted ? part.painted ?? part.text : part.text).length));
  const [start, end] = a.index <= b.index ? [a, b] : [b, a];
  let first = start.index, last = end.index;
  if (first < last) {
    const [s, e] = start === a ? [anchor, head] : [head, anchor];
    const size = start.item.parts.reduce((length, part) => length + (part.label ?? part.text).length, 0);
    if (size && pointOffset(start, s) === size) first++;
    if (pointOffset(end, e) === 0) last--;
  }
  if (first > last) return null;
  const unwrap = ordered === target.ordered;
  const selected = target.rows.slice(first, last + 1);
  const edits = new Map();
  const separate = line => {
    const end = at + line.from;
    const ending = /(?:\r\n|\r|\n)$/.exec(source.slice(Math.max(0, end - 2), end))?.[0];
    if (!ending) return;
    let prior = end - ending.length - 1;
    while (source[prior] === ' ' || source[prior] === '\t') prior--;
    if (source[prior] !== '\r' && source[prior] !== '\n') {
      edits.set(line.from, { from: line.from, to: line.from, insert: ending });
    }
  };
  const replace = (line, to, insert) => {
    const from = line.from + line.indent.length;
    const gap = edits.get(line.from);
    if (gap && from === line.from) edits.set(from, { from, to, insert: gap.insert + insert });
    else edits.set(from, { from, to, insert });
  };
  const left = first ? { ...target, rows: target.rows.slice(0, first) } : null;
  const right = last + 1 < target.rows.length ? { ...target, rows: target.rows.slice(last + 1),
    start: target.ordered ? target.start + last + 1 : '' } : null;
  if (right?.ordered && right.start > 999999999) return null;
  const middle = [];
  for (const [index, row] of selected.entries()) {
    const { item } = row, { line } = item;
    const from = line.from + line.indent.length;
    const afterMarker = from + line.marker.length;
    const afterSpace = afterMarker + Number(source[at + afterMarker] === ' ');
    if (unwrap) {
      if (item.parts.every(part => !part.label && !part.text.trim()) &&
          (selected.length !== 1 || anchor.offset !== head.offset || anchor.offset !== 0)) return null;
      const prefix = source.slice(at + afterSpace, at + line.content);
      if (parent || left || index || leadingGap) separate(line);
      replace(line, afterSpace, '');
      middle.push({ ...row.blocks[0], prefix, checked: null });
      for (const child of row.blocks.slice(1)) {
        if (!child.rows) return null;
        separate(child.rows[0].item.line);
        middle.push(child);
      }
    } else {
      if (!parent && left && !index) separate(line);
      const next = ordered ? `${index + 1}${marker}` : marker;
      replace(line, afterMarker, next);
      const child = row.blocks.slice(1).find(block => block.rows);
      const childLine = child?.rows[0]?.item.line;
      const shift = childLine && Math.max(0, line.indent.length + next.length + 1 - childLine.indent.length);
      if (shift) {
        const indent = block => {
          if (!block.rows) return;
          for (const nested of block.rows) {
            const line = nested.item.line;
            edits.set(line.from, { from: line.from, to: line.from, insert: ' '.repeat(shift) });
            for (const deeper of nested.blocks.slice(1)) indent(deeper);
          }
        };
        // A wider ordered marker must not turn authored nested rows into siblings.
        for (const block of row.blocks.slice(1)) indent(block);
      }
    }
  }
  if (!unwrap) middle.push({ ordered, start: ordered ? 1 : '', rows: selected });
  if (right) {
    const { line } = right.rows[0].item;
    if (unwrap || !parent) separate(line);
    if (right.ordered && Number.parseInt(line.marker, 10) !== right.start) {
      replace(line, line.from + line.indent.length + line.marker.length, `${right.start}${line.marker.at(-1)}`);
    }
  }
  const chunks = [left, ...middle, right].filter(Boolean);
  if (parent) {
    parent.splice(childIndex, 1, ...chunks);
  }
  const expected = parent ? [tree] : chunks;
  const endAt = listLineEnd(source, record.to);
  let raw = '', cursor = at;
  for (const { from, to, insert } of [...edits.values()].sort((x, y) => x.from - y.from)) {
    raw += source.slice(cursor, at + from) + insert;
    cursor = at + to;
  }
  raw += source.slice(cursor, endAt);
  const edge = (location, point) => {
    if (location.index < first) return { item: selected[0].item, offset: 0, painted: 0, preferNext: true };
    if (location.index > last) {
      const item = selected.at(-1).item;
      const size = painted => item.parts.reduce((sum, part) =>
        sum + (part.label ?? (painted ? part.painted : null) ?? part.text).length, 0);
      return { item, offset: size(false), painted: size(true) };
    }
    return { item: location.item, offset: pointOffset(location, point), painted: pointOffset(location, point, true),
      preferNext: point.offset === 0 && !location.part.beforeLink };
  };
  return { raw, endAt, expected, unwrap, firstAt: at + (edits.get(0)?.insert.match(/^(?:\r\n?|\n)/)?.[0].length ?? 0),
    a: edge(a, anchor), b: edge(b, head) };
}

// Marked sees LF. Only CRLF changes offset width; all positions still refer to
// the original, including a BOM and gaps between lexer-owned blocks.
function scan(source, links) {
  const bom = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const body = source.slice(bom);
  const text = body.replace(/\r\n?/g, '\n');
  let offsets;
  if (body.length !== text.length) {
    offsets = new Uint32Array(text.length + 1);
    for (let i = 0, raw = bom; i <= text.length; i++, raw++) {
      offsets[i] = raw;
      if (source[raw] === '\r' && source[raw + 1] === '\n') raw++;
    }
  }
  const at = i => offsets ? offsets[i] : bom + i;
  const records = [];
  let cursor = 0;
  let tokens;
  if (links) {
    const lexer = new Lexer({ gfm: true });
    Object.assign(lexer.tokens.links, links);
    tokens = lexer.lex(text);
  } else tokens = Lexer.lex(text, { gfm: true });
  for (const token of tokens) {
    if (!token.raw || !text.startsWith(token.raw, cursor)) return null;
    const start = cursor;
    cursor += token.raw.length;
    if (token.type !== 'space') {
      const raw = token.raw.replace(/\n+$/, '');
      const from = at(start), to = at(start + raw.length);
      const listRaw = token.type === 'list' && source.slice(from, listLineEnd(source, to));
      const listText = listRaw && (listTextPlan(token, listRaw) ?? listTextPlan(token, listRaw, true));
      records.push({ from, to, raw, token, ...(listText && { listText, listLinks: tokens.links }) });
    }
  }
  return cursor === text.length ? records : null;
}

function inline(tokens, active = [], out = []) {
  for (const token of tokens) {
    if (token.type === 'strong' || token.type === 'em') {
      if (!inline(token.tokens, marks[token.type].create().addToSet(active), out)) return null;
    } else if (token.type === 'codespan') {
      if (active.length || !token.text.isWellFormed() || invalidText.test(token.text) ||
          codeSpan(token.text) !== token.raw) return null;
      out.push(schema.text(token.text, [marks.code.create()]));
    } else if (token.type === 'text' || token.type === 'escape') {
      const value = token.type === 'text' ? token.text.replace(/&#32;/g, ' ') : token.text;
      if (!value.isWellFormed() || invalidText.test(value) ||
          (token.type === 'text' && (token.text.replace(/&#32;/g, '').match(entity) || token.escaped))) return null;
      if (value) out.push(schema.text(value, active));
    } else return null;
  }
  return out;
}

function block(token) {
  if (token.type === 'paragraph' || token.type === 'heading') {
    const body = inline(token.tokens);
    if (!body) return null;
    return token.type === 'heading' ? nodes.heading.create({ level: token.depth }, body) :
      nodes.paragraph.create(null, body);
  }
  if (token.type === 'list' && !token.loose) {
    const items = [];
    for (const item of token.items) {
      if (item.task || item.tokens.length > 1 ||
          (item.tokens.length && item.tokens[0].type !== 'text')) return null;
      const body = inline(item.tokens[0]?.tokens ?? []);
      if (!body) return null;
      items.push(nodes.list_item.create(null, nodes.paragraph.create(null, body)));
    }
    return token.ordered ? nodes.ordered_list.create({ order: token.start }, items) :
      nodes.bullet_list.create(null, items);
  }
  if (token.type === 'code' && /^[\w+-]*$/.test(token.lang ?? '') && !/^mermaid$/i.test(token.lang)) {
    return nodes.code_block.create({ lang: token.lang ?? '' }, token.text ? schema.text(token.text) : null);
  }
  return null;
}

function codeSpan(text) {
  const length = (text.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length + 1), 1);
  const delimiter = '`'.repeat(length);
  const pad = /^`|`$/.test(text) || /^ .* $/.test(text) && /[^ ]/.test(text) ? ' ' : '';
  return delimiter + pad + text + pad + delimiter;
}

function escapeProse(text) {
  let escaped = text.replace(/[\\`*_[<~]/g, '\\$&').replace(entity, '\\$&');
  if (!/(?:https?|ftp):\/\/|www\.|\S@\S/i.test(escaped)) return escaped;
  // An escaped link can expose a shorter one. Allow more passes on short
  // runs without multiplying work on long paragraphs. Residual links fail
  // exact parsing instead of being silently adopted.
  for (let pass = 0, extra = 4096; pass < 4 || extra >= escaped.length; pass++) {
    if (pass >= 4) extra -= escaped.length;
    const next = Lexer.lexInline(escaped, { gfm: true }).map(token => {
      if (token.type !== 'link') return token.raw;
      return token.href.startsWith('mailto:') ? token.raw.replace('@', '\\@') :
        token.raw.replace(/^(?:(?:https?|ftp):\/\/|www\.)/i, trigger => trigger.replace(/[:.]/, '\\$&'));
    }).join('');
    if (next === escaped) break;
    escaped = next;
  }
  return escaped;
}
const escapeParagraphStart = body => body.replace(/^(#{1,6}(?= |$)|[-+](?= |$)|>|-(?=(?: *-){2,} *$))/, '\\$&')
  .replace(/^(\d{1,9})([.)])(?= |$)/, '$1\\$2');

function serializeInline(node, paragraphStart = true) {
  let previous = [];
  const frames = [{ body: '' }];
  function close() {
    const { mark, body, nestedStrong } = frames.pop();
    const parent = frames.at(-1);
    if (mark.type === marks.code) {
      parent.body += codeSpan(body);
      return;
    }
    let marker = mark.type === marks.strong ? '**' : '*';
    if (nestedStrong && mark.type === marks.em) {
      // Asterisks bordering an intraword inner run can swallow the outer
      // italic. Change only this wrapper, and use the same rule on reopen.
      const isItalic = delimiter => {
        const raw = delimiter + body + delimiter;
        const tokens = Lexer.lexInline(raw, { gfm: true });
        return tokens.length === 1 && tokens[0].type === 'em' && tokens[0].raw === raw;
      };
      if (!isItalic('*') && isItalic('_')) marker = '_';
    }
    parent.body += marker + body + marker;
    if (mark.type === marks.strong) parent.nestedStrong = true;
  }
  const runEnds = [];
  let following = new Map();
  for (let i = node.childCount - 1; i >= 0; i--) {
    following = new Map(node.child(i).marks.map(mark => [mark.type, following.get(mark.type) ?? i]));
    runEnds[i] = following;
  }
  node.forEach((part, offset, index) => {
    // Keep continuing outer marks open; when marks start together, put the
    // longer run outside so a contained mark doesn't split its neighbor.
    const active = previous.filter(mark => mark.isInSet(part.marks));
    const opening = part.marks.filter(mark => !mark.isInSet(active))
      .sort((a, b) => runEnds[index].get(b.type) - runEnds[index].get(a.type));
    const stack = active.concat(opening);
    let shared = 0;
    while (shared < stack.length && previous[shared]?.eq(stack[shared])) shared++;
    while (frames.length > shared + 1) close();
    for (const mark of stack.slice(shared)) frames.push({ mark, body: '' });
    if (marks.code.isInSet(part.marks)) {
      frames.at(-1).body += part.text;
      previous = stack;
      return;
    }
    let text = escapeProse(part.text);
    const next = node.maybeChild(index + 1)?.marks ?? [];
    if (!offset || shared < stack.length) text = text.replace(/^ +/, spaces);
    if (!node.maybeChild(index + 1) || stack.some(mark => !mark.isInSet(next))) {
      const trailing = edgeRun(text, ' ', true);
      if (trailing) text = text.slice(0, -trailing) + '&#32;'.repeat(trailing);
    }
    frames.at(-1).body += text;
    previous = stack;
  });
  while (frames.length > 1) close();
  const body = frames[0].body;
  return paragraphStart ? escapeParagraphStart(body) : body;
}

function spaces(value) {
  return '&#32;'.repeat(value.length);
}

const spaceEntity = '&#32;';

function edgeRun(text, unit, end = false) {
  let length = 0;
  while (length + unit.length <= text.length && (end ?
    text.endsWith(unit, text.length - length) : text.startsWith(unit, length))) length += unit.length;
  return length;
}

function spellEdgeCounts(canonical, leftLimit, rightLimit) {
  const left = Math.min(leftLimit, edgeRun(canonical, spaceEntity) / spaceEntity.length);
  const right = Math.min(rightLimit, edgeRun(canonical, spaceEntity, true) / spaceEntity.length,
    Math.floor(canonical.length / spaceEntity.length) - left);
  return ' '.repeat(left) + canonical.slice(left * spaceEntity.length, canonical.length - right * spaceEntity.length) +
    ' '.repeat(right);
}

function spellEdges(raw, canonical, keepStart = true, keepEnd = true) {
  return spellEdgeCounts(canonical, keepStart ? edgeRun(raw, ' ') : 0, keepEnd ? edgeRun(raw, ' ', true) : 0);
}

function canonicalParagraph(raw) {
  // Splitting a selected range can leave literal spaces that the author did
  // not select. Only equivalent prose can reopen with that spelling.
  const left = edgeRun(raw, ' '), right = Math.min(edgeRun(raw, ' ', true), raw.length - left);
  return spaceEntity.repeat(left) + raw.slice(left, raw.length - right) + spaceEntity.repeat(right);
}

export function partialListRange({ $from, $to }, type) {
  if ($from.depth !== 2 || $to.depth !== 2 || $from.sameParent($to) ||
      $from.node(1) !== $to.node(1) ||
      !$from.parentOffset && $to.parentOffset === $to.parent.content.size) return undefined;
  const section = $from.node(1);
  let first = $from.index(1), last = $to.index(1);
  if ($from.parentOffset === $from.parent.content.size) first++;
  if (!$to.parentOffset) last--;
  if (first > last) return null;
  const items = [];
  let prefix = null, suffix = null;
  for (let i = first; i <= last; i++) {
    const paragraph = section.child(i);
    if (paragraph.type !== nodes.paragraph) return null;
    const start = i === $from.index(1) ? $from.parentOffset : 0;
    const end = i === $to.index(1) ? $to.parentOffset : paragraph.content.size;
    if (start) prefix = paragraph.copy(paragraph.content.cut(0, start));
    if (end < paragraph.content.size) suffix = paragraph.copy(paragraph.content.cut(end));
    const item = paragraph.copy(paragraph.content.cut(start, end));
    if (item.textContent.includes('\n')) return null;
    items.push(nodes.list_item.create(null, item));
  }
  const list = type.create(null, items);
  return { first, last, prefix, suffix, list,
    blocks: Fragment.fromArray([prefix, list, suffix].filter(Boolean)) };
}

const isList = node => node.type === nodes.bullet_list || node.type === nodes.ordered_list;
const listMarker = (list, index) => list.type === nodes.bullet_list ? '-' : `${list.attrs.order + index}.`;

function serializeBlock(node) {
  switch (node.type.name) {
    case 'paragraph': return serializeInline(node);
    case 'heading': return `${'#'.repeat(node.attrs.level)} ${serializeInline(node)}`;
    case 'bullet_list':
    case 'ordered_list': {
      const lines = [];
      node.forEach((item, _, i) => {
        const marker = listMarker(node, i);
        const body = serializeInline(item.firstChild);
        lines.push(body ? `${marker} ${body}` : marker);
      });
      return lines.join('\n');
    }
    case 'code_block': {
      const length = (node.textContent.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length + 1), 3);
      const fence = '`'.repeat(length);
      return `${fence}${node.attrs.lang}\n${node.textContent}\n${fence}`;
    }
    default: throw new Error(`Unexpected section block: ${node.type.name}`);
  }
}

function label(record) {
  const { token } = record;
  if (token.type === 'table') return 'Table';
  if (token.type === 'code' && /^mermaid(?:\s|$)/i.test(token.lang ?? '')) return 'Mermaid';
  if (token.type === 'html') return 'Raw HTML/CSS';
  if (token.type === 'def') return 'Link definition';
  if (standaloneImage(record)) return 'Image';
  return `Unsupported ${token.type}`;
}

function opaque(name, raw) {
  return nodes.opaque.create({ label: name, excerpt: raw.length > 240 ? `${raw.slice(0, 240)}...` : raw });
}

function open(source, opaqueRanges, records = scan(source)) {
  const protectedSource = opaqueRanges?.(source) ?? [];
  const owners = [];
  let children;
  if (!records) {
    children = [opaque('Unmapped document', source)];
  } else if (!records.length) {
    const from = source.charCodeAt(0) === 0xfeff ? 1 : 0;
    owners.push({ from, to: from, first: 0, count: 0 });
    children = [nodes.section.create({ id: 0 }, nodes.paragraph.create())];
  } else {
    children = records.map((record, id) => {
      const original = source.slice(record.from, record.to);
      if (protectedSource.some(range => range.from < record.to && range.to > record.from)) {
        return opaque('Protected Markaloo source', original);
      }
      const projected = block(record.token);
      const serialized = projected && serializeBlock(projected);
      if (projected && (serialized === record.raw ||
          projected.type === nodes.paragraph && serialized === canonicalParagraph(record.raw)) &&
          (isList(projected) || new Set(original.match(eols)).size <= 1)) {
        owners[id] = { from: record.from, to: record.to, first: id, count: 1 };
        return nodes.section.create({ id }, projected);
      }
      return opaque(label(record), original);
    });
  }
  return { source, records: recordIndex(records), owners,
    state: EditorState.create({ doc: nodes.doc.create(null, children) }) };
}

function sameRecords(before, after, oldStart, newStart, length, delta) {
  for (let i = 0; i < length; i++) {
    const old = before[oldStart + i], next = after[newStart + i];
    if (!next || old.from + delta !== next.from || old.to + delta !== next.to ||
        old.type !== next.token.type) return false;
  }
  return true;
}

function minimalSplice(from, original, replacement) {
  let start = 0, end = 0;
  while (start < original.length && original[start] === replacement[start]) start++;
  while (end < original.length - start && end < replacement.length - start &&
      original[original.length - end - 1] === replacement[replacement.length - end - 1]) end++;
  // Do not publish half a surrogate or half of a CRLF as a splice boundary.
  const splits = (text, index) => /[\ud800-\udbff]/.test(text[index - 1]) &&
    /[\udc00-\udfff]/.test(text[index]) || text[index - 1] === '\r' && text[index] === '\n';
  if (splits(original, start) || splits(replacement, start)) start--;
  if (splits(original, original.length - end) || splits(replacement, replacement.length - end)) end--;
  return { from: from + start, to: from + original.length - end,
    insert: replacement.slice(start, replacement.length - end) };
}

// Letters, combining marks and emoji are literal prose; ASCII Markdown
// punctuation stays excluded so a local edit cannot create another token.
const plainLine = /^(?:&#32;)*(?:[\p{L}\p{N}\p{Extended_Pictographic}])[\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\uFE0E\uFE0F\u20E3 ,'.:;?()/-]*(?:&#32;)*$/u;
export const plainProse = text => plainLine.test(text);
const blankBefore = /(?:\r\n|\r(?!\n)|\n){2}$/;
const blankAfter = /^(?:\r\n|\r(?!\n)|\n){2}/;
const flatListLine = /^(?:[-+*]|\d{1,9}[.)])(?: [\p{L}\p{N}][\p{L}\p{N} ,.!?:;'()-]*(?:&#32;)*)?$/u;
// A sole empty ordered marker can safely own an escaped list/heading opener
// or a painted space. The isolated lexer still proves the exact item node.
const emptyOrderedLiteral = /^\d{1,9}\. (?:\\[-+>#]|&#32;)$/;
const literalList = raw => raw.length <= 4096 &&
  (emptyOrderedLiteral.test(raw) || raw.split(/\r\n?|\n/).every(line => !line.endsWith(' ') && flatListLine.test(line)));

function blankBounded(source, from, to, allowTerminalEol = false) {
  const bom = Number(source.charCodeAt(0) === 0xfeff);
  return (from === bom || blankBefore.test(source.slice(Math.max(bom, from - 4), from))) &&
    (to === source.length || blankAfter.test(source.slice(to, to + 4)) ||
      allowTerminalEol && source.length - to <= 2 && /^(?:\r\n|[\r\n])$/.test(source.slice(to)));
}

function listTextOnly(plan) {
  return !!plan && plan.items.every(item => !item.following?.some(entry => entry.prose != null) &&
    (!item.nested || listTextOnly(item.nested)) &&
    (!item.following || item.following.every(entry => !entry.list || listTextOnly(entry.list))));
}

function rebaseSingleRecord(records, first, delta, type = records[first].type) {
  return delta === 0 && records[first].type === type ? records : records.map((record, index) => index < first ? record :
    index === first ? { ...record, type, to: record.to + delta } :
      { ...record, from: record.from + delta, to: record.to + delta });
}

function adjacentList(source, record, neighbor) {
  if (neighbor?.type !== 'list') return false;
  const marker = entry => {
    const raw = source.slice(entry.from, entry.to);
    return /^ {0,3}[-+*](?: |$)/.test(raw) ? 'bullet' : 'ordered';
  };
  return marker(record) === marker(neighbor);
}

function validateLocal(current, owner, changed, original, replacement) {
  const { source, records } = current;
  const { from, to, first, count } = owner;
  if (count !== 1 || changed.childCount !== 1) return null;
  const { type } = records[first];
  const nextType = changed.firstChild.type.name;
  const marker = (kind, raw) => kind === 'heading' ? /^#{1,6} /.exec(raw)?.[0] : kind === 'paragraph' ? '' : null;
  const before = marker(type, original), after = marker(nextType, replacement);
  if (before == null || after == null) return null;
  const originalText = original.slice(before.length), replacementText = replacement.slice(after.length);
  if (!plainLine.test(originalText) || !plainLine.test(replacementText) ||
      before !== after && originalText !== replacementText ||
      !blankBounded(source, from, to, true)) return null;
  // Blank boundaries isolate ordinary edits and marker-only Style changes;
  // neither spelling can introduce a reference or consume adjacent blocks.
  const local = scan(replacement);
  if (local?.length !== 1 || local[0].token.type !== nextType ||
      local[0].from !== 0 || local[0].to !== replacement.length ||
      !block(local[0].token)?.eq(changed.firstChild)) return null;
  return rebaseSingleRecord(records, first, replacement.length - original.length, nextType);
}

function validateLocalCode(current, { from, to, first, count }, changed, original, replacement, expandShortcodes) {
  if (count !== 1 || changed.childCount !== 1 || current.records[first]?.type !== 'code' ||
      changed.firstChild.type !== nodes.code_block || changed.firstChild.attrs.lang ||
      !blankBounded(current.source, from, to, true)) return null;
  const fence = raw => /^```(\r\n|\r|\n)([\s\S]*?)(\r\n|\r|\n)```$/.exec(raw);
  const before = fence(original), after = fence(replacement);
  if (!before || !after || before[1] !== before[3] || after[1] !== after[3] ||
      before[1] !== after[1] || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(before[2]) ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(after[2])) return null;
  const eol = before[1];
  if (before[2].split(eol).join('').match(/[\r\n]/) || after[2].split(eol).join('').match(/[\r\n]/)) return null;
  if (replacement.includes('```mermaid') || replacement.includes('@@@') ||
      expandShortcodes && expandShortcodes(replacement) !== replacement) return null;
  const local = scan(replacement);
  if (local?.length !== 1 || local[0].token.type !== 'code' || local[0].from !== 0 ||
      local[0].to !== replacement.length || (local[0].token.lang ?? '') !== '' ||
      !block(local[0].token)?.eq(changed.firstChild)) return null;
  return rebaseSingleRecord(current.records, first, replacement.length - original.length);
}

function validateLocalParagraphInSection(current, { from, to, first, count }, before, changed, original, replacement) {
  if (count < 2 || before.childCount !== count || changed.childCount !== count) return null;
  let index = -1;
  for (let i = 0; i < count; i++) {
    if (before.child(i).eq(changed.child(i))) continue;
    if (index !== -1) return null;
    index = i;
  }
  if (index < 0) return null;
  const record = current.records[first + index], old = before.child(index), next = changed.child(index);
  if (record?.type !== 'paragraph' || old.type !== nodes.paragraph || next.type !== nodes.paragraph ||
      old.childCount !== 1 || !old.firstChild.isText || old.firstChild.marks.length ||
      next.childCount !== 1 || !next.firstChild.isText || next.firstChild.marks.length) return null;
  const delta = replacement.length - original.length, start = record.from - from, end = record.to - from;
  const prior = original.slice(start, end), edited = replacement.slice(start, end + delta);
  if (prior.replace(/&#32;/g, ' ') !== old.textContent || edited.replace(/&#32;/g, ' ') !== next.textContent ||
      !plainLine.test(prior) || !plainLine.test(edited) ||
      !blankBounded(current.source, record.from, record.to, true)) return null;
  const local = scan(edited);
  if (local?.length !== 1 || local[0].token.type !== 'paragraph' || local[0].from !== 0 ||
      local[0].to !== edited.length || !block(local[0].token)?.eq(next)) return null;
  return current.records.map((entry, i) => i === first + index ? { ...entry, to: entry.to + delta } :
    i > first + index ? { ...entry, from: entry.from + delta, to: entry.to + delta } : entry);
}

function validateLocalHeadingMarks(current, { from, to, first, count }, before, changed, original, replacement) {
  const { source, records, state: { selection } } = current;
  const old = before.firstChild, next = changed.firstChild;
  if (count !== 1 || records[first].type !== 'heading' || changed.childCount !== 1 ||
      old?.type !== nodes.heading || !old.sameMarkup(next) || old.textContent !== next.textContent ||
      selection.empty || !selection.$from.sameParent(selection.$to) || selection.$from.parent !== old ||
      selection.$from.parentOffset === 0 && selection.$to.parentOffset === old.content.size ||
      !blankBounded(source, from, to, true)) return null;
  const marker = '#'.repeat(old.attrs.level) + ' ';
  if (!original.startsWith(marker) || !replacement.startsWith(marker)) return null;
  const prior = original.slice(marker.length), edited = replacement.slice(marker.length);
  // Only an isolated ATX line whose raw spelling differs in emphasis
  // delimiters can bypass the document lexer. The local parse must still
  // prove how those delimiters nest, including removal and conflicts.
  const emphasisLine = /^[A-Za-z0-9*_][A-Za-z0-9 *_.,:;?/-]*$/;
  if (!emphasisLine.test(prior) || !emphasisLine.test(edited) ||
      prior.replace(/[*_]/g, '') !== edited.replace(/[*_]/g, '')) return null;
  const local = scan(replacement);
  if (local?.length !== 1 || local[0].from !== 0 || local[0].to !== replacement.length ||
      !block(local[0].token)?.eq(next)) return null;
  return rebaseSingleRecord(records, first, replacement.length - original.length);
}

function validateLocalList(current, { from, to, first, count }, changed, original, replacement) {
  const { source, records } = current;
  const following = records[first + 1];
  if (count !== 1 || records[first].type !== 'list' || changed.childCount !== 1 ||
      ![nodes.bullet_list, nodes.ordered_list].includes(changed.firstChild.type) ||
      adjacentList(source, records[first], records[first - 1]) || adjacentList(source, records[first], following) ||
      !blankBounded(source, from, to, true)) return null;
  // Filling an empty marker can pull in an indented block across a blank line.
  if (following && (following.from - to > 4096 ||
      !/^(?:\r\n|\r(?!\n)|\n){2,}[^ \t\r\n]$/.test(source.slice(to, following.from + 1)))) return null;
  // Flat literal item lines cannot extend a neighboring block or introduce
  // a reference, fence, or task. Keep rich and noncanonical lists on the full proof.
  if (!literalList(original) || !literalList(replacement)) return null;
  const local = scan(replacement);
  if (local?.length !== 1 || local[0].from !== 0 || local[0].to !== replacement.length ||
      !block(local[0].token)?.eq(changed.firstChild)) return null;
  return rebaseSingleRecord(records, first, replacement.length - original.length);
}

function validateLocalListConversion(current, { from, to, first, count }, before, changed, original, replacement) {
  // Literal middle-item conversions cannot consume a blank-bounded neighbor.
  // Keep the exact outer list roots and prove the changed roots with a local lexer.
  const list = type => type === nodes.bullet_list || type === nodes.ordered_list;
  const marker = type => type === nodes.bullet_list ? 'bullet' : type === nodes.ordered_list ? 'ordered' : null;
  const neighbor = (record, type) => {
    if (!record || record.type !== 'list' || !marker(type)) return false;
    const raw = current.source.slice(record.from, record.to);
    return (/^ {0,3}[-+*](?: |$)/.test(raw) ? 'bullet' : 'ordered') === marker(type);
  };
  const follower = (end, record) => !record || record.from - end <= 4096 &&
    /^(?:\r\n|\r(?!\n)|\n){2,}[^ \t\r\n]$/.test(current.source.slice(end, record.from + 1));
  const literal = raw => /^[A-Za-z0-9][A-Za-z0-9 ,.!?:;'()/-]*$/.test(raw);
  if (count > 1 && before.childCount === count && changed.childCount === count) {
    let index = -1;
    for (let i = 0; i < count; i++) {
      if (before.child(i).eq(changed.child(i))) continue;
      if (index !== -1) return null;
      index = i;
    }
    if (index < 0 || before.child(index).type !== nodes.paragraph || !list(changed.child(index).type)) return null;
    const record = current.records[first + index], at = record.from - from, end = record.to - from;
    const delta = replacement.length - original.length, raw = replacement.slice(at, end + delta);
    if (!blankBounded(current.source, record.from, record.to, true) || !literal(original.slice(at, end)) ||
        !literalList(raw) || replacement.slice(0, at) !== original.slice(0, at) ||
        replacement.slice(end + delta) !== original.slice(end) ||
        neighbor(current.records[first + index - 1], changed.child(index).type) ||
        neighbor(current.records[first + index + 1], changed.child(index).type) ||
        !follower(record.to, current.records[first + index + 1])) return null;
    const local = scan(raw);
    if (local?.length !== 1 || local[0].from !== 0 || local[0].to !== raw.length ||
        !block(local[0].token)?.eq(changed.child(index))) return null;
    const updated = recordIndex(local)[0];
    const records = current.records.map((entry, i) => i === first + index ?
      { ...updated, from: record.from, to: record.to + delta } :
      i > first + index ? { ...entry, from: entry.from + delta, to: entry.to + delta } : entry);
    return { records, count };
  }
  if (count !== 1 || before.childCount !== 1 || changed.childCount < 1 || changed.childCount > 3 ||
      !blankBounded(current.source, from, to, true)) return null;
  const old = before.firstChild.type, next = [];
  changed.forEach(node => next.push(node.type));
  const unwrapped = list(old) && changed.childCount === 3 && list(next[0]) && next[0] === old &&
    next[1] === nodes.paragraph && list(next[2]) && next[2] === old;
  const wrapped = old === nodes.paragraph && changed.childCount === 1 && list(next[0]);
  if (!unwrapped && !wrapped) return null;
  const local = scan(replacement);
  if (!local?.length || local.length !== changed.childCount || local[0].from !== 0 ||
      local.at(-1).to !== replacement.length || local.some((record, index) => {
        const raw = replacement.slice(record.from, record.to);
        return record.token.type !== (list(next[index]) ? 'list' : 'paragraph') ||
          !block(record.token)?.eq(changed.child(index)) || !(list(next[index]) ? literalList(raw) : literal(raw));
      })) return null;
  if (unwrapped && !literalList(original)) return null;
  if (wrapped && !literal(original)) return null;
  if (neighbor(current.records[first - 1], next[0]) || neighbor(current.records[first + 1], next.at(-1)) ||
      !follower(to, current.records[first + 1])) return null;
  const records = current.records.slice(0, first);
  for (const record of recordIndex(local)) records.push({ ...record, from: from + record.from, to: from + record.to });
  const delta = replacement.length - original.length;
  for (const record of current.records.slice(first + 1)) records.push({ ...record, from: record.from + delta, to: record.to + delta });
  return { records, count: changed.childCount };
}

function validateLocalListInSection(current, { from, to, first, count }, before, changed, original, replacement) {
  if (count < 2 || before.childCount !== count || changed.childCount !== count) return null;
  let index = -1;
  for (let i = 0; i < count; i++) {
    if (before.child(i).eq(changed.child(i))) continue;
    if (index !== -1) return null;
    index = i;
  }
  if (index < 0) return null;
  const record = current.records[first + index], following = current.records[first + index + 1];
  const next = changed.child(index);
  if (record?.type !== 'list' || ![nodes.bullet_list, nodes.ordered_list].includes(next.type) ||
      before.child(index).type !== next.type ||
      adjacentList(current.source, record, current.records[first + index - 1]) ||
      adjacentList(current.source, record, following) || !blankBounded(current.source, record.from, record.to, true)) return null;
  if (following && (following.from - record.to > 4096 ||
      !/^(?:\r\n|\r(?!\n)|\n){2,}[^ \t\r\n]$/.test(current.source.slice(record.to, following.from + 1)))) return null;
  const delta = replacement.length - original.length, start = record.from - from, end = record.to - from;
  const prior = original.slice(start, end), edited = replacement.slice(start, end + delta);
  if (!literalList(prior) || !literalList(edited)) return null;
  const local = scan(edited);
  if (local?.length !== 1 || local[0].from !== 0 || local[0].to !== edited.length ||
      !block(local[0].token)?.eq(next)) return null;
  return current.records.map((entry, i) => i === first + index ? { ...entry, to: entry.to + delta } :
    i > first + index ? { ...entry, from: entry.from + delta, to: entry.to + delta } : entry);
}

function plainTokenOffset(token, offset) {
  if (token.type === 'escape') return offset === 0 ? 0 : offset === token.text.length ? token.raw.length : null;
  if (token.type !== 'text' || token.raw !== token.text) return null;
  let at = 0;
  for (; offset > 0 && at < token.raw.length; offset--) {
    at += token.raw.startsWith(spaceEntity, at) ? spaceEntity.length : 1;
  }
  return offset ? null : at;
}

function inlineCodeReplacement(parsed, original, start, end) {
  if (parsed.token.text !== original) return null;
  let raw = 0, visible = 0, left, right, wrap, unwrap;
  for (const token of parsed.token.tokens) {
    const parts = inline([token]);
    if (!parts || !original.startsWith(token.raw, raw)) return null;
    const text = parts.map(part => part.text).join('');
    const next = visible + text.length;
    if (start < next && end > visible) {
      if (token.type === 'codespan') {
        if (wrap || unwrap || start < visible || end > next) return null;
        unwrap = { left: raw, right: raw + token.raw.length, remove: true };
      } else {
        if (unwrap) return null;
        const a = plainTokenOffset(token, Math.max(start - visible, 0));
        const b = plainTokenOffset(token, Math.min(end - visible, text.length));
        if (a === null || b === null) return null;
        left ??= raw + a;
        right = raw + b;
        wrap = true;
      }
    }
    raw += token.raw.length;
    visible = next;
  }
  return raw === original.length && end <= visible ? unwrap ?? (wrap ? { left, right } : null) : null;
}

function validateWhole(current, owner, changed, candidate, replacement, delta, leading = 0, trailing = 0) {
  const { records } = current;
  const { from, first, count } = owner;
  const next = scan(candidate);
  const suffix = records.length - first - count;
  const nextEnd = (next?.length ?? 0) - suffix;
  if (!next || nextEnd < first || !sameRecords(records, next, 0, 0, first, 0) ||
      !sameRecords(records, next, first + count, nextEnd, suffix, delta)) return null;
  const affected = next.slice(first, nextEnd);
  if (replacement && (affected[0]?.from !== from + leading ||
      affected.at(-1)?.to !== from + replacement.length - trailing)) return null;
  const parsed = replacement ? affected.map(record => block(record.token)) : [nodes.paragraph.create()];
  if (parsed.some(node => !node) || !Fragment.fromArray(parsed).eq(changed.content)) return null;
  return { records: recordIndex(next), count: affected.length };
}

function shortcodePositions(serialized, expandShortcodes) {
  const positions = new Map();
  let offset = 0;
  for (const raw of serialized) {
    if (raw.includes(':')) {
      expandShortcodes(raw, (alias, _emoji, at) => positions.set(offset + at, alias));
    }
    offset += raw.length + blockGap.length;
  }
  return positions;
}

function keptParagraphEndings(source, record, { parent, parentOffset }, keepPrefix) {
  const raw = source.slice(record.from, record.to);
  const endings = raw.match(eols) ?? [];
  const text = parent.textContent;
  if (endings.length === 0 && !text.includes('\n')) return [];
  if (canonicalParagraph(raw).replace(eols, '\n') !== serializeBlock(parent) ||
      endings.length !== (text.match(/\n/g)?.length ?? 0)) return null;
  const preceding = text.slice(0, parentOffset).match(/\n/g)?.length ?? 0;
  return keepPrefix ? endings.slice(0, preceding) : endings.slice(preceding);
}

function exactParagraphEdge(node, raw, paragraph, cut, prefix, balanceCut = true) {
  const eol = raw.match(eols)?.[0] ?? '\n';
  const before = paragraph.childBefore(cut), after = paragraph.childAfter(cut);
  const crossing = before.node?.marks.filter(mark => mark.isInSet(after.node?.marks ?? [])) ?? [];
  const balance = crossing.reduce((length, mark) => length + (mark.type === marks.strong ? 2 : 1), 0);
  const matches = text => prefix ? raw.startsWith(text) : raw.endsWith(text);
  const tryEdge = (piece, added = '') => {
    // At the cut a prose space can stay literal, even if it originally had
    // no reason to be written as an entity. Keep the outside edge spelling too.
    const left = prefix ? edgeRun(raw, ' ') : 0, right = prefix ? 0 : edgeRun(raw, ' ', true);
    let match = spellEdgeCounts(piece, left, right);
    if (!matches(match)) match = spellEdgeCounts(piece, prefix ? left : Infinity, prefix ? Infinity : right);
    if (!matches(match)) return null;
    return !balanceCut ? match : prefix ? match + added : added + match;
  };
  const prove = paragraphStart => {
    const canonical = serializeInline(node, paragraphStart).replace(/\n/g, eol);
    if (!balance) return tryEdge(canonical);
    // Only the balancing delimiters inserted at the cut are absent from the
    // original. The retained fragment must otherwise match the adjacent bytes.
    const added = prefix ? canonical.slice(-balance) : canonical.slice(0, balance);
    if (!/^[*_]+$/.test(added)) return null;
    return tryEdge(prefix ? canonical.slice(0, -balance) : canonical.slice(balance), added);
  };
  // An interior suffix never needed a paragraph-opening escape. A prefix can
  // appear to need one only because it was cut short (e.g. "#" from "#Alpha").
  // Try the exact escaped spelling first; a join may never erase a retained slash.
  return prove(prefix || cut === 0 || balanceCut) ??
    (prefix && !balanceCut ? prove(false) : null);
}

function keepsParagraphJoinEdges(joined, prefix, suffix) {
  const end = joined.content.size - suffix.size;
  return end >= prefix.size && joined.content.cut(0, prefix.size).eq(prefix) &&
    joined.content.cut(end).eq(suffix);
}

function exactSpelledSpaceJoin(left, right, $from, $to, joined, eol, canonical) {
  const prefix = $from.parent.content.cut(0, $from.parentOffset);
  const suffix = $to.parent.content.cut($to.parentOffset);
  if (!keepsParagraphJoinEdges(joined, prefix, suffix)) return null;
  const leftRaw = prefix.size ? exactParagraphEdge($from.parent.copy(prefix), left,
    $from.parent, $from.parentOffset, true, false) : '';
  const rightRaw = suffix.size ? exactParagraphEdge($to.parent.copy(suffix), right,
    $to.parent, $to.parentOffset, false, false) : '';
  if (leftRaw == null || rightRaw == null) return null;
  const endings = new Set([...(leftRaw.match(eols) ?? []), ...(rightRaw.match(eols) ?? [])]);
  if (endings.size > 1) return null;
  // Serialize with the final mark context, not two balanced list fragments.
  // The actual raw bytes on either side of the edit must still be there.
  const raw = spellEdgeCounts(canonical, edgeRun(leftRaw, ' '), edgeRun(rightRaw, ' ', true))
    .replace(/\n/g, endings.values().next().value ?? eol);
  return raw.length >= leftRaw.length + rightRaw.length && raw.startsWith(leftRaw) && raw.endsWith(rightRaw) ?
    raw : null;
}

// Space entities can also be significant at an inline mark boundary.
const hasSpelledSpaces = raw => raw.startsWith(' ') || raw.endsWith(' ') || raw.includes(spaceEntity);

function exactListItems(raw, list) {
  const parts = raw.split(/(\r\n?|\n)/);
  let cursor = 0, from = 0;
  const items = [];
  for (let i = 0; i < list.childCount; i++) {
    const body = serializeInline(list.child(i).firstChild);
    const marker = listMarker(list, i) + (body ? ' ' : '');
    const end = cursor + 2 * (body.match(/\n/g)?.length ?? 0) + 1;
    const item = parts.slice(cursor, end).join('');
    if (item.replace(eols, '\n') !== marker + body) return null;
    const to = from + item.length, ending = parts[end] ?? '';
    items.push({ from, to, marker, body: item.slice(marker.length), ending });
    from = to + ending.length;
    cursor = end + 1;
  }
  return cursor === parts.length + 1 ? items : null;
}

function exactListConversion(source, records, owner, before, edit) {
  const { index, first, last, order, unwrap, joinLeft, joinRight, gapLine } = edit;
  if (owner.count !== before.childCount) return null;
  const at = owner.first + index;
  const { from, to } = records[at];
  const raw = source.slice(from, to);
  const items = exactListItems(raw, before.child(index));
  if (!items) return null;
  const result = [];
  for (const [i, item] of items.entries()) {
    const selected = i >= first && i <= last;
    // A mixed-ending paragraph is not a writable block on reopen.
    if (selected && unwrap && new Set(item.body.match(eols)).size > 1) return null;
    const marker = unwrap ? '' : (order === null ? '-' : `${order + i - first}.`) + (item.body ? ' ' : '');
    result.push(selected ? (gapLine ?? marker + item.body) : raw.slice(item.from, item.to));
    const { ending } = item;
    // Separate newly distinct blocks without changing the existing line ending.
    result.push(i === first - 1 || i === last || selected && unwrap ? ending + ending : ending);
  }
  let prefix = source.slice(owner.from, from), suffix = source.slice(to, owner.to);
  // The first ending terminates the preceding item. Only the blank lines
  // after it (including any indentation on them) disappear when runs join.
  const joinEnding = gap => gap === '' ? '' : /^(\r\n|\r(?!\n)|\n)(?:[ \t]*(?:\r\n|\r(?!\n)|\n))*$/.exec(gap)?.[1];
  if (joinLeft) {
    const { to: end } = records[at - 1];
    const ending = joinEnding(source.slice(end, from));
    if (ending == null) return null;
    prefix = source.slice(owner.from, end) + ending;
  }
  if (joinRight) {
    const { from: start } = records[at + 1];
    const ending = joinEnding(source.slice(to, start));
    if (ending == null) return null;
    suffix = ending + source.slice(start, owner.to);
  }
  return { text: prefix + result.join('') + suffix };
}

function spellBlockEndings(raw, original, block, ending, nextBlock, selection) {
  const endings = isList(block) ? original.match(eols) ?? [] : [];
  if (new Set(endings).size <= 1) return raw.replace(/\n/g, ending);
  const { $cursor } = selection;
  if (nextBlock?.type === block.type && nextBlock.childCount === block.childCount + 1 &&
      $cursor?.depth === 4 && $cursor.node(2) === block) {
    // Enter splits one item but can renumber every ordered marker after it.
    // Bind the new break to the caret's item rather than diffing those markers.
    const split = $cursor.index(2), old = exactListItems(original, block), next = exactListItems(raw, nextBlock);
    const breaks = old?.[split].body.match(eols) ?? [];
    const retained = next && (next[split].body.match(eols)?.length ?? 0);
    if (old && next && breaks.length === retained + (next[split + 1].body.match(eols)?.length ?? 0) &&
        old.every((_, i) => i === split || block.child(i).eq(nextBlock.child(i + Number(i > split))))) {
      let internal = 0;
      return next.map((item, i) => {
        const prior = old[i - Number(i > split)];
        const body = i === split || i === split + 1 ? item.body.replace(eols, () => breaks[internal++]) : prior.body;
        const eol = i === split ? breaks[internal] ?? (prior.ending || breaks.at(-1) || old[split - 1]?.ending || ending) :
          prior.ending;
        return item.marker + body + eol;
      }).join('');
    }
  }
  // Rebasing an insertion/removal retains the endings in its unchanged prefix
  // and suffix. If both sides of a multiline replacement disagree on the
  // number of breaks, there is no unique spelling to carry over.
  const normalized = original.replace(eols, '\n');
  const splice = minimalSplice(0, normalized, raw);
  const at = normalized.slice(0, splice.from).match(/\n/g)?.length ?? 0;
  const removed = normalized.slice(splice.from, splice.to).match(/\n/g)?.length ?? 0;
  const inserted = splice.insert.match(/\n/g)?.length ?? 0;
  if (removed && inserted && removed !== inserted) return null;
  if (!removed && inserted) endings.splice(at, 0, ...Array(inserted).fill(endings[at] ?? endings[at - 1] ?? ending));
  else if (!inserted && removed) endings.splice(at, removed);
  let index = 0;
  return raw.replace(/\n/g, () => endings[index++]);
}

function exactReplacement(source, records, owner, before, changed, rendered, ending, selection, partialList, listConversion) {
  const { from, to, first, count } = owner;
  const at = index => records[first + index];
  if (listConversion) return exactListConversion(source, records, owner, before, listConversion);
  if (partialList) {
    const split = partialListRange(selection, partialList);
    if (!split || count !== before.childCount) return null;
    const { first: left, last: right, prefix, suffix, list, blocks } = split;
    if (!before.content.cutByIndex(0, left).append(blocks)
      .append(before.content.cutByIndex(right + 1, count)).eq(changed.content)) return null;
    const start = at(left).from, end = at(right).to;
    const leftRaw = prefix && exactParagraphEdge(prefix, source.slice(start, at(left).to),
      before.child(left), selection.$from.parentOffset, true);
    const rightRaw = suffix && exactParagraphEdge(suffix, source.slice(at(right).from, end),
      before.child(right), selection.$to.parentOffset, false);
    if (prefix && !leftRaw || suffix && !rightRaw) return null;
    const eol = source.slice(at(left).to).match(eols)?.[0] ?? ending;
    const listRaw = serializeBlock(list).replace(/\n/g, eol);
    return { text: source.slice(from, start) +
      [leftRaw, listRaw, rightRaw].filter(Boolean).join(eol + eol) + source.slice(end, to) };
  }
  if (count < 2 || count !== before.childCount) {
    if (count === 1 && before.firstChild.type === nodes.paragraph && rendered.length) {
      const raw = source.slice(from, to);
      if (changed.firstChild.type === nodes.paragraph) {
        rendered[0] = spellEdges(raw, rendered[0], true, rendered.length === 1);
      }
      if (rendered.length > 1 && changed.lastChild.type === nodes.paragraph) {
        rendered[rendered.length - 1] = spellEdges(raw, rendered.at(-1), false, true);
      }
    }
    const text = spellBlockEndings(rendered.join(blockGap), source.slice(from, to), before.firstChild, ending,
      rendered.length === 1 ? changed.firstChild : null, selection);
    return text == null ? null : { text };
  }
  if (count === rendered.length) {
    const blocks = rendered.map((raw, index) => {
      const record = at(index), next = index + 1 < count ? at(index + 1) : null;
      const exact = source.slice(record.from, record.to);
      const own = exact.match(eols)?.[0] ?? source.slice(record.to).match(eols)?.[0] ?? ending;
      const previous = before.child(index), nextBlock = changed.child(index);
      const spelled = previous.type === nodes.paragraph && nextBlock.type === nodes.paragraph ?
        spellEdges(exact, raw) : raw;
      const block = previous.eq(nextBlock) ? exact : spellBlockEndings(spelled, exact, previous, own, nextBlock, selection);
      return block == null ? null : block + (next ? source.slice(record.to, next.from) : '');
    });
    return blocks.includes(null) ? null : { text: blocks.join('') };
  }
  let left = 0, right = 0;
  while (left < count && left < rendered.length && before.child(left).eq(changed.child(left))) left++;
  while (right < count - left && right < rendered.length - left &&
      before.child(count - 1 - right).eq(changed.child(rendered.length - 1 - right))) right++;
  // Keep the outside separators of a later structural edit inside a formerly
  // merged section. A list wrap must not normalize the gap to a trailing block.
  if (left + right >= count) return null;
  if (left + right === rendered.length && rendered.length) {
    const { $from, $to } = selection;
    if (selection.empty || $from.depth !== 2 || $to.depth !== 2 ||
        $from.parent.type !== nodes.paragraph || $to.parent.type !== nodes.paragraph) return null;
    // Identify erased records from the selected edges, not text equality:
    // either neighboring paragraph may have exactly the same displayed text.
    left = $from.index(1) + Number($from.parentOffset === $from.parent.content.size);
    right = count - $to.index(1) - Number($to.parentOffset !== 0);
    if (left + right === rendered.length &&
        changed.content.eq(before.content.cutByIndex(0, left).append(before.content.cutByIndex(count - right, count)))) {
      const start = at(left).from, end = at(count - 1 - right).to;
      for (let i = left; i < count - right; i++) {
        if (isList(before.child(i)) && new Set(source.slice(at(i).from, at(i).to).match(eols)).size > 1) return null;
      }
      // Keep the separators in source without claiming them as part of the resulting section.
      return {
        text: source.slice(from, start) + source.slice(end, to),
        leading: left ? 0 : at(count - right).from - end,
        trailing: right ? 0 : start - at(left - 1).to,
      };
    }
    // A join can produce text identical to a neighboring block. Rewrite only
    // the selected paragraph span, after proving the untouched edges agree.
    left = $from.index(1);
    right = count - 1 - $to.index(1);
    const joined = changed.maybeChild(left);
    if (left + right + 1 !== rendered.length || joined?.type !== nodes.paragraph ||
        !changed.content.cutByIndex(0, left).eq(before.content.cutByIndex(0, left)) ||
        !changed.content.cutByIndex(left + 1, rendered.length).eq(before.content.cutByIndex(count - right, count)) ||
        !keepsParagraphJoinEdges(joined, $from.parent.content.cut(0, $from.parentOffset),
          $to.parent.content.cut($to.parentOffset))) return null;
    const startRecord = at(left), endRecord = at(count - 1 - right);
    const prefix = keptParagraphEndings(source, startRecord, $from, true);
    const suffix = keptParagraphEndings(source, endRecord, $to, false);
    if (!prefix || !suffix) return null;
    const endings = prefix.concat(suffix);
    const leftRaw = source.slice(startRecord.from, startRecord.to);
    const rightRaw = source.slice(endRecord.from, endRecord.to);
    const exact = hasSpelledSpaces(leftRaw) || hasSpelledSpaces(rightRaw) ?
      exactSpelledSpaceJoin(leftRaw, rightRaw, $from, $to, joined,
        endings[0] ?? '\n', rendered[left]) : rendered[left];
    // Keep the new paragraph reopenable: Visual cannot own mixed EOLs within
    // one block. Never infer a surviving line ending from the erased text.
    if (exact == null || new Set(endings).size > 1 || endings.length !== (exact.match(eols)?.length ?? 0)) return null;
    return { text: source.slice(from, startRecord.from) + exact.replace(eols, endings[0] ?? '\n') +
      source.slice(endRecord.to, to) };
  }
  const start = at(left).from, end = at(count - 1 - right).to;
  const own = source.slice(start, end).match(eols)?.[0] ?? source.slice(end).match(eols)?.[0] ?? ending;
  const { $from, $to } = selection;
  if (!selection.empty && $from.depth === 2 && $to.depth === 2 && !$from.sameParent($to) &&
      $from.index(1) === left && $to.index(1) === count - 1 - right &&
      $from.parent.type === nodes.paragraph && $to.parent.type === nodes.paragraph &&
      rendered.length - left - right === 1 && changed.child(left).type === nodes.paragraph) {
    const leftRaw = source.slice(start, at(left).to);
    const rightRaw = source.slice(at(count - 1 - right).from, end);
    if (hasSpelledSpaces(leftRaw) || hasSpelledSpaces(rightRaw)) {
      const exact = exactSpelledSpaceJoin(leftRaw, rightRaw, $from, $to, changed.child(left), own, rendered[left]);
      if (exact == null) return null;
      return { text: source.slice(from, start) + exact + source.slice(end, to) };
    }
  }
  const interior = rendered.slice(left, rendered.length - right).join(blockGap).replace(/\n/g, own);
  return { text: source.slice(from, start) + interior + source.slice(end, to) };
}

function rewrite(current, owner, before, changed, fullValidation, expandShortcodes, partialList, listConversion) {
  const { source, records } = current;
  const { from, to, first, count } = owner;
  const original = source.slice(from, to);
  const ending = original.match(eols)?.[0] ?? source.slice(to).match(/\r\n?|\n/)?.[0] ??
    source.match(/\r\n?|\n/)?.[0] ?? '\n';
  const rendered = [];
  changed.forEach(block => rendered.push(serializeBlock(block)));
  const normalized = rendered.join(blockGap);
  if (expandShortcodes && normalized.includes(':')) {
    const after = shortcodePositions(rendered, expandShortcodes);
    if (after.size) {
      const previous = [];
      before.forEach(block => previous.push(serializeBlock(block)));
      const prior = previous.join(blockGap);
      const beforePositions = shortcodePositions(previous, expandShortcodes);
      const edit = minimalSplice(0, prior, normalized);
      const shift = normalized.length - prior.length;
      // Only aliases outside the changed span may expand in the rendered draft.
      for (const [at, alias] of after) {
        const oldAt = at + alias.length <= edit.from ? at :
          at >= edit.from + edit.insert.length ? at - shift : -1;
        if (beforePositions.get(oldAt) !== alias) return { shortcode: true };
      }
    }
  }
  const exact = exactReplacement(source, records, owner, before, changed, rendered, ending,
    current.state.selection, partialList, listConversion);
  if (!exact) return null;
  let { text: replacement, leading = 0, trailing = 0 } = exact;
  if (!replacement.isWellFormed() || (!replacement && records.length !== count)) return null;
  let splice = minimalSplice(from, original, replacement);
  let candidate = source.slice(0, splice.from) + splice.insert + source.slice(splice.to);
  let delta = replacement.length - original.length;
  const local = !fullValidation && (validateLocal(current, owner, changed, original, replacement) ||
    validateLocalCode(current, owner, changed, original, replacement, expandShortcodes) ||
    validateLocalParagraphInSection(current, owner, before, changed, original, replacement) ||
    validateLocalHeadingMarks(current, owner, before, changed, original, replacement) ||
    validateLocalList(current, owner, changed, original, replacement) ||
    validateLocalListConversion(current, owner, before, changed, original, replacement) ||
    validateLocalListInSection(current, owner, before, changed, original, replacement));
  let validated = local ? { records: local.records ?? local, count: local.count ?? count } :
    validateWhole(current, owner, changed, candidate, replacement, delta, leading, trailing);
  if (!validated && listConversion?.unwrap) {
    const previous = records[first - 1], following = records[first + count];
    const seam = (oldBlock, newBlock, gap) =>
      (oldBlock.type === nodes.ordered_list || oldBlock.type === nodes.bullet_list) &&
      newBlock.type === nodes.paragraph && /^(?:\r\n|\r|\n)$/.test(gap) ? gap : '';
    const left = previous ? seam(before.firstChild, changed.firstChild, source.slice(previous.to, from)) : '';
    const right = following ? seam(before.lastChild, changed.lastChild, source.slice(to, following.from)) : '';
    // A marker can interrupt prose where the unwrapped paragraph cannot.
    for (const [prefix, suffix] of [[left, ''], ['', right], ...(left && right ? [[left, right]] : [])]) {
      if (!prefix && !suffix) continue;
      const text = prefix + replacement + suffix;
      const edit = minimalSplice(from, original, text);
      const draft = source.slice(0, edit.from) + edit.insert + source.slice(edit.to);
      const shift = delta + prefix.length + suffix.length;
      validated = validateWhole(current, owner, changed, draft, text, shift,
        leading + prefix.length, trailing + suffix.length);
      if (validated) {
        replacement = text;
        leading += prefix.length;
        trailing += suffix.length;
        delta = shift;
        splice = edit;
        candidate = draft;
        break;
      }
    }
    if (!validated) return null;
  }
  if (!validated) {
    const oldList = before.lastChild, newList = changed.lastChild;
    const following = records[first + count];
    const gap = following && source.slice(to, following.from);
    if (!gap || !/^(?:\r\n|\r|\n)$/.test(gap) ||
        (oldList.type !== nodes.bullet_list && oldList.type !== nodes.ordered_list) ||
        newList.type !== oldList.type || newList.childCount !== oldList.childCount - 1 ||
        oldList.lastChild.textContent ||
        !before.copy(before.content.replaceChild(before.childCount - 1, newList)).eq(changed) ||
        !oldList.copy(oldList.content.cut(0, oldList.content.size - oldList.lastChild.nodeSize)).eq(newList)) return null;

    // The empty marker can be what ends a list before a single-newline neighbor.
    // Keep its preceding newline outside the owned section; a lone CR must not absorb the following LF.
    const previousEnding = original.match(eols)?.at(-1) ?? ending;
    const separator = previousEnding === '\r' && gap === '\n' ? '\r\n' : previousEnding;
    splice = minimalSplice(from, original, replacement + separator);
    candidate = source.slice(0, splice.from) + splice.insert + source.slice(splice.to);
    delta += separator.length;
    validated = validateWhole(current, owner, changed, candidate, replacement, delta, leading, trailing);
  }
  if (!validated) return null;
  const recordDelta = validated.count - count;
  const owners = !delta && !recordDelta && replacement.length === original.length ? current.owners :
    current.owners.map(entry => entry === owner ?
      { ...entry, from: from + leading, to: from + replacement.length - trailing, count: validated.count } : entry.first < first ? entry :
        { ...entry, from: entry.from + delta, to: entry.to + delta, first: entry.first + recordDelta });
  return { source: candidate, records: validated.records, owners, splice, validation: local ? 'local' : 'whole' };
}

export function decodeMarkdown(bytes) {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

const splitReceipts = new WeakMap();

function splitPoint(snapshot, $cursor) {
  if (!$cursor || $cursor.parent.type !== nodes.paragraph) return null;
  const list = $cursor.depth === 4 && isList($cursor.node(2));
  if (!list && $cursor.depth !== 2) return null;
  const owner = snapshot.owners[$cursor.index(0)];
  const record = owner && snapshot.records[owner.first + $cursor.index(1)];
  if (record?.type !== (list ? 'list' : 'paragraph')) return null;
  return { from: record.from, item: list ? $cursor.index(2) : null, offset: $cursor.parentOffset };
}

export function createSession(source, {
  fullValidation = false, acceptChange, opaqueRanges, expandShortcodes, keepsSpecialBlocks,
} = {}) {
  let current = open(source, opaqueRanges);
  let mappedSplitRenumber = null;
  const undo = [], redo = [];
  const reject = (reason, reasonCode) => reasonCode ? { status: 'rejected', reason, reasonCode } : { status: 'rejected', reason };
  const rejectStale = () => reject('The document changed before this edit could be applied. Try again.', 'stale');
  const rejectShortcode = () => reject('Type the emoji itself, or use Advanced for emoji shortcodes.', 'shortcode');
  function readBlock({ from, to }) {
    const raw = current.source.slice(from, to);
    const records = scan(raw);
    return records?.length === 1 && records[0].from === 0 && records[0].to === raw.length ? records[0] : null;
  }
  function readFence(record) {
    if (record?.type !== 'code') return null;
    const parsed = readBlock(record);
    if (parsed?.token.type !== 'code' || parsed.token.codeBlockStyle === 'indented') return null;
    const opening = /^( {0,3}(?:`{3,}|~{3,})[ \t]*)([^ \t\r\n]*)/.exec(parsed.raw);
    const info = parsed.token.lang ?? '';
    if (!opening || /^mermaid(?:\s|$)/i.test(info)) return null;
    const [, prefix, language] = opening;
    const from = record.from + prefix.length, to = from + language.length;
    return { from, to, language, info, text: parsed.token.text };
  }
  function admit(update, splice, state, explicitGuard, viewportMutation, expected) {
    const { from, to, insert } = splice;
    // Include enough context to catch an edit to the word after the ticks,
    // not just edits to a delimiter. Avoid scanning the document on ordinary typing.
    const nearbyTicks = keepsSpecialBlocks &&
      [current.source.slice(Math.max(0, from - 10), to + 10),
        update.source.slice(Math.max(0, from - 10), from + insert.length + 10)].some(raw => raw.includes('```'));
    const guard = explicitGuard ?? (nearbyTicks ? keepsSpecialBlocks : null);
    if (guard && !guard(current.source, update.source, splice)) {
      return reject('This change would reinterpret neighboring Markdown. Use Advanced.');
    }
    if (expected && current !== expected) return rejectStale();
    if (acceptChange) {
      if (!acceptChange(current.source, update.source, update.validation, splice, viewportMutation)) {
        return reject('The edit could not be applied to this document. Use Advanced for protected source.');
      }
      if (expected && current !== expected) return rejectStale();
    } else {
      undo.push(current);
      if (undo.length > 16) undo.shift();
      redo.length = 0;
    }
    current = { ...update, state };
    return { status: 'changed', splice };
  }
  function replaceAtBoundary(first, count, from, to, insert, expected, failure = 'This is not a safe Markdown block boundary.',
    fallbackInsert = null, viewportMutation, base) {
    const { source, records } = current;
    const candidate = source.slice(0, from) + insert + source.slice(to);
    const delta = insert.length - (to - from);
    const next = scan(candidate);
    const added = Number(!!expected);
    const record = next?.[first];
    const image = typeof expected === 'string';
    if (!next || next.length !== records.length - count + added ||
        !sameRecords(records, next, 0, 0, first, 0) ||
        !sameRecords(records, next, first + count, first + added, records.length - first - count, delta) ||
        expected && (!record || record.from < from || record.to > from + insert.length ||
          (image ? record.raw !== expected || !standaloneImage(record) : !block(record.token)?.eq(expected)))) {
      return fallbackInsert === null ? reject(failure) :
        replaceAtBoundary(first, count, from, to, fallbackInsert, expected, failure, null, viewportMutation, base);
    }
    const update = open(candidate, opaqueRanges);
    if (base && current !== base) return rejectStale();
    if (image && update.state.doc.child(first).attrs.label !== 'Image') return reject('This image would be in protected Markdown.');
    if (expected && !image && !update.owners[first]) return reject('This paragraph cannot be edited safely here.');
    const local = count === 0 && !expected && /^[\r\n]+$/.test(insert);
    return { ...admit({ ...update, validation: local ? 'local' : 'whole' }, { from, to, insert }, update.state, undefined, viewportMutation, base),
      ...(expected ? image ? { imageStart: record.from } : { paragraphStart: record.from } : {}) };
  }
  function literalListGapBoundary(first, count) {
    const { source, records } = current;
    const { from } = records[first], { to } = records[first + count - 1];
    if (fullValidation || !blankBounded(source, from, to, true) ||
        records[first - 1]?.type === 'list' || records[first + count]?.type === 'list') return false;
    const following = records[first + count];
    return !following || following.from - to <= 4096 &&
      /^(?:\r\n|\r(?!\n)|\n){2,}[^ \t\r\n]$/.test(source.slice(to, following.from + 1));
  }
  function replaceLiteralListGap(first, count, raw, children, caret) {
    const base = current;
    const { source, records, owners, state } = base;
    if (!literalListGapBoundary(first, count)) return null;
    const { from } = records[first], { to } = records[first + count - 1];

    const parsed = scan(raw);
    if (parsed?.length !== children.length || parsed[0].from !== 0 || parsed.at(-1).to !== raw.length ||
        parsed.some((record, i) => !block(record.token)?.eq(children[i]))) return null;
    const start = owners.findIndex(owner => owner && owner.first <= first && first < owner.first + owner.count);
    if (start < 0 || children.length === count) return null;
    const owner = owners[start];
    const ownerEnd = owner.first + owner.count;
    // Several general splits can share one section. Restore only this receipt's
    // children, leaving the other records and drafts in the section untouched.
    const shared = children.length === 1 && first + count <= ownerEnd &&
      owner.from === records[owner.first].from && owner.to === records[ownerEnd - 1].to &&
      state.doc.child(start).childCount === owner.count;
    const sectionCount = shared ? 1 : count;
    if (!shared &&
        records.slice(first, first + count).some((record, i) => {
          const owner = owners[start + i];
          return owner?.count !== 1 || owner.first !== first + i || owner.from !== record.from || owner.to !== record.to;
        })) return null;

    // Separate the new paragraph from its list halves so further keystrokes
    // can use the existing single-record text proof without re-lexing either list.
    const delta = raw.length - (to - from), added = children.length - count;
    const sectionDelta = children.length - sectionCount;
    const moved = ({ from, to, ...record }, shift) => ({ ...record, from: from + shift, to: to + shift });
    const replacement = recordIndex(parsed).map(record => moved(record, from));
    const nextRecords = records.slice(0, first).concat(replacement,
      records.slice(first + count).map(record => moved(record, delta)));
    const nextOwners = owners.slice(0, start);
    if (shared) nextOwners[start] = { ...owner, to: owner.to + delta, count: owner.count + added };
    else replacement.forEach((record, i) => {
      nextOwners[start + i] = { from: record.from, to: record.to, first: first + i, count: 1 };
    });
    const nextChildren = [];
    let caretOffset = caret.offset;
    state.doc.forEach((section, _, i) => {
      if (i === start) {
        if (shared) {
          const previous = section.content.cutByIndex(0, first - owner.first);
          const following = section.content.cutByIndex(first - owner.first + count, owner.count);
          nextChildren.push(section.copy(previous.append(Fragment.fromArray(children)).append(following)));
          caretOffset += previous.size;
        } else children.forEach((node, j) => nextChildren.push(nodes.section.create({ id: start + j }, node)));
      }
      if (i < start) nextChildren.push(section);
      if (i < start + sectionCount) return;
      const followingOwner = owners[i];
      if (followingOwner) nextOwners[i + sectionDelta] = { ...moved(followingOwner, delta), first: followingOwner.first + added };
      nextChildren.push(followingOwner ? nodes.section.create({ id: i + sectionDelta }, section.content) : section);
    });
    const doc = nodes.doc.create(null, nextChildren);
    const selection = TextSelection.create(doc, nextChildren.slice(0, start + caret.index)
      .reduce((pos, node) => pos + node.nodeSize, caretOffset));
    const nextState = EditorState.create({ doc, selection });
    const splice = minimalSplice(from, source.slice(from, to), raw);
    const candidate = source.slice(0, splice.from) + splice.insert + source.slice(splice.to);
    const result = admit({ source: candidate, records: nextRecords, owners: nextOwners, validation: 'local' },
      splice, nextState, undefined, undefined, base);
    return { ...result, from, to, replacement };
  }
  function insertAtLiteralOrdinaryGap(first, at, before, raw, after, paragraph) {
    const base = current;
    const { source, records, owners, state: { doc } } = base;
    const left = records[first - 1], right = records[first];
    if (!opaqueRanges || !keepsSpecialBlocks || left?.type !== 'heading' || right?.type !== 'paragraph' ||
        doc.childCount !== records.length || !Number.isInteger(at) || at <= left.to || at > right.from || at > 1024 ||
        before || after !== (at === right.from ? blockGap : '') || !/^[A-Za-z]$/.test(raw) ||
        source.charCodeAt(0) === 0xfeff || source.includes('\r') || /[<:\x60]/.test(source.slice(0, at))) return null;

    const prior = records[first - 2], end = records[first + 1]?.from;
    const start = prior?.to ?? 0;
    const separator = /^\n{2,}$/;
    if (end === undefined || end - start > 1024 || !separator.test(source.slice(left.to, at)) ||
        (prior ? !separator.test(source.slice(start, left.from)) : left.from !== 0) ||
        !separator.test(source.slice(right.to, end)) || !separator.test(after + source.slice(at, right.from))) return null;

    const heading = source.slice(left.from, left.to), sentence = source.slice(right.from, right.to);
    const headingText = /^#{1,6} ([A-Za-z][A-Za-z0-9 ]*)$/.exec(heading)?.[1];
    const literalChild = (i, type, expected) => {
      const section = doc.child(i), block = section.firstChild, text = block?.firstChild;
      return !!owners[i] && section.type === nodes.section && section.attrs.id === i && section.childCount === 1 &&
        block.type === type && block.childCount === 1 && text.isText && !text.marks.length && text.text === expected;
    };
    if (!headingText || headingText.endsWith(' ') || !/^[A-Za-z][A-Za-z0-9 ,'.:;?()/-]*$/.test(sentence) ||
        sentence.endsWith(' ') || !literalChild(first - 1, nodes.heading, headingText) ||
        !literalChild(first, nodes.paragraph, sentence)) return null;

    // Isolated root separators keep the single letter from changing the
    // parser state at the unchanged suffix. Both whole-change witnesses still run.
    const insert = raw + after;
    const candidate = source.slice(0, at) + insert + source.slice(at);
    const emptyInventory = value => Array.isArray(value) && value.length === 0;
    for (const exact of [source, candidate]) {
      const inventory = opaqueRanges(exact);
      // A failed proof may fall back only while its original boundary is live.
      if (current !== base) return rejectStale();
      if (!emptyInventory(inventory)) return null;
    }

    return buildLiteralGap(base, first, at, insert, paragraph, 'whole', keepsSpecialBlocks);
  }
  function insertAtIsolatedLiteralGap(first, at, before, raw, after, paragraph) {
    const base = current;
    const { source, records } = base;
    const left = records[first - 1], right = records[first];
    if (before && (right || at !== source.length || !/^(?:\r\n|\r(?!\n)|\n)$/.test(before)) ||
        !/^[\p{L}\p{N}]$/u.test(raw) || !left && !right ||
        !right && !['paragraph', 'heading'].includes(left?.type) ||
        left && (!blankBounded(source, left.from, left.to, true) ||
          !/^(?:\r\n|\r(?!\n)|\n){2,}$/.test(source.slice(left.to, at)) &&
          !(!right && at === source.length && /^(?:\r\n|\r(?!\n)|\n)$/.test(source.slice(left.to, at)))) ||
        right && (right.from !== at || !/^(?:\r\n|\r(?!\n)|\n){2}$/.test(after)) ||
        !right && at !== source.length) return null;
    // A single literal cannot open Markdown. The neighboring root records and
    // both blank seams prove it cannot consume or be consumed by either side.
    return buildLiteralGap(base, first, at, before + raw + after, paragraph, 'local', undefined, before.length);
  }
  function buildLiteralGap(base, first, at, insert, paragraph, validation, guard, leading = 0) {
    const { source, records, owners, state: { doc } } = base;
    if (doc.childCount !== records.length) return null;
    const shift = insert.length;
    const width = paragraph.content.size;
    const candidate = source.slice(0, at) + insert + source.slice(at);
    const nextRecords = records.slice(0, first), nextOwners = [], children = [];
    for (let i = 0; i < records.length; i++) {
      const { from, to } = records[i];
      const owner = owners[i], section = doc.child(i);
      if (owner && (owner.first !== i || owner.count !== 1 || owner.from !== from || owner.to !== to ||
          section.type !== nodes.section || section.attrs.id !== i)) return null;
      if (i === first) {
        nextRecords.push({ from: at + leading, to: at + leading + width, type: 'paragraph' });
        nextOwners[first] = { from: at + leading, to: at + leading + width, first, count: 1 };
        children.push(nodes.section.create({ id: first }, paragraph));
      }
      const ordinal = children.length;
      if (i >= first) nextRecords.push({ ...records[i], from: from + shift, to: to + shift });
      if (owner) nextOwners[ordinal] = i < first ? owner :
        { from: from + shift, to: to + shift, first: ordinal, count: 1 };
      children.push(owner && ordinal !== i ? nodes.section.create({ id: ordinal }, section.content) : section);
    }
    if (first === records.length) {
      nextRecords.push({ from: at + leading, to: at + leading + width, type: 'paragraph' });
      nextOwners[first] = { from: at + leading, to: at + leading + width, first, count: 1 };
      children.push(nodes.section.create({ id: first }, paragraph));
    }
    const state = EditorState.create({ doc: nodes.doc.create(null, children) });
    const result = admit({ source: candidate, records: nextRecords, owners: nextOwners, validation },
      { from: at, to: at, insert }, state, guard, undefined, base);
    return { ...result, paragraphStart: at + leading };
  }
  function insertionBoundary(at, reuseGap) {
    const { source, records } = current;
    const bom = Number(source.charCodeAt(0) === 0xfeff);
    if (!records || at < bom || at > source.length ||
        !reuseGap && source[at - 1] === '\r' && source[at] === '\n') return null;
    const next = records.findIndex(record => reuseGap ? record.from >= at : record.from === at);
    const first = at === source.length || reuseGap && next < 0 ? records.length : next;
    const previous = records[first - 1], following = records[first];
    if (first < 0 || previous?.to > at) return null;
    let ending = /\r\n?|\n/.exec(source.slice(at))?.[0] ?? source.match(eols)?.at(-1) ?? '\n';
    if (ending === '\n' && source[at - 1] === '\r') ending = '\r\n';
    // At EOF an indented blank needs its own terminator before the new block.
    const needsLineEnd = at === source.length && /[ \t]/.test(source[at - 1] ?? '');
    const before = ending.repeat(Math.max(Number(needsLineEnd), previous ? 2 -
      (source.slice(previous.to, at).match(eols)?.length ?? 0) : 0));
    const after = following ? ending.repeat(Math.max(0, 2 -
      (source.slice(at, following.from).match(eols)?.length ?? 0))) : '';
    return { first, before, after, ending };
  }
  function submitEdit(base, tr, keepsSpecialBlocks, viewportMutation) {
    if (tr.doc.eq(base.state.doc)) {
      if (base === current) current = { ...base, state: base.state.apply(tr) };
      return { status: 'unchanged' };
    }
    if (tr.doc.childCount !== base.state.doc.childCount) return reject('Edit inside writable Markdown.', 'proseProtected');
    const edits = [];
    base.state.doc.forEach((node, offset, i) => {
      if (!node.eq(tr.doc.child(i))) edits.push({ i, offset, end: offset + node.nodeSize });
    });
    if (edits.length !== 1) return reject('Edit inside writable Markdown.', 'proseProtected');
    const { i, offset, end } = edits[0];
    const changed = tr.doc.child(i), owner = base.owners[i];
    const { from, to } = base.state.selection;
    if (!owner || changed.type !== nodes.section || changed.attrs.id !== i || from <= offset || to >= end) {
      return reject('Edit inside one writable section.', 'proseProtected');
    }
    const update = rewrite(base, owner, tr.before.child(i), changed, fullValidation, expandShortcodes,
      tr.getMeta('partialList'), tr.getMeta('listConversion'));
    if (update?.shortcode) return rejectShortcode();
    if (!update) return reject('This Markdown change is ambiguous. Use Advanced in Markaloo.');
    const { splice, ...snapshot } = update;
    return admit(snapshot, splice, base.state.apply(tr), keepsSpecialBlocks, viewportMutation);
  }
  return {
    get state() { return current.state; },
    get source() { return current.source; },
    get dirty() { return current.source !== source; },
    get canUndo() { return undo.length > 0; },
    get canRedo() { return redo.length > 0; },
    get validation() { return current.validation; },
    save() { return new TextEncoder().encode(current.source); },
    renderedBlocks() {
      const blocks = [];
      let first = 0;
      current.state.doc.forEach((section, offset, i) => {
        const owner = current.owners[i];
        if (owner) {
          section.forEach((node, local, j) => {
            const record = current.records[first + j];
            if (record && j < owner.count) {
              blocks.push({ ...record, kind: 'writable', node, position: offset + local + 1 });
            }
          });
          first += owner.count;
        } else {
          const record = current.records?.[first++];
          if (record) blocks.push({ ...record, kind: section.attrs.label });
        }
      });
      return blocks;
    },
    toggleMappedList(at, anchor, head, ordered) {
      const base = current, { records, source } = base;
      const ambiguous = () => reject('This list change would alter protected Markdown. Use Advanced.');
      const first = records?.findIndex(record => record.from === at);
      const record = records?.[first];
      if (!record?.listText || typeof ordered !== 'boolean' ||
          this.renderedBlocks().find(block => block.from === at)?.kind !== 'Unsupported list') return ambiguous();
      const end = listLineEnd(source, record.to);
      const spelling = source.slice(at, end) + (/^(?:\r\n?|\n)/.exec(source.slice(end, end + 2))?.[0] ?? '');
      const original = scan(spelling, record.listLinks)?.[0];
      if (!original?.listText || original.from !== 0 || original.to !== record.to - at ||
          JSON.stringify(original.listText) !== JSON.stringify(record.listText)) return ambiguous();
      const prior = records[first - 1];
      const leadingGap = prior?.type === 'paragraph' && /^(?:\r\n?|\n)$/.test(source.slice(prior.to, at));
      // A neighboring run with the destination delimiter can absorb a
      // converted edge even across a blank line. Try an equivalent marker,
      // never a rewrite of the neighboring list.
      for (const marker of ordered ? ['.', ')'] : ['-', '+', '*']) {
        const plan = planListToggle(source, at, record, original.token, anchor, head, ordered, marker, leadingGap);
        if (!plan) return ambiguous();
        const { raw, endAt, expected, a, b } = plan;
        const candidate = source.slice(0, at) + raw + source.slice(endAt);
        const parsed = scan(candidate);
        const delta = candidate.length - source.length;
        if (parsed?.length !== records.length - 1 + expected.length ||
            !sameRecords(records, parsed, 0, 0, first, 0) ||
            !sameRecords(records, parsed, first + 1, first + expected.length, records.length - first - 1, delta) ||
            parsed[first].from !== plan.firstAt ||
            listLineEnd(candidate, parsed[first + expected.length - 1].to) !== endAt + delta) {
          if (plan.unwrap) return ambiguous();
          continue;
        }
        const locations = new Map();
        const matched = expected.every((block, index) => {
          const { from, token } = parsed[first + index];
          const local = new Map();
          if (!matchListToggle([block], [token], local)) return false;
          for (const [item, position] of local) locations.set(item, { from, ...position });
          return true;
        });
        if (!matched) {
          if (plan.unwrap) return ambiguous();
          continue;
        }
        const endpoint = ({ item, offset, painted, preferNext }) => {
          const { from, route, prefix, beforeLink } = locations.get(item);
          return { from, route, offset: offset + prefix, preferNext,
            ...(offset === 0 && beforeLink && { beforeLink: true }),
            ...(offset !== painted && { painted: painted + prefix }) };
        };
        const update = open(candidate, opaqueRanges, parsed);
        if (expected.some((_, index) => update.state.doc.child(first + index).attrs.label === 'Protected Markaloo source')) {
          return ambiguous();
        }
        const splice = minimalSplice(at, source.slice(at, endAt), raw);
        const result = admit({ ...update, validation: 'whole' }, splice, update.state, undefined, undefined, base);
        return { ...result, caret: { listToggle: [endpoint(a), endpoint(b)], reveal: true } };
      }
      return ambiguous();
    },
    removeMappedEmptyItem(at, run) {
      const base = current, { source, records, owners, state } = base;
      const first = records?.findIndex(record => record.from === at), record = records?.[first];
      const location = record?.listText && listTextLocation(record.listText, run);
      const ambiguous = () => reject('This list change would alter protected Markdown. Use Advanced.');
      if (!location || location.item.parts.some(part => part.text || part.label) ||
          this.renderedBlocks().find(block => block.from === at)?.kind !== 'Unsupported list') return ambiguous();
      const line = location.item.line, ending = line.ending;
      let from = at + line.from, to = at + line.to + ending.length;
      if (!ending && line.from) {
        from -= source.slice(Math.max(0, from - 2), from).endsWith('\r\n') ? 2 : 1;
      }
      const middle = location.index < location.plan.items.length - 1;
      const neighbor = location.plan.items[location.index - 1] ?? (middle && location.plan.items[location.index + 1]);
      const neighborPart = neighbor?.parts?.findLast(part => Number.isInteger(part.run));
      if (middle && !neighborPart) return ambiguous();
      if (!/^ *(?:[-+*]|\d{1,9}[.)]) ?$/.test(source.slice(at + line.from, at + line.to))) return ambiguous();
      const edits = [{ from, to, insert: '' }];
      if (mappedSplitRenumber?.source === source && mappedSplitRenumber.at === at &&
          mappedSplitRenumber.run === run) {
        for (const [index, old] of mappedSplitRenumber.markers) {
          const sibling = location.plan.items[index]?.line;
          if (!sibling) continue;
          const start = at + sibling.from + sibling.indent.length;
          if (source.startsWith(sibling.marker, start)) edits.push({ from: start, to: start + sibling.marker.length, insert: old });
        }
      }
      let candidate = source;
      for (const edit of edits.sort((a,b) => b.from-a.from)) candidate = candidate.slice(0,edit.from)+edit.insert+candidate.slice(edit.to);
      const delta = candidate.length-source.length;
      const end = listLineEnd(source, record.to), nextEnd = end + delta;
      const local = scan(candidate.slice(at, nextEnd) + (/^(?:\r\n|[\r\n])/.exec(candidate.slice(nextEnd))?.[0] ?? ''), record.listLinks);
      if (local?.length !== 1 || local[0].from !== 0 || listLineEnd(candidate, at + local[0].to) !== nextEnd ||
          !local[0].listText || JSON.stringify(listTextShape(local[0].listText)) !==
          JSON.stringify(listTextShape(record.listText, row => row === location.item ? [] : null))) return ambiguous();
      const nextPlan = location.route.reduce((plan,step) => {
        const item=plan?.items[step.index];
        return step.slot == null ? item?.nested : item?.following?.[step.slot]?.list;
      }, local[0].listText);
      const nextItem = nextPlan?.items[location.index ? location.index - 1 : 0];
      const caretPart = location.index ? nextItem?.parts.findLast(part => Number.isInteger(part.run)) :
        nextItem?.parts.find(part => Number.isInteger(part.run));
      if (!caretPart || !Number.isInteger(caretPart.run)) return ambiguous();
      const offset = location.index ? caretPart.text.length : 0;
      let position = null, recordOffset = 0;
      state.doc.forEach((node, offset, i) => {
        if (recordOffset === first && node.attrs.label === 'Unsupported list') position = offset;
        recordOffset += owners[i]?.count ?? 1;
      });
      if (position == null) return ambiguous();
      const replacement = opaque('Unsupported list', candidate.slice(at, at + local[0].to));
      const updated = state.apply(state.tr.setNodeMarkup(position, undefined, replacement.attrs));
      const nextRecords = rebaseSingleRecord(records, first, delta).slice();
      nextRecords[first] = { ...nextRecords[first], to: at + local[0].to, listText: local[0].listText, listLinks: local[0].listLinks };
      const nextOwners = !delta ? owners : owners.map(owner => owner?.first > first ?
        { ...owner, from: owner.from + delta, to: owner.to + delta } : owner);
      const editEnd = Math.max(...edits.map(edit => edit.to));
      const splice = minimalSplice(from, source.slice(from,editEnd), candidate.slice(from,editEnd+delta));
      const result = admit({ source: candidate, records: nextRecords, owners: nextOwners, validation: 'local' },
        splice, updated, undefined, undefined, base);
      return { ...result, caret: { from: at, listTextRun: caretPart.run, anchor: offset, head: offset },
        ...(!middle && { gapAfter: from }) };
    },
    insertMappedGap(at, text) {
      const base = current, { source, records } = base;
      if (!Number.isInteger(at) || !text || /[\r\n]/.test(text) || !records?.some(record => record.from <= at && at <= record.to)) {
        return reject('This list gap cannot be edited safely.');
      }
      const prefix = source[at - 1] === '\n' ? '\n' : '\n\n';
      const suffix = source[at] === '\n' ? '\n' : '\n\n';
      const insert = prefix + text + suffix, candidate = source.slice(0, at) + insert + source.slice(at);
      const parsed = scan(candidate);
      if (!parsed || !parsed.some(record => record.token.type === 'paragraph' && record.from === at + prefix.length &&
          candidate.slice(record.from, record.to) === text)) return reject('This list gap cannot be edited safely.');
      const update = open(candidate, opaqueRanges, parsed);
      const result = admit({ ...update, validation: 'whole' }, { from: at, to: at, insert }, update.state, undefined, undefined, base);
      return { ...result, paragraphStart: at + prefix.length };
    },
    deleteListSelection(start, end) {
      const base = current, { source, records } = base;
      const { from, to } = start.from <= end.from ? { from: start.from, to: end.to } : { from: end.from, to: start.to };
      const rows = [];
      const raw = source.slice(from, to);
      for (const match of raw.matchAll(/^( *)([-+*]|\d{1,9}[.)])(?: +(.*?))?(\r\n?|\n|$)/gm)) {
        if (match[0] && !/[`<>\[\]#]/.test(match[3] ?? '')) rows.push(match);
      }
      if (from < 0 || to > source.length || !rows.length || rows.length !== start.count ||
          raw.split(/\r\n?|\n/).some(row => row && !/^ *(?:[-+*]|\d{1,9}[.)])(?: +[^`<>\[\]#]+|[ \t]*)$/.test(row))) {
        return reject('Use Advanced to edit across protected Markdown.');
      }
      const selected = [start, end].sort((a, b) => a.from - b.from);
      if (rows[0][3] !== selected[0].text || rows.at(-1)[3] !== selected.at(-1).text) return reject('Use Advanced to edit across protected Markdown.');
      const ending = /^(?:\r\n|(?<!\r)\n|\r(?!\n))/.exec(source.slice(to))?.[0] ?? '';
      const next = /^(?:\r\n|(?<!\r)\n|\r(?!\n)){2}/.exec(source.slice(to))?.[0] ?? '';
      const preceding = /(?:\r\n|(?<!\r)\n|\r(?!\n)){2}$/.exec(source.slice(0, from))?.[0] ?? '';
      const finish = to + (preceding && next ? next.length : ending.length);
      const candidate = source.slice(0, from) + source.slice(finish);
      const parsed = scan(candidate);
      if (!parsed || !records || !parsed.length && candidate.trim()) return reject('Use Advanced to edit across protected Markdown.');
      const inventory = text => [...text.matchAll(/^ *(?:[-+*]|\d{1,9}[.)])(?: +(.*?))?(?:\r\n?|\n|$)/gm)].map(match => match[1] ?? '');
      const before = inventory(source.slice(0, from) + source.slice(finish)), after = inventory(candidate);
      if (after.length !== before.length || after.some((text, i) => text !== before[i])) {
        return reject('Use Advanced to edit across protected Markdown.');
      }
      const update = open(candidate, opaqueRanges, parsed);
      const result = admit({ ...update, validation: 'whole' }, { from, to: finish, insert: '' }, update.state, undefined, undefined, base);
      return { ...result, from, to: finish };
    },
    replaceListText(at, run, start, end, insert, finalBackspace = false) {
      const base = current, { records, source } = base;
      const first = records?.findIndex(record => record.from === at);
      const record = records?.[first];
      const location = record?.listText && listTextLocation(record.listText, run);
      const part = location?.part;
      const ambiguous = () => reject('This list edit would change protected Markdown. Use Advanced.');
      const rendered = this.renderedBlocks().find(block => block.from === at);
      const ordinary = rendered?.type === 'list' && rendered.node?.type === nodes.ordered_list &&
        rendered.node.childCount === 1 && record.listText?.items.length === 1;
      if (!part || !rendered || rendered.kind !== 'Unsupported list' && !ordinary ||
          !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > end || end > part.text.length ||
          !source.startsWith(listTextSpelling(part), at + part.from) ||
          /[\r\n]/.test(insert) || invalidText.test(insert)) return ambiguous();
      const text = part.text.slice(0, start) + insert + part.text.slice(end);
      if (text === part.text) return { status: 'unchanged' };
      const { item, path } = location;
      const emptying = finalBackspace && text === '' && item.parts.length === 1 && part.from === item.line.content &&
        !part.leading && part.from + part.text.length === item.line.to && part.text.trim() &&
        listGraphemes.segment(part.text).containing(0)?.segment === part.text;
      if (!text.isWellFormed() || !text.trim() && !emptying || expandShortcodes && expandShortcodes(text) !== text) return ambiguous();
      let from = at + listTextOffset(part, part.leading ? 0 : start);
      const to = at + listTextOffset(part, part.leading ? part.text.length : end) + (part.placeholder?.length ?? 0);
      if (part.leading) insert = encodeListLeadingSpaces(text);
      if (part.fill) insert = part.fill + insert;
      // Use the same empty spelling as Enter so checkboxes and nested dashes
      // reparse as the same item, not as plain text or a Setext underline.
      if (emptying && (item.checked !== null || path.length && item.line.marker === '-')) insert = emptyListSpace;
      else if (emptying && to === source.length && source[from - 1] === ' ') {
        const prior = records[first - 1];
        if (!item.line.from && (prior?.type === 'paragraph' || prior?.type === 'table') &&
            /^(?:\r\n?|\n)$/.test(source.slice(prior.to, at))) {
          insert = emptyListSpace;
        } else {
          // Marked mistakes a lone terminal separator for a newline. The bare
          // marker stays mapped and its fill restores the space on typing.
          from--;
        }
      }
      const candidate = source.slice(0, from) + insert + source.slice(to);
      const delta = insert.length - (to - from);
      // Compare all runs, not just the new string: nesting, checkbox state,
      // link resolution and adjacent runs must survive unchanged.
      const signature = (plan, edited) => JSON.stringify(plan, (key, value) =>
        ['from', 'painted', 'line', 'placeholder', 'fill', 'leading', 'beforeLink'].includes(key) ? undefined :
          edited && value === part ? { ...part, text } : value);
      const splice = { from, to, insert };
      const last = listLineEnd(source, record.to);
      const nextEnd = last + delta;
      // Only syntax that can open protected constructs or change run boundaries
      // needs the whole-source path; ordinary printable punctuation is literal.
      const plainRun = value => /^[\x20-\x7e]*$/.test(value) && !/[<>&[\]\\`*_~@|]/.test(value);
      if (!fullValidation && (!record.listText.split || listTextOnly(record.listText)) &&
          !part.beforeLink && plainRun(part.text) && plainRun(text) &&
          blankBounded(source, at, last, true) && record.listLinks) {
        // Keep the real line ending so the isolated lexer trims terminal
        // spaces the same way it does before the next document block.
        const ending = /^(?:\r\n|[\r\n])/.exec(candidate.slice(nextEnd, nextEnd + 2))?.[0] ?? '';
        const local = scan(candidate.slice(at, nextEnd + ending.length), record.listLinks);
        const next = local?.[0];
        const changed = next?.listText && listTextLocation(next.listText, run)?.part;
        // The lexer can trim the final row's authored spaces. Check the
        // physical line boundary, but retain the actual lexer-owned end.
        const end = next && at + next.to;
        if (local?.length === 1 && next.from === 0 && listLineEnd(candidate, end) === nextEnd &&
            changed?.text === text && (emptying || (changed.painted ?? changed.text)) &&
            signature(next.listText, false) === signature(record.listText, true)) {
          // The isolated list retains its opaque section. Replace its exact
          // excerpt and shift later source spans without reopening other blocks.
          const { state, owners } = base;
          let recordOffset = 0, position = null, ordinarySection = null;
          state.doc.forEach((node, offset, i) => {
            if (recordOffset === first && node.attrs.label === 'Unsupported list') position = offset;
            if (recordOffset === first && ordinary && node.type === nodes.section) {position=offset;ordinarySection=node;}
            recordOffset += owners[i]?.count ?? 1;
          });
          if (position != null) {
            const replacement = ordinarySection ? nodes.section.create(ordinarySection.attrs,block(next.token)) :
              opaque('Unsupported list', candidate.slice(at, end));
            const updated = state.apply(ordinarySection ? state.tr.replaceWith(position,position+ordinarySection.nodeSize,replacement) :
              state.tr.setNodeMarkup(position, undefined, replacement.attrs));
            const nextRecords = rebaseSingleRecord(records, first, delta).slice();
            nextRecords[first] = { ...nextRecords[first], to: end, listText: next.listText };
            const nextOwners = !delta ? owners : owners.map(owner => owner?.first > first ?
              { ...owner, from: owner.from + delta, to: owner.to + delta } : owner);
            return admit({ source: candidate, records: nextRecords, owners: nextOwners, validation: 'local' },
              splice, updated, undefined, undefined, base);
          }
        }
      }
      const parsed = scan(candidate);
      if (parsed?.length !== records.length || !sameRecords(records, parsed, 0, 0, first, 0) ||
          !sameRecords(records, parsed, first + 1, first + 1, records.length - first - 1, delta) ||
          parsed[first].from !== at || !parsed[first].listText ||
          listLineEnd(candidate, parsed[first].to) !== nextEnd) return ambiguous();
      if (signature(parsed[first].listText, false) !== signature(record.listText, true)) return ambiguous();
      const update = open(candidate, opaqueRanges, parsed);
      if (update.state.doc.child(first).attrs.label !== 'Unsupported list') return ambiguous();
      return admit({ ...update, validation: 'whole' }, { from, to, insert }, update.state, undefined, undefined, base);
    },
    splitListText(at, run, offset) {
      const base = current, { records, source } = base;
      const first = records?.findIndex(record => record.from === at);
      const record = records?.[first];
      const location = record?.listText && listTextLocation(record.listText, run);
      const ambiguous = () => reject('This list split would change protected Markdown. Use Advanced.');
      if (!location || this.renderedBlocks().find(block => block.from === at)?.kind !== 'Unsupported list') return ambiguous();
      const { plan, index, item, part, path } = location;
      if (item.following?.some(entry => entry.prose != null)) return ambiguous();
      if (!Number.isInteger(offset) || offset < 0 || offset > part.text.length || !part.text ||
          !source.startsWith(listTextSpelling(part), at + part.from)) return ambiguous();
      const { line } = item, end = lastListTextLine(item);
      const seam = at + listTextOffset(part, offset);
      const left = source.slice(at + line.content, seam), right = source.slice(seam, at + line.to);
      if (expandShortcodes && (expandShortcodes(left) !== left || expandShortcodes(right) !== right)) return ambiguous();
      const number = plan.start + index + 1;
      if (plan.ordered && number > 999999999) return ambiguous();
      const marker = plan.ordered ? `${number}${line.marker.at(-1)}` : line.marker;
      const task = item.checked !== null;
      const ending = end.ending || line.ending ||
        source.slice(at + end.to).match(/^(?:\r\n?|\n)/)?.[0] ||
        source.slice(0, at + line.from).match(eols)?.at(-1) || '\n';
      const body = text => task && !text ? emptyListSpace : encodeListLeadingSpaces(text);
      // Descendants stay with the authored item. Renumber only following
      // canonical siblings in this list, not children or custom spellings.
      const after = plan.items.slice(index + 1);
      let suffix = '', cursor = at + end.to;
      const renumber = [];
      for (const [i, sibling] of after.entries()) {
        const old = number + i;
        if (!plan.ordered || sibling.line.marker.slice(0, -1) !== String(old)) continue;
        // A wider marker can outdent an existing child. The list still
        // renders the correct ordinal when this authored marker is retained.
        if (sibling.nested && String(old + 1).length > String(old).length &&
            sibling.nested.items[0].line.indent.length < sibling.line.indent.length + String(old + 1).length + 2) continue;
        const markerAt = at + sibling.line.from + sibling.line.indent.length;
        suffix += source.slice(cursor, markerAt) + String(old + 1);
        cursor = markerAt + String(old).length;
        renumber.push([index + i + 2, sibling.line.marker]);
      }
      const from = seam, to = cursor;
      const emptyLeft = !left && (task || path.length && line.marker === '-') ? emptyListSpace : '';
      const insert = emptyLeft + source.slice(at + line.to, at + end.to) +
        ending + line.indent + marker + (right || task ? ' ' : '') + (task ? '[ ] ' : '') + body(right) + suffix;
      const candidate = source.slice(0, from) + insert + source.slice(to);
      const delta = insert.length - (to - from);
      const last = listLineEnd(source, record.to), nextEnd = last + delta;
      const local = !fullValidation && (!record.listText.split || listTextOnly(record.listText)) &&
        blankBounded(source, at, last, true) &&
        !adjacentList(source, record, records[first - 1]) && !adjacentList(source, record, records[first + 1]) &&
        scan(candidate.slice(at, nextEnd) + (/^(?:\r\n|[\r\n])/.exec(candidate.slice(nextEnd))?.[0] ?? ''), record.listLinks);
      const parsed = local?.length === 1 && local[0].from === 0 &&
        listLineEnd(candidate, at + local[0].to) === nextEnd ? local : scan(candidate);
      if (parsed?.length !== (parsed === local ? 1 : records.length) || parsed !== local &&
          (!sameRecords(records, parsed, 0, 0, first, 0) ||
          !sameRecords(records, parsed, first + 1, first + 1, records.length - first - 1, delta) ||
          parsed[first].from !== at) ||
          !parsed[parsed === local ? 0 : first].listText ||
          listLineEnd(candidate, (parsed === local ? at : 0) + parsed[parsed === local ? 0 : first].to) !== nextEnd) return ambiguous();
      const nextRecord = parsed[parsed === local ? 0 : first];
      const partIndex = item.parts.indexOf(part);
      const shape = listTextShape(record.listText, row => row === item ? [
        { ...item, parts: [...item.parts.slice(0, partIndex), { ...part, text: part.text.slice(0, offset) }] },
        { checked: task ? false : null, parts: [{ ...part, text: part.text.slice(offset) }, ...item.parts.slice(partIndex + 1)],
          nested: null, ...(item.following && { following: [] }) },
      ] : null);
      if (JSON.stringify(listTextShape(nextRecord.listText)) !== JSON.stringify(shape)) return ambiguous();
      // A split list may have several child lists under one parent. The
      // newly painted run follows the last authored byte of the old subtree.
      const nextPlan = !record.listText.split &&
        path.reduce((list, parent) => list.items[parent].nested, nextRecord.listText);
      const findNext = list => {
        for (const row of list.items) {
          if (row.line.from === end.to - right.length + emptyLeft.length + ending.length) return row.parts[0];
          for (const { list } of row.following ?? (row.nested ? [{ list: row.nested }] : [])) {
            const found = list && findNext(list);
            if (found) return found;
          }
        }
      };
      const next = nextPlan ? nextPlan.items[index + 1].parts[0] : findNext(nextRecord.listText);
      if (next?.run == null) return ambiguous();
      const remember = result => {
        if (result.status === 'changed') mappedSplitRenumber = { source: candidate, at, run: next.run, markers: renumber };
        return result;
      };
      if (parsed === local) {
        const { state, owners } = base;
        let recordOffset = 0, position = null;
        state.doc.forEach((node, offset, i) => {
          if (recordOffset === first && node.attrs.label === 'Unsupported list') position = offset;
          recordOffset += owners[i]?.count ?? 1;
        });
        if (position == null) return ambiguous();
        const replacement = opaque('Unsupported list', candidate.slice(at, at + nextRecord.to));
        const updated = state.apply(state.tr.setNodeMarkup(position, undefined, replacement.attrs));
        const nextRecords = rebaseSingleRecord(records, first, delta).slice();
        nextRecords[first] = { ...nextRecords[first], to: at + nextRecord.to, listText: nextRecord.listText,
          listLinks: nextRecord.listLinks };
        const nextOwners = !delta ? owners : owners.map(owner => owner?.first > first ?
          { ...owner, from: owner.from + delta, to: owner.to + delta } : owner);
        const result = remember(admit({ source: candidate, records: nextRecords, owners: nextOwners, validation: 'local' },
          { from, to, insert }, updated, undefined, undefined, base));
        return { ...result, caret: { from: at, listTextRun: next.run, anchor: 0, head: 0, reveal: true } };
      }
      const update = open(candidate, opaqueRanges, parsed);
      if (update.state.doc.child(first).attrs.label !== 'Unsupported list') return ambiguous();
      const result = remember(admit({ ...update, validation: 'whole' }, { from, to, insert }, update.state, undefined, undefined, base));
      return { ...result, caret: { from: at, listTextRun: next.run, anchor: 0, head: 0, reveal: true } };
    },
    historyBlock({ from, to }) {
      const { records, owners, state } = current;
      const first = records?.findIndex(record => record.from <= from && to <= record.to);
      if (first == null || first < 0) return null;
      const record = records[first];
      let index = 0;
      for (let i = 0; i < state.doc.childCount; i++) {
        const owner = owners[i], count = owner?.count ?? 1;
        if (index === first && count === 1) {
          const node = state.doc.child(i);
          if (owner ? record.type === 'paragraph' || record.type === 'list' ||
            record.type === 'code' && node.firstChild?.type === nodes.code_block && node.firstChild.attrs.lang === '' :
            record.type === 'table' && node.attrs.label === 'Table') {
            return { record, node, first, index: i, writable: !!owner,
              raw: current.source.slice(record.from, record.to) };
          }
          return null;
        }
        if (index > first) break;
        index += count;
      }
      return null;
    },
    snapshot() { return current; },
    restore(snapshot) {
      if (typeof snapshot?.source !== 'string' || !snapshot.records) return false;
      current = snapshot;
      return true;
    },
    stageHistoryBlock(before, target, source) {
      const base = current;
      const { records, owners, state } = base;
      const { first, index, record, node, writable } = before;
      const next = target.record, delta = source.length - base.source.length;
      // The exact host entry authorizes this one section, not a reconstruction
      // of the document or a second call through acceptChange.
      if (target.first !== first || target.index !== index || target.writable !== writable ||
          record !== records?.[first] || node !== state.doc.maybeChild(index) ||
          record.type !== next.type && !(['paragraph', 'code'].includes(record.type) &&
            ['paragraph', 'code'].includes(next.type)) || record.from !== next.from || record.to + delta !== next.to ||
          source.slice(next.from, next.to) !== target.raw ||
          base.source.slice(0, record.from) !== source.slice(0, next.from) ||
          base.source.slice(record.to) !== source.slice(next.to)) return null;
      if (record.type !== next.type) {
        const raw = source.slice(next.from, next.to);
        const parsed = scan(raw);
        if (parsed?.length !== 1 || parsed[0].token.type !== next.type || parsed[0].from !== 0 ||
            parsed[0].to !== raw.length || !block(parsed[0].token)?.eq(target.node.firstChild) ||
            !blankBounded(base.source, record.from, record.to, true)) return null;
      }
      let at = 0;
      for (let i = 0; i < index; i++) at += state.doc.child(i).nodeSize;
      const update = {
        source, validation: 'local',
        records: rebaseSingleRecord(records, first, delta, next.type),
        owners: owners.map((owner, i) => owner && i >= index ? {
          ...owner, from: i === index ? owner.from : owner.from + delta, to: owner.to + delta,
        } : owner),
        state: state.apply(state.tr.replaceWith(at, at + node.nodeSize, target.node)),
      };
      return () => {
        if (current !== base) return false;
        current = update;
        return true;
      };
    },
    replaceContextualBlock({ from, to, kind, localTableCell = false }, candidate, guard, viewportMutation) {
      const { source, records, owners, state } = current;
      if (!records || !['Table', 'Mermaid'].includes(kind) || candidate === source ||
          !candidate.isWellFormed() || !Number.isInteger(from) || !Number.isInteger(to)) return null;
      const delta = candidate.length - source.length;
      const end = to + delta;
      if (end <= from || candidate.slice(0, from) !== source.slice(0, from) ||
          candidate.slice(end) !== source.slice(to)) return null;
      const first = records.findIndex(record => record.from === from && record.to === to);
      if (first < 0) return null;
      let index = 0, target = null;
      state.doc.forEach((node, at, i) => {
        const owner = owners[i];
        if (index === first && !owner && node.type === nodes.opaque && node.attrs.label === kind) {
          target = { at, i, node };
        }
        index += owner?.count ?? 1;
      });
      if (!target) return null;
      const original = source.slice(from, to), raw = candidate.slice(from, end);
      const splice = minimalSplice(from, original, raw);
      let nextRecords;
      if (localTableCell && kind === 'Table' && records[first].type === 'table' &&
          blankBounded(source, from, to, true) &&
          !/[\r\n]/.test(source.slice(splice.from, splice.to) + splice.insert) &&
          !/@@@|`{3}/.test(original) && !/@@@|`{3}/.test(raw)) {
        // A single physical line in an isolated, ordinary GFM table cannot
        // consume neighbors or introduce a document-level reference/fence.
        const table = scan(raw);
        if (table?.length === 1 && table[0].from === 0 && table[0].to === raw.length &&
            table[0].token.type === 'table') nextRecords = rebaseSingleRecord(records, first, delta);
      }
      const validation = nextRecords ? 'local' : 'whole';
      if (!nextRecords) {
        const next = scan(candidate);
        const changed = next?.[first];
        if (next?.length !== records.length || changed?.from !== from || changed.to !== end ||
            changed.token.type !== records[first].type || label(changed) !== kind ||
            !sameRecords(records, next, 0, 0, first, 0) ||
            !sameRecords(records, next, first + 1, first + 1, records.length - first - 1, delta)) return null;
        nextRecords = recordIndex(next);
      }
      const { at, i, node } = target;
      const replacement = opaque(kind, raw);
      const updatedState = state.apply(state.tr.replaceWith(at, at + node.nodeSize, replacement));
      const update = { source: candidate, records: nextRecords, validation,
        owners: owners.map((owner, position) => owner && position > i ?
          { ...owner, from: owner.from + delta, to: owner.to + delta } : owner) };
      return admit(update, splice, updatedState, guard, viewportMutation);
    },
    insertBlankLines(at, count, reuseGap = false) {
      const base = current, { source } = base;
      const boundary = Number.isInteger(at) && (count === 1 || count === 2) &&
        !(source[at - 1] === '\r' && source[at] === '\n') && insertionBoundary(at, reuseGap);
      if (!boundary) return reject('This is not a safe Markdown block boundary.');
      const { first } = boundary;
      // Only a lexical separator may grow. In particular, do not split a
      // protected body or turn a tight list into a loose one.
      const start = base.records[first - 1]?.to ?? Number(source.charCodeAt(0) === 0xfeff);
      const end = base.records[first]?.from ?? source.length;
      if (!/^[ \t\r\n]*$/.test(source.slice(start, end))) return reject('This is not a safe Markdown block boundary.');
      let ending = source.slice(start, at).match(eols)?.at(-1) ?? boundary.ending;
      if (ending === '\r' && source[at] === '\n' || ending === '\n' && source[at - 1] === '\r') ending = '\r\n';
      const insert = ending.repeat(count);
      const result = replaceAtBoundary(first, 0, at, at, insert, null, undefined, null, undefined, base);
      if (result.status !== 'changed') return result;
      // The stop belongs before its line ending, not at the following block.
      // The first ending must finish any unterminated block or indented line.
      const needsLineEnd = first && at === start || /[ \t]/.test(source[at - 1] ?? '');
      const firstLine = at + (needsLineEnd ? ending.length : 0);
      return { ...result, lines: Array.from({ length: count }, (_, i) => firstLine + i * ending.length) };
    },
    insertParagraph(at, text, reuseGap = false) {
      if (!current.records || !text || !text.isWellFormed() || invalidText.test(text) || text.includes('\n')) {
        return reject('Enter a line of plain text.');
      }
      const base = current;
      // An erase can bring an old CR and LF together. Only the erased-gap path
      // may reopen that seam; the full rescan still checks both neighbors.
      const boundary = insertionBoundary(at, reuseGap);
      if (!boundary) return reject('This is not a safe Markdown block boundary.');
      const { first, before, after } = boundary;
      const paragraph = nodes.paragraph.create(null, schema.text(text));
      const raw = serializeBlock(paragraph);
      if (expandShortcodes && expandShortcodes(raw) !== raw) return rejectShortcode();
      if (current !== base) return rejectStale();
      const separated = before + raw + after;
      if (reuseGap && separated !== raw) {
        return replaceAtBoundary(first, 0, at, at, raw, paragraph, undefined, separated, undefined, base);
      }
      const local = !fullValidation && ((!reuseGap && insertAtIsolatedLiteralGap(first, at, before, raw, after, paragraph)) ||
        insertAtLiteralOrdinaryGap(first, at, before, raw, after, paragraph));
      if (local) return local;
      return replaceAtBoundary(first, 0, at, at, separated, paragraph, undefined, null, undefined, base);
    },
    imageTarget(block) {
      return block.kind === 'Image' ? standaloneImage(readBlock(block)) : null;
    },
    codeTarget(block) {
      const fence = readFence(block);
      if (!fence) return null;
      const protectedSource = opaqueRanges?.(current.source);
      return { language: fence.language, editable: !protectedSource?.some(range =>
        range.from < block.to && range.to > block.from) && fence.language === fence.info };
    },
    toggleInlineCode(anchor, head, { composing = false, keepsSpecialBlocks } = {}) {
      const { state, source, records, owners } = current;
      const refuse = (reasonCode = 'codeSelection') => reject(
        'Select part of one plain paragraph line or one inline code span. Use Advanced for other code changes.', reasonCode);
      if (composing || ![anchor, head].every(pos => Number.isInteger(pos) && pos > 0 && pos < state.doc.content.size) ||
          anchor === head) return refuse(composing ? 'composing' : 'codeSelection');
      const selection = TextSelection.between(state.doc.resolve(anchor), state.doc.resolve(head));
      const { $from, $to } = selection;
      const owner = owners[$from.index(0)];
      const paragraph = $from.parent;
      if (selection.anchor !== anchor || selection.head !== head || $from.depth !== 2 ||
          !$from.sameParent($to) || paragraph.type !== nodes.paragraph || !owner ||
          (!$from.parentOffset && $to.parentOffset === paragraph.content.size)) return refuse();
      const first = owner.first + $from.index(1);
      const record = records?.[first];
      if (record?.type !== 'paragraph' || first >= owner.first + owner.count) return refuse();
      const { from, to } = record;
      const original = source.slice(from, to), text = paragraph.textContent;
      const start = $from.parentOffset, end = $to.parentOffset, selected = text.slice(start, end);
      if (/[\r\n]/.test(original) || original.includes('@@@') || !selected.isWellFormed() ||
          expandShortcodes && expandShortcodes(original) !== original) return refuse('projection');
      const parsed = readBlock({ from, to });
      if (parsed?.token.type !== 'paragraph') return refuse('projection');
      const edit = inlineCodeReplacement(parsed, original, start, end);
      if (!edit) return refuse('codeWrapped');
      const { left, right, remove } = edit;
      const tr = state.tr.setSelection(selection);
      if (remove) tr.removeMark(selection.from, selection.to, marks.code);
      else tr.addMark(selection.from, selection.to, marks.code.create());
      const nextParagraph = tr.doc.resolve(selection.from).parent;
      const canonical = serializeBlock(nextParagraph);
      const prefix = original.slice(0, left), suffix = original.slice(right);
      let insert = codeSpan(selected);
      if (remove) {
        // A newly unmarked run can join adjacent prose and become a link or
        // paragraph delimiter. Serialize in context, but never respell either neighbor.
        const unwrapped = spellEdges(original, canonical, !!prefix, !!suffix);
        if (unwrapped.length < prefix.length + suffix.length ||
            !unwrapped.startsWith(prefix) || !unwrapped.endsWith(suffix)) return refuse('projection');
        insert = unwrapped.slice(prefix.length, unwrapped.length - suffix.length);
      }
      const replacement = prefix + insert + suffix;
      if (replacement.includes('@@@')) return refuse('projection');
      if (expandShortcodes && expandShortcodes(replacement) !== replacement) return rejectShortcode();
      const changed = nodes.section.create(null, nextParagraph);
      const [local, ...extra] = scan(replacement) ?? [];
      if (extra.length || local?.token.type !== 'paragraph' || local.from !== 0 || local.to !== replacement.length ||
          !block(local.token)?.eq(nextParagraph) || canonical !== canonicalParagraph(replacement)) return refuse('projection');
      const splice = { from: from + left, to: from + right, insert };
      const candidate = source.slice(0, splice.from) + insert + source.slice(splice.to);
      const delta = insert.length - (right - left);
      // Only a blank-bounded single paragraph can use the cheap witness.
      // Longer backtick runs can also change the renderer's Mermaid prepass.
      const longTicks = original.includes('```') || replacement.includes('```');
      const localProof = !fullValidation && !longTicks && blankBounded(source, from, to);
      const next = localProof ? rebaseSingleRecord(records, first, delta) :
        validateWhole(current, { from, first, count: 1 }, changed, candidate, replacement, delta)?.records;
      if (!next) return refuse('projection');
      const rebased = !delta ? owners : owners.map(entry => entry === owner ? { ...entry, to: entry.to + delta } :
        entry.first > first ? { ...entry, from: entry.from + delta, to: entry.to + delta } : entry);
      return admit({ source: candidate, owners: rebased, records: next, validation: localProof ? 'local' : 'whole' },
        splice, state.apply(tr), longTicks ? keepsSpecialBlocks : undefined);
    },
    updateCodeLanguage(from, to, language, guard, viewportMutation) {
      const { source, records, owners, state } = current;
      const first = records?.findIndex(record => record.from === from && record.to === to) ?? -1;
      const record = records?.[first], fence = readFence(record);
      if (!fence || fence.language !== fence.info ||
          opaqueRanges?.(source)?.some(range => range.from < to && range.to > from) || typeof language !== 'string' ||
          !/^[\w-]*$/.test(language) || /^mermaid$/i.test(language)) {
        return reject('Use Advanced to change this fence.');
      }
      if (language === fence.language) return { status: 'unchanged' };
      // Body text can be read-only even when the opening label has an exact splice.
      const splice = { from: fence.from, to: fence.to, insert: language };
      const candidate = source.slice(0, splice.from) + language + source.slice(splice.to);
      const delta = language.length - (fence.to - fence.from);
      const end = to + delta;
      const original = source.slice(from, to), replacement = candidate.slice(from, end);
      const openLine = /^```[\w-]+(?:\r\n|\r|\n)/;
      const closeLine = /(?:\r\n|\r|\n)```$/;
      const matchesFence = (changed, start, stop) => changed?.from === start && changed.to === stop &&
        changed.token.type === 'code' && (changed.token.lang ?? '') === language && changed.token.text === fence.text;
      let local;
      // A nonempty bare label cannot become a raw-table closer, a Mermaid
      // opener or a reference definition. Both fenced boundaries and every
      // body byte stay fixed. Keep full validation for other spellings.
      if (!fullValidation && openLine.test(original) && openLine.test(replacement) &&
          closeLine.test(original) && blankBounded(source, from, to, true)) {
        const next = scan(replacement);
        if (next?.length === 1 && matchesFence(next[0], 0, replacement.length)) {
          let index = 0;
          state.doc.forEach((section, at, i) => {
            const owner = owners[i];
            if (index === first && (!owner || owner.count === 1)) {
              const projected = block(next[0].token);
              const writable = projected && serializeBlock(projected) === next[0].raw &&
                new Set(replacement.match(eols)).size <= 1;
              if (!!writable === !!owner) {
                const changed = owner ? section.copy(Fragment.from(projected)) : opaque(label(next[0]), replacement);
                local = { source: candidate, records: rebaseSingleRecord(records, first, delta), validation: 'local',
                  owners: delta ? owners.map((entry, j) => !entry || j < i ? entry :
                    { ...entry, from: entry.from + (j === i ? 0 : delta), to: entry.to + delta }) : owners,
                  state: state.apply(state.tr.replaceWith(at, at + section.nodeSize, changed)) };
              }
            }
            index += owner?.count ?? 1;
          });
        }
      }
      if (viewportMutation?.code) Object.assign(viewportMutation.code, { from, to, end, splice, text: fence.text, language });
      if (local) return admit(local, splice, local.state, guard ?? false, viewportMutation);
      const next = scan(candidate);
      const changed = next?.[first];
      if (next?.length !== records.length || !sameRecords(records, next, 0, 0, first, 0) ||
          !sameRecords(records, next, first + 1, first + 1, records.length - first - 1, delta) ||
          !matchesFence(changed, from, end) ||
          opaqueRanges?.(candidate)?.some(range => range.from < changed.to && range.to > changed.from)) {
        return reject('The language would change more than the code fence. Use Advanced.');
      }
      const update = open(candidate, opaqueRanges);
      if (viewportMutation?.code && language === 'javascript' && splice.from === from + 3 && splice.to === splice.from &&
          /^```(?:\r\n|\r|\n)/.test(original) && closeLine.test(original) && blankBounded(source, from, to, true)) {
        // A whole-source proof can still replace just the mounted PRE. Do not
        // promote label insertion to local source validation.
        viewportMutation.code.projectWholeRelabel = true;
      }
      return admit({ ...update, validation: 'whole' }, splice, update.state, guard ?? keepsSpecialBlocks, viewportMutation);
    },
    insertImage(at, fields, reuseGap = false, viewportMutation) {
      const boundary = insertionBoundary(at, reuseGap);
      if (!boundary) return reject('Choose a paragraph gap or another safe block boundary.');
      const raw = imageMarkdown(fields);
      if (!raw) return reject('Enter an HTTPS URL or local path and plain, single-line image text.');
      if (expandShortcodes && expandShortcodes(raw) !== raw) return rejectShortcode();
      const { first, before, after } = boundary;
      const separated = before + raw + after;
      return reuseGap && raw !== separated
        ? replaceAtBoundary(first, 0, at, at, raw, raw, undefined, separated, viewportMutation)
        : replaceAtBoundary(first, 0, at, at, separated, raw, undefined, null, viewportMutation);
    },
    updateImage(from, to, fields, viewportMutation) {
      const first = current.records?.findIndex(record => record.from === from && record.to === to) ?? -1;
      const record = current.records?.[first];
      const protectedSource = opaqueRanges?.(current.source);
      const target = record && !protectedSource?.some(range => range.from < to && range.to > from) &&
        standaloneImage(readBlock(record));
      if (!target) return reject('This image is not directly editable. Use Advanced.');
      if (!fields) return replaceAtBoundary(first, 1, from, to, '', null, undefined, null, viewportMutation);
      const raw = imageMarkdown(fields, target);
      if (!raw) return reject('Enter an HTTPS URL or local path and plain, single-line image text.');
      if (raw === target.raw) return { status: 'unchanged' };
      if (expandShortcodes && expandShortcodes(raw) !== raw) return rejectShortcode();
      return replaceAtBoundary(first, 1, from, to, raw, raw, undefined, null, viewportMutation);
    },
    removeSoleEmptyList(at) {
      const { source, records } = current;
      const first = records?.findIndex(record => record.from === at) ?? -1;
      const selected = this.renderedBlocks().find(record => record.from === at);
      if (first < 0 || !selected?.node || selected.node.childCount !== 1 || selected.node.textContent ||
          (selected.type !== 'list')) return reject('The list is not an empty writable list.');
      // Remove only the list marker, not an adjacent block's separator.
      return replaceAtBoundary(first, 1, selected.from, selected.to, '', null);
    },
    removeParagraphs(at, last = at) {
      const first = current.records?.findIndex(record => record.from === at) ?? -1;
      const selected = this.renderedBlocks().filter(record => at <= record.from && record.from <= last);
      if (first < 0 || selected.at(-1)?.from !== last || selected.some(record => record.node?.type !== nodes.paragraph)) {
        return reject('This is not a writable paragraph range.');
      }
      return replaceAtBoundary(first, selected.length, at, selected.at(-1).to, '', null,
        'Erasing this text would change neighboring Markdown. Use Advanced to remove it.');
    },
    emptyListGap(at, index) {
      const { source, records } = current;
      const first = records?.findIndex(record => record.from === at) ?? -1;
      const record = records?.[first];
      const selected = this.renderedBlocks().find(block => block.from === at);
      if (!record || selected?.type !== 'list' || !selected.node || !Number.isInteger(index) || index < 0 ||
          index >= selected.node.childCount - 1 || selected.node.child(index).textContent) return null;
      const raw = source.slice(at, record.to);
      const items = exactListItems(raw, selected.node);
      const item = items?.[index];
      if (!item?.ending || item.body) return null;
      const { ending } = item;
      const from = at + item.from, to = at + item.to;
      const left = index ? raw.slice(0, items[index - 1].to) : '';
      const right = raw.slice(item.to + ending.length);
      const seam = index ? items[index - 1].ending : first ? source.slice(records[first - 1].to, at) : '';
      const seamEndings = seam.match(eols) ?? [];
      const prefix = seamEndings.length === 1 ? seamEndings[0] : '';
      const plan = (kind, markdown) => {
        if (current.records !== records || current.source !== source || !markdown) return null;
        const atom = markdown.replace(eols, ending);
        const insert = prefix + atom + ending;
        const candidate = source.slice(0, from) + insert + source.slice(to);
        const next = scan(candidate);
        const extra = index ? 2 : 1;
        const delta = insert.length - (to - from);
        const atomAt = from + prefix.length, atomEnd = atomAt + atom.length;
        const rightAt = atomEnd + 2 * ending.length;
        const changed = next?.[first + extra - 1], following = next?.[first + extra];
        const listPart = (part, position, spelling, order) => part?.from === position &&
          part.token.type === 'list' && part.token.ordered === (order != null) &&
          (order == null || part.token.start === order) &&
          candidate.slice(part.from, part.to) === spelling;
        const order = selected.node.attrs.order;
        if (next?.length !== records.length + extra ||
            !sameRecords(records, next, 0, 0, first, 0) ||
            !sameRecords(records, next, first + 1, first + extra + 1, records.length - first - 1, delta) ||
            (index && !listPart(next[first], at, left, order)) ||
            !listPart(following, rightAt, right, order == null ? null : order + index + 1) ||
            changed?.from !== atomAt || changed.to !== atomEnd || label(changed) !== kind) return null;
        return { candidate, splice: { from, to, insert }, caret: { from: rightAt, item: 0, anchor: 0, head: 0 } };
      };
      return { from, plan };
    },
    replaceEmptyListItem(at, index, text) {
      const selected = this.renderedBlocks().find(record => record.from === at);
      const list = selected?.node;
      if (selected?.type !== 'list' || !list || !Number.isInteger(index) || index < 0 ||
          index >= list.childCount - 1 || list.child(index).textContent) {
        return reject('The list item is not an empty writable boundary.');
      }
      if (!text || !text.isWellFormed() || invalidText.test(text) || text.includes('\n')) {
        return reject('Enter a line of plain text.');
      }
      const items = [];
      list.forEach(item => items.push(item));
      const left = index ? list.copy(Fragment.fromArray(items.slice(0, index))) : null;
      const attrs = list.type === nodes.ordered_list ? { order: list.attrs.order + index + 1 } : list.attrs;
      const right = list.type.create(attrs, items.slice(index + 1));
      const paragraph = nodes.paragraph.create(null, schema.text(text));
      const first = current.records.findIndex(record => record.from === at);
      const original = current.source.slice(at, selected.to);
      const itemsAt = exactListItems(original, list);
      const item = itemsAt?.[index];
      const children = left ? [left, paragraph, right] : [paragraph, right];
      const line = serializeBlock(paragraph);
      const listGap = item?.ending ? {
        at, index, original,
        prefix: left ? original.slice(0, item.from) + itemsAt[index - 1].ending : '',
        suffix: item.ending + original.slice(item.to),
      } : null;
      // A lone exclamation mark is a paragraph, not a Markdown opener.
      // Keep the ordinary text grammar and the list seam proof unchanged.
      const literalGapLine = plainLine.test(line) || line === '!';
      if (item?.ending && literalList(original) && literalGapLine &&
          (!expandShortcodes || !line.includes(':') || expandShortcodes(line) === line)) {
        const { prefix, suffix } = listGap;
        const replacement = prefix + line + suffix;
        const local = replacement.length <= 4096 && replaceLiteralListGap(first, 1, replacement, children,
          { index: Number(!!left), offset: 2 + text.length });
        if (local) return { ...local, paragraphStart: at + prefix.length, listGap };
      }
      const position = selected.position + (left?.nodeSize ?? 0);
      const transaction = current.state.tr.replaceWith(selected.position, selected.position + list.nodeSize,
        children);
      if (item) transaction.setMeta('listConversion', {
        index: current.state.doc.resolve(selected.position + 1).index(1), first: index, last: index, unwrap: true, gapLine: line,
      });
      transaction.setSelection(TextSelection.create(transaction.doc, position + 1 + text.length));
      const result = this.submit(transaction);
      if (result.status !== 'changed') return result;
      const paragraphStart = this.renderedBlocks().find(block => block.position === position).from;
      if (listGap && paragraphStart === at + listGap.prefix.length && current.records[first]?.from === at &&
          literalListGapBoundary(first, children.length) &&
          current.source.slice(at, current.records[first + children.length - 1].to) ===
            listGap.prefix + line + listGap.suffix) return { ...result, paragraphStart, listGap };
      return { ...result, paragraphStart };
    },
    restoreEmptyListGap(draft, at) {
      if (!draft || at !== draft.at + draft.prefix.length) return null;
      const { source, records } = current;
      const first = records.findIndex(record => record.from === draft.at);
      const count = draft.index ? 3 : 2;
      const paragraph = records[first + count - 2], last = records[first + count - 1];
      if (first < 0 || paragraph?.from !== at || paragraph.type !== 'paragraph' || last?.type !== 'list' ||
          source.slice(draft.at, at) !== draft.prefix ||
          source.slice(paragraph.to, last.to) !== draft.suffix) return null;
      const parsed = scan(draft.original);
      const list = parsed?.length === 1 && block(parsed[0].token);
      if (!list || list.type !== nodes.ordered_list && list.type !== nodes.bullet_list ||
          list.child(draft.index).textContent) return null;
      let offset = 4;
      for (let i = 0; i < draft.index; i++) offset += list.child(i).nodeSize;
      return replaceLiteralListGap(first, count, draft.original, [list], { index: 0, offset });
    },
    sectionRange(index) {
      if (!current.records || !current.state.doc.maybeChild(index)) return null;
      const owner = current.owners[index];
      if (owner) return { from: owner.from, to: owner.to, kind: 'writable' };
      let first = index;
      for (let i = 0; i < index; i++) first += (current.owners[i]?.count ?? 1) - 1;
      const record = current.records[first];
      if (!record) return null;
      return { from: record.from, to: record.to, kind: current.state.doc.child(index).attrs.label };
    },
    submit(tr, composing = false, keepsSpecialBlocks, viewportMutation) {
      if (composing || tr.getMeta('composition') != null) return reject('IME is deferred in this prototype.', 'composing');
      if (tr.before !== current.state.doc) return reject('This edit belongs to a stale view.', 'stale');
      return submitEdit(current, tr, keepsSpecialBlocks, viewportMutation);
    },
    submitSplit(tr) {
      const base = current, { $cursor: before } = base.state.selection;
      const { $cursor: after } = tr.selection;
      const left = splitPoint(base, before);
      if (!fullValidation && left?.item == null && before && after &&
          before.depth === 2 && after.depth === 2 && before.index(0) === after.index(0) &&
          after.index(1) === before.index(1) + 1 && before.parentOffset > 0 &&
          before.parentOffset < before.parent.content.size && after.parentOffset === 0 &&
          before.parent.childCount === 1 && before.parent.firstChild.isText && !before.parent.firstChild.marks.length) {
        const owner = base.owners[before.index(0)], record = base.records[owner?.first];
        const raw = record && base.source.slice(record.from, record.to);
        if (owner?.count === 1 && record?.type === 'paragraph' && raw === before.parent.textContent &&
            !raw.includes('\n') && !raw.includes('\r') && blankBounded(base.source, record.from, record.to, true)) {
          const ending = base.source.slice(record.to).match(eols)?.[0] ?? base.source.match(eols)?.[0] ?? '\n';
          const separator = ending.repeat(2);
          const leftRaw = canonicalParagraph(raw.slice(0, before.parentOffset));
          const rightRaw = canonicalParagraph(raw.slice(before.parentOffset));
          const replacement = leftRaw + separator + rightRaw;
          if (replacement.includes('@@@')) return reject('This split would expose protected Markdown. Use Advanced.');
          if (expandShortcodes && replacement.includes(':')) {
            const prior = shortcodePositions([raw], expandShortcodes);
            const after = shortcodePositions([replacement], expandShortcodes);
            const edit = minimalSplice(0, raw, replacement), shift = replacement.length - raw.length;
            const beforeCounts = new Map(), afterCounts = new Map();
            for (const alias of prior.values()) beforeCounts.set(alias, (beforeCounts.get(alias) ?? 0) + 1);
            for (const alias of after.values()) afterCounts.set(alias, (afterCounts.get(alias) ?? 0) + 1);
            for (const [alias, count] of beforeCounts) {
              if ((afterCounts.get(alias) ?? 0) < count) return rejectShortcode();
            }
            for (const [at, alias] of after) {
              const oldAt = at + alias.length <= edit.from ? at :
                at >= edit.from + edit.insert.length ? at - shift : -1;
              if (prior.get(oldAt) !== alias) return rejectShortcode();
            }
          }
          const local = scan(replacement);
          const section = tr.doc.child(before.index(0));
          if (local?.length === 2 && section.childCount === 2 &&
              local.every((entry, index) => entry.token.type === 'paragraph' &&
                block(entry.token)?.eq(section.child(index)))) {
            const delta = replacement.length - raw.length, first = owner.first;
            const records = base.records.slice();
            records.splice(first, 1, ...recordIndex(local).map(entry => ({
              ...entry, from: record.from + entry.from, to: record.from + entry.to,
            })));
            for (let i = first + 2; i < records.length; i++) {
              records[i] = { ...records[i], from: records[i].from + delta, to: records[i].to + delta };
            }
            const owners = base.owners.map(entry => entry && entry.first > first ?
              { ...entry, from: entry.from + delta, to: entry.to + delta, first: entry.first + 1 } : entry);
            owners[before.index(0)] = { ...owner, to: owner.to + delta, count: 2 };
            const splice = minimalSplice(record.from, raw, replacement);
            const candidate = base.source.slice(0, splice.from) + splice.insert + base.source.slice(splice.to);
            const result = admit({ source: candidate, records, owners, validation: 'local' },
              splice, base.state.apply(tr), undefined, undefined, base);
            if (result.status === 'changed') {
              const right = splitPoint(current, after);
              if (right) {
                const receipt = Object.freeze({ source: current.source });
                splitReceipts.set(receipt, { left, right, inverse: { from: splice.from, to: splice.from + splice.insert.length,
                  insert: base.source.slice(splice.from, splice.to) } });
                return { ...result, splitReceipt: receipt };
              }
            }
            return result;
          }
        }
      }
      const result = this.submit(tr);
      if (result.status !== 'changed' || !left || !after?.parent.content.size || after.parentOffset ||
          before.depth !== after.depth || before.index(0) !== after.index(0)) return result;
      const right = splitPoint(current, after);
      if (!right) return result;
      const depth = left.item == null ? 1 : 2;
      const oldParent = before.node(depth), newParent = after.node(depth);
      const index = before.index(depth);
      if (left.item != null && (left.from !== right.from || before.index(1) !== after.index(1)) ||
          newParent.type !== oldParent.type || newParent.childCount !== oldParent.childCount + 1 ||
          after.index(depth) !== index + 1) return result;
      const preceding = newParent.child(index);
      const first = left.item == null ? preceding : preceding.firstChild;
      if (first.type !== nodes.paragraph || first.content.size !== left.offset ||
          !first.content.append(after.parent.content).eq(before.parent.content)) return result;
      for (let i = 0; i < oldParent.childCount; i++) {
        if (i !== index && !oldParent.child(i).eq(newParent.child(i + Number(i > index)))) return result;
      }

      // Only a pure split can be reversed byte-for-byte, including ordered
      // continuation markers and the original spelling of mixed line endings.
      const { from, to, insert } = result.splice;
      const receipt = Object.freeze({ source: current.source });
      splitReceipts.set(receipt, { left, right, inverse: { from, to: from + insert.length,
        insert: base.source.slice(from, to) } });
      return { ...result, splitReceipt: receipt };
    },
    joinSplit(receipt) {
      const split = splitReceipts.get(receipt);
      if (!split || receipt.source !== current.source) return null;
      const point = splitPoint(current, current.state.selection.$cursor);
      if (point?.offset !== 0 || point.from !== split.right.from || point.item !== split.right.item) return null;
      const base = current;
      const { left, inverse } = split;
      const { from, to, insert } = inverse;
      const candidate = base.source.slice(0, from) + insert + base.source.slice(to);
      const update = open(candidate, opaqueRanges);
      let position;
      update.state.doc.forEach((section, offset, i) => {
        if (update.owners[i]?.from !== left.from) return;
        position = offset + 2;
        if (left.item != null) {
          position += 2;
          for (let j = 0; j < left.item; j++) position += section.firstChild.child(j).nodeSize;
        }
      });
      if (position == null) return reject('This split can no longer be joined safely. Use Advanced.');
      const caret = TextSelection.create(update.state.doc, position + left.offset);
      const state = EditorState.create({ doc: update.state.doc, selection: caret });
      const result = admit({ ...update, validation: 'whole' }, inverse, state, undefined, undefined, base);
      return { ...result, caret: { from: left.from, item: left.item, anchor: left.offset, head: left.offset, reveal: true } };
    },
    submitRange(anchor, head, command, keepsSpecialBlocks, listType) {
      const { doc } = current.state;
      const a = doc.resolve(anchor), b = doc.resolve(head);
      if (!a.parent.isTextblock || !b.parent.isTextblock) return reject('Select writable text.', 'selection');
      let first = Math.min(a.index(0), b.index(0)), last = Math.max(a.index(0), b.index(0));
      if (listType && first === last && a.depth === 4 && b.depth === 4 && a.before(2) === b.before(2) &&
          a.node(2).type !== listType) {
        // Reopening assigns each Markdown block its own section. Own the
        // adjacent compatible runs before allowing the command to merge them.
        const from = anchor <= head ? a : b, to = anchor <= head ? b : a;
        const itemCount = a.node(2).childCount;
        if (to.index(2) === itemCount - 1 && (from.index(2) === to.index(2) || to.parentOffset) &&
            a.index(1) === a.node(1).childCount - 1 && current.owners[last + 1] &&
            doc.child(last + 1).firstChild.type === listType) last++;
        if (!from.index(2) && (from.index(2) === to.index(2) || from.parentOffset < from.parent.content.size ||
            !from.parent.content.size) && !a.index(1) && current.owners[first - 1] &&
            doc.child(first - 1).lastChild.type === listType) first--;
      }
      if (first === last) {
        this.submit(current.state.tr.setSelection(TextSelection.create(doc, anchor, head)));
        let result;
        command(current.state, tr => { result = this.submit(tr, false, keepsSpecialBlocks); });
        return result ?? { status: 'unchanged' };
      }
      const blocks = [], children = [], owners = [];
      let merged;
      for (let i = first; i <= last; i++) {
        const owner = current.owners[i];
        if (!owner) return reject('Use Advanced to edit across protected Markdown.', 'proseProtected');
        merged = merged ? { ...merged, to: owner.to, count: merged.count + owner.count } : owner;
        doc.child(i).forEach(block => blocks.push(block));
      }
      doc.forEach((node, _, i) => {
        if (i > first && i <= last) return;
        const id = children.length;
        children.push(i === first ? nodes.section.create({ id }, blocks) :
          current.owners[i] && node.attrs.id !== id ? nodes.section.create({ id }, node.content) : node);
        if (i === first || current.owners[i]) owners[id] = i === first ? merged : current.owners[i];
      });
      const combined = nodes.doc.create(null, children);
      const map = point => point.pos - 2 * (point.index(0) - first);
      const selection = TextSelection.create(combined, map(a), map(b));
      const state = EditorState.create({ doc: combined, selection });
      let result;
      command(state, tr => { result = submitEdit({ ...current, owners, state }, tr, keepsSpecialBlocks); });
      return result ?? { status: 'unchanged' };
    },
    history(direction) {
      const [past, future] = direction === 'undo' ? [undo, redo] : [redo, undo];
      if (!past.length) return false;
      future.push(current);
      current = past.pop();
      return true;
    },
  };
}
