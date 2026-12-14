import { newlineInCode, setBlockType, splitBlock, toggleMark } from 'prosemirror-commands';
import { liftListItem, splitListItem, wrapInList } from 'prosemirror-schema-list';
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
    if ($from.depth >= 3) {
      const depth = $from.depth - 2;
      const list = $from.node(depth);
      if (list.type === type) return liftListItem(nodes.list_item)(state, dispatch);
      if (list.type === nodes.bullet_list || list.type === nodes.ordered_list) {
        if (state.selection.to >= $from.after(depth)) return false;
        if (dispatch) dispatch(state.tr.setNodeMarkup($from.before(depth), type));
        return true;
      }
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
