import { Lexer } from 'marked';

const newline = /\r\n?|\n/g;
const fence = /^(`{3,}|~{3,})[ \t]*mermaid[ \t]*(\r\n|\r|\n)([\s\S]*?)(\r\n|\r|\n)(\1[ \t]*)$/i;

export function mermaidTarget(source, range) {
  if (range.kind !== 'Mermaid') return null;
  const raw = source.slice(range.from, range.to);
  const match = fence.exec(raw);
  if (!match || new Set(match[3].match(newline)).size > 1) return null;
  const [whole, marker, openingEol, body, closingEol, close] = match;
  const to = range.from + whole.length - closingEol.length - close.length;
  return { body, from: to - body.length, to, marker, ending: body.match(newline)?.[0] ?? openingEol };
}

function tokenRecords(source) {
  return Lexer.lex(source.replace(/^\uFEFF/, '').replace(newline, '\n'), { gfm: true })
    .filter(token => token.type !== 'space');
}

export function applyMermaid(source, range, code) {
  const target = mermaidTarget(source, range);
  const body = code.replace(newline, '\n');
  if (!body || (range.kind === 'Mermaid' && !target)) return null;
  const ending = target?.ending ?? source.match(newline)?.[0] ?? '\n';
  const encoded = body.replace(/\n/g, ending);
  const insert = !target;
  if (insert && range.kind !== 'writable' && range.kind !== 'gap') return null;
  if (!insert && body === target.body.replace(newline, '\n')) return source;
  const marker = target?.marker ?? '```';
  const spliceAt = range.kind === 'gap' ? range.at : target?.from ?? range.to;
  const block = insert ? `${ending}${ending}${marker}mermaid${ending}${encoded}${ending}${marker}${ending}${ending}`
    : encoded;
  const result = source.slice(0, spliceAt) + block + source.slice(target?.to ?? spliceAt);

  // Compare the entire normalized block stream, including references. A fence
  // that closes early must not turn its tail into Markdown or absorb neighbors.
  const before = tokenRecords(source), after = tokenRecords(result);
  const start = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  const beforeBoundary = tokenRecords(source.slice(start, insert ? spliceAt : range.from)).length;
  const changed = after[beforeBoundary];
  if (after.length !== before.length + Number(insert) ||
      changed?.type !== 'code' || !/^mermaid$/i.test(changed.lang) || changed.text !== body) return null;
  const remainder = after.filter((_, i) => i !== beforeBoundary);
  const untouched = insert ? before : before.filter((_, i) => i !== beforeBoundary);
  // Marked assigns trailing blank lines to some tokens; those are not content.
  return untouched.every((token, i) => token.type === remainder[i]?.type &&
    token.raw.replace(/\n+$/, '') === remainder[i].raw.replace(/\n+$/, '') &&
    JSON.stringify(token) === JSON.stringify({ ...remainder[i], raw: token.raw })) ? result : null;
}
