// Construct the bytes independently of the checkout's line-ending policy.
export const neighbors = [
  '| Name | Values |', '| :--- | ---: |', '| One | 1 |', '',
  '```mermaid', 'graph LR', '  A --> B', '```', '',
  '<style>.example{color:red}</style>', '',
  '<div style="letter-spacing:2px"><u>raw</u></div>', '',
  '```js', 'const x = `<u>`;', '```', '',
  '![alt](img.png "title") and [link][r].', '', '[r]: https://example.invalid/path', '',
  '> quoted **text**', '', '+ [x] task', '',
  'Setext heading', '==============', '',
  'Inline <u>underline</u> &copy; and `code`.',
].join('\r\n');

export const fidelity = `\ufeffAlpha beta 😀\r\n\r\n${neighbors}\n\nAlpha beta 😀\n\n# Omega`;
