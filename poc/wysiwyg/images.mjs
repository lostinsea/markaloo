import { Lexer } from 'marked';

const syntax = /^!\[(?<alt>(?:\\[\\[\]]|[^[\]\\\r\n])*)\]\((?<path><[^<>\r\n]+>|(?:\\[()]|[^<>\s\\])+?)(?<title>[ \t]+(?:"(?:\\["\\]|[^"\\\r\n])*"|'(?:\\['\\]|[^'\\\r\n])*'|\((?:\\[()\\]|[^()\\\r\n])*\)))?\)$/;
const entity = /&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i;
const invalid = /[\u0000-\u001f\u007f<>]/;

function safeText(value) {
  return typeof value === 'string' && value.isWellFormed() && !invalid.test(value) && !entity.test(value);
}

function imagePath(value) {
  if (!safeText(value) || !value || value.trim() !== value) return null;
  const path = value.replace(/\\/g, '/');
  if (/^https:\/\//i.test(path)) {
    if (path !== value || /\s/.test(path)) return null;
    try {
      const url = new URL(path);
      return url.hostname && !url.username && !url.password ? path : null;
    } catch (error) {
      if (error instanceof TypeError) return null;
      throw error;
    }
  }
  // Match the viewer's local-file policy. Never author a UNC path, a file
  // URL with a host, or a destination that can decode to a share separator.
  const local = path.replace(/^file:\/\/\/(?=[a-z]:\/)/i, '').replace(/^\/?[a-z]:(?=\/)/i, '');
  if (!local || local === '/' || /\/\//.test(local) || /[:?#]|%(?:2f|5c|25)/i.test(local)) return null;
  return path;
}

export function standaloneImage(record) {
  const raw = record?.raw;
  if (!raw || record.token.type !== 'paragraph' || record.token.tokens?.length !== 1) return null;
  const [image] = record.token.tokens;
  const parts = syntax.exec(raw)?.groups;
  if (!parts || image.type !== 'image' || image.raw !== raw ||
      image.tokens?.some(token => token.type !== 'text' && token.type !== 'escape') ||
      !safeText(image.text) || !safeText(image.title ?? '') || !imagePath(image.href)) return null;
  return { path: image.href, alt: image.text, title: image.title ?? '', parts, raw };
}

export function imageMarkdown(values, previous = null) {
  const path = imagePath(values.path);
  const { alt, title } = values;
  if (!path || !safeText(alt) || !safeText(title)) return null;
  const escape = (text, chars) => text.replace(chars, '\\$&');
  const raw = `![${previous?.alt === alt ? previous.parts.alt : escape(alt, /[\\[\]]/g)}]` +
    `(${previous?.path === values.path ? previous.parts.path : `<${path}>`}` +
    `${previous?.title === title ? previous.parts.title ?? '' : title ? ` "${escape(title, /["\\]/g)}"` : ''})`;
  const [token, ...extra] = Lexer.lex(raw, { gfm: true });
  const parsed = !extra.length && standaloneImage({ raw, token });
  return parsed && parsed.path === (previous?.path === values.path ? values.path : path) &&
    parsed.alt === alt && parsed.title === title ? raw : null;
}
