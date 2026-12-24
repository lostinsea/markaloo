import { newlineInCode, setBlockType, splitBlock, toggleMark } from 'prosemirror-commands';
import { splitListItem, wrapInList } from 'prosemirror-schema-list';
import { TextSelection } from 'prosemirror-state';
import { partialListRange, schema } from './source.mjs';

const { nodes, marks } = schema;
const proseCommands = new Map([
  ['paragraph', setBlockType(nodes.paragraph)],
  ...Array.from({ length: 6 }, (_, index) => {
    const level = index + 1;
    return [`h${level}`, setBlockType(nodes.heading, { level })];
  }),
]);

export function multilineConversionRefused(name, state) {
  if (!proseCommands.has(name)) return false;
  return state.selection.ranges.some(({ $from, $to }) => {
    let multiline = false;
    state.doc.nodesBetween($from.pos, $to.pos, node => {
      if (node.type === nodes.code_block && node.textContent.includes('\n')) multiline = true;
      return !multiline;
    });
    return multiline;
  });
}

function changeListItems(state, dispatch, type) {
  const { $from, $to, $anchor, $head } = state.selection;
  if ($from.depth !== 4 || $to.depth !== 4 || $from.before(2) !== $to.before(2)) return false;
  const list = $from.node(2);
  if (list.type !== nodes.bullet_list && list.type !== nodes.ordered_list) return false;
  let first = $from.index(2), last = $to.index(2);
  if (first < last) {
    if ($from.parent.content.size && $from.parentOffset === $from.parent.content.size) first++;
    if (!$to.parentOffset) last--;
  }
  if (first > last) return false;
  const items = [];
  list.forEach(item => items.push(item));
  const selected = items.slice(first, last + 1);
  const unwrap = list.type === type;
  if (unwrap && selected.some(item => !item.firstChild.content.size) && (selected.length !== 1 || !state.selection.empty)) return false;
  const left = first ? list.type.create(list.attrs, items.slice(0, first)) : null;
  const right = last + 1 < items.length ? list.type.create(list.type === nodes.ordered_list ?
    { order: list.attrs.order + last + 1 } : list.attrs, items.slice(last + 1)) : null;
  let begin = $from.before(2), end = $from.after(2), prefixSize = 0;
  const index = $from.index(1);
  let order = null;
  let middle = selected.map(item => item.firstChild);
  if (!unwrap) {
    const section = $from.node(1);
    const previous = !left && index > 0 && section.child(index - 1);
    const following = !right && section.maybeChild(index + 1);
    const before = previous?.type === type ? previous : null;
    const after = following?.type === type ? following : null;
    let attrs = null;
    if (type === nodes.ordered_list) {
      const leftOrder = before && before.attrs.order + before.childCount;
      const rightOrder = after && after.attrs.order - selected.length;
      if ((before && after && leftOrder !== rightOrder) || (after && rightOrder < 0)) return false;
      order = leftOrder ?? rightOrder ?? 1;
      if (order + selected.length - 1 > 999999999) return false;
      attrs = { order: before?.attrs.order ?? order };
    }
    // Markdown merges adjacent same-marker runs. Keep their bodies and use
    // their existing number sequence when a conversion joins them again.
    const joined = [];
    if (before) {
      before.forEach(item => joined.push(item));
      begin -= before.nodeSize;
      prefixSize = before.content.size;
    }
    joined.push(...selected);
    if (after) {
      after.forEach(item => joined.push(item));
      end += after.nodeSize;
    }
    middle = [type.create(attrs, joined)];
  }
  if (!dispatch) return true;
  const positions = [];
  let position = begin + (left?.nodeSize ?? 0) + prefixSize + (unwrap ? 1 : 3);
  for (const item of selected) {
    positions.push(position);
    position += unwrap ? item.firstChild.nodeSize : item.nodeSize;
  }
  const rebase = point => {
    const index = point.index(2);
    if (index < first) return positions[0];
    if (index > last) return positions.at(-1) + selected.at(-1).firstChild.content.size;
    return positions[index - first] + point.parentOffset;
  };
  const tr = state.tr.replaceWith(begin, end, [left, ...middle, right].filter(Boolean))
    .setMeta('listConversion', { index, first, last, order, unwrap,
      joinLeft: begin < $from.before(2), joinRight: end > $from.after(2) });
  dispatch(tr.setSelection(TextSelection.create(tr.doc, rebase($anchor), rebase($head))));
  return true;
}

function list(type) {
  return (state, dispatch) => {
    const { $from, $to, $anchor, $head } = state.selection;
    const partial = partialListRange(state.selection, type);
    if (partial !== undefined) {
      if (!partial) return false;
      if (dispatch) {
        const { first, last, prefix, list, blocks } = partial;
        const section = $from.node(1);
        const begin = $from.start(1) + section.content.cutByIndex(0, first).size;
        const end = $from.start(1) + section.content.cutByIndex(0, last + 1).size;
        const listStart = begin + (prefix?.nodeSize ?? 0);
        const startText = listStart + 3;
        const endText = listStart + list.nodeSize - 3;
        const backward = $anchor.pos > $head.pos;
        const tr = state.tr.replaceWith(begin, end, blocks).setMeta('partialList', type);
        dispatch(tr.setSelection(TextSelection.create(tr.doc, backward ? endText : startText,
          backward ? startText : endText)));
      }
      return true;
    }
    if ($from.depth === 4 || $to.depth === 4) {
      return changeListItems(state, dispatch, type);
    }
    const range = $from.blockRange($to);
    if (range?.parent.type === nodes.section && range.endIndex - range.startIndex > 1) {
      // wrapInList first fits all selected blocks into one item; Markaloo's
      // flat list item schema deliberately accepts exactly one paragraph.
      const items = [];
      for (let i = range.startIndex; i < range.endIndex; i++) {
        const paragraph = range.parent.child(i);
        if (paragraph.type !== nodes.paragraph) return false;
        items.push(nodes.list_item.create(null, paragraph));
      }
      if (dispatch) {
        const tr = state.tr.replaceWith(range.start, range.end, type.create(null, items));
        const map = point => point.pos + 2 * (point.index(range.depth) - range.startIndex + 1);
        dispatch(tr.setSelection(TextSelection.create(tr.doc, map($anchor), map($head))));
      }
      return true;
    }
    return wrapInList(type)(state, dispatch);
  };
}

export function removeEmptyListTail(state, dispatch) {
  const { selection } = state;
  const cursor = selection instanceof TextSelection && selection.$cursor;
  if (!cursor || cursor.depth !== 4 || cursor.parent.type !== nodes.paragraph ||
      cursor.parent.content.size || cursor.node(1).type !== nodes.section) return false;
  const list = cursor.node(2);
  const index = cursor.index(2);
  if ((list.type !== nodes.bullet_list && list.type !== nodes.ordered_list) ||
      index === 0 || index !== list.childCount - 1) return false;
  if (dispatch) {
    const from = cursor.before(3);
    const tr = state.tr.delete(from, cursor.after(3));
    tr.setSelection(TextSelection.near(tr.doc.resolve(from), -1));
    dispatch(tr);
  }
  return true;
}

export function codeLanguageCommand(language) {
  if (typeof language !== 'string' || !/^[\w+-]*$/.test(language) || /^mermaid$/i.test(language)) return null;
  return setBlockType(nodes.code_block, { lang: language });
}

export function insertVisualText(tr, text) {
  const { empty, $from, $to } = tr.selection;
  if (!empty && text) {
    const { node, offset } = $from.parent.childAfter($from.parentOffset);
    // A replacement wholly inside one code run inherits it, even at its
    // non-inclusive right edge. A collapsed caret still uses the normal marks.
    if ($from.sameParent($to) && node?.isText && marks.code.isInSet(node.marks) &&
        $to.parentOffset <= offset + node.nodeSize) {
      return tr.replaceSelectionWith(schema.text(text, node.marks), false);
    }
    const inherited = tr.storedMarks ?? $from.marksAcross($to) ?? [];
    if (marks.code.isInSet(inherited)) {
      return tr.replaceSelectionWith(schema.text(text, marks.code.removeFromSet(inherited)), false);
    }
  }
  return tr.insertText(text);
}

export const commands = new Map([
  ['strong', toggleMark(marks.strong)],
  ['em', toggleMark(marks.em)],
  ...Array.from(proseCommands, ([name, command]) => [name, (state, dispatch) =>
    !multilineConversionRefused(name, state) && command(state, dispatch)]),
  ['bullet', list(nodes.bullet_list)],
  ['ordered', list(nodes.ordered_list)],
  ['code', codeLanguageCommand('')],
  ['enter', (state, dispatch) => newlineInCode(state, dispatch) ||
    splitListItem(nodes.list_item)(state, dispatch) || splitBlock(state, dispatch)],
]);
