import { TextSelection } from 'prosemirror-state';
import { arrowRow, sameArrowRow, wrapGlyphEdge } from './arrow-geometry.mjs';
import { codeLanguageCommand, commands, insertVisualText, multilineConversionRefused, removeEmptyListTail } from './commands.mjs';
import { exactOffset, literalTextSpan, normalizedOffset, visibleListRowOffset } from './presentation-position.mjs';
import { createSession, listTextLocation, schema } from './source.mjs';
export { applyMermaid, mermaidTarget } from './contextual.mjs';
export { createOpaqueGuard } from './opaque-guard.mjs';
export { plainProse } from './source.mjs';
export * as presentationPosition from './presentation-position.mjs';

const controlGroups = [
  [['strong', 'Bold', 'B'], ['em', 'Italic', 'I']],
  [['style', 'Paragraph style'], ['bullet', 'Bulleted list'], ['ordered', 'Numbered list']],
  [['Table', 'Table'], ['code', 'Code: inline for partial text; fenced block for a caret or full block'],
    ['Mermaid', 'Mermaid'], ['Image', 'Image']],
  [['advanced', 'Advanced: Edit raw Markdown']],
  [['undo', 'Undo (Ctrl+Z)'], ['redo', 'Redo (Ctrl+Y)']],
  [['save', 'Save (Ctrl+S)'], ['done', 'Exit Edit']],
];
const editorIcons = new Map([
  ['undo', 'undoButton'], ['redo', 'redoButton'], ['save', 'saveButton'], ['done', 'exitEditBtn'],
]);
const cellCommands = new Map([
  ['strong', 'bold'], ['em', 'italic'], ['code', 'code'], ['bullet', 'bullet'], ['ordered', 'number'],
]);
const cellInsertions = new Set(['Image', 'Mermaid', 'Table', 'style']);
const iconPaths = new Map([
  ['bullet', 'M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01'],
  ['ordered', 'M11 6h10M11 12h10M11 18h10M3 4l2-1v6M3 9h4M3 14c0-2 4-2 4 0 0 2-4 3-4 5h4'],
  ['code', 'm8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18'],
  ['Table', 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14m6-14v14'],
  ['Mermaid', 'M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v4m-6 4v-4h12v4'],
  ['Image', 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01'],
  ['advanced', 'M3 4h18v16H3zM12 4v16m-5-11-2 3 2 3m10-6 2 3-2 3'],
  ['error', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18m0 5v5m0 3h.01'],
]);

function toolbarIcon(action) {
  const existing = document.getElementById(editorIcons.get(action))?.querySelector('svg');
  if (existing) return existing.cloneNode(true);
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round',
    'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
    svg.setAttribute(name, value);
  }

  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', iconPaths.get(action));
  svg.append(path);
  return svg;
}
const interactive = 'a, area, button, input, select, textarea, iframe, svg';
const headings = 'h1,h2,h3,h4,h5,h6';
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
function createFieldDialog(editingStatusChanged) {
  const dialog = document.createElement('dialog');
  dialog.className = 'note-dialog wysiwyg-fields';
  const form = document.createElement('form');
  const title = document.createElement('h2');
  title.id = 'wysiwyg-field-title';
  title.className = 'note-dialog-header';
  dialog.setAttribute('aria-labelledby', title.id);
  const body = document.createElement('div');
  body.className = 'note-dialog-body';
  const fields = document.createElement('div');
  fields.className = 'wysiwyg-field-rows';
  const error = document.createElement('div');
  error.setAttribute('role', 'alert');
  body.append(fields, error);
  const buttons = document.createElement('div');
  buttons.className = 'note-dialog-footer wysiwyg-field-buttons';
  const button = (text, style, type = 'button') => {
    const element = document.createElement('button');
    element.type = type;
    element.className = `note-dialog-btn ${style}`;
    element.textContent = text;
    return element;
  };
  const apply = button('Apply', 'primary', 'submit'), cancel = button('Cancel', 'secondary');
  const remove = button('Remove', 'danger');
  buttons.append(remove, cancel, apply);
  form.append(title, body, buttons);
  dialog.append(form);
  let active, latest, closing, applying;
  let opening = 0;
  const isOpen = entry => !!entry && active === entry && closing !== entry && dialog.open;
  const owns = entry => isOpen(entry) && entry.isCurrent?.();
  const changed = entry => entry.initial.some(([input, value]) => input.value !== value);
  function publishChange(entry) {
    if (!owns(entry)) return;
    const pending = changed(entry);
    if (pending === entry.pending) return;
    entry.pending = pending;
    editingStatusChanged?.(!pending);
  }
  function close(entry) {
    if (!entry || active !== entry || closing === entry) return false;
    if (dialog.open) {
      closing = entry;
      try {
        dialog.close();
      } finally {
        closing = null;
      }
      if (active !== entry || dialog.open) return false;
    }
    active = null;
    return latest === entry;
  }
  function release(entry) {
    entry.action = entry.restore = entry.isCurrent = null;
    latest = null;
  }
  // An admitted Cancel repaint may retire the form before using its gap handoff.
  const openingIsCurrent = revision => () => opening === revision;
  function dismiss() {
    const entry = active;
    const current = owns(entry);
    const wake = current && changed(entry);
    if (!close(entry)) return;
    const sameOpening = openingIsCurrent(entry.opening);
    let restoreGap, restore;
    try {
      if (current) restore = entry.restore?.(() => latest === entry && entry.isCurrent?.(), sameOpening);
      if (restore) restoreGap = generation => {
        const recover = restore;
        restore = null;
        try {
          return recover?.(generation) ?? false;
        } finally {
          if (latest === entry) release(entry);
        }
      };
    } finally {
      if (wake && sameOpening() && editingStatusChanged) editingStatusChanged(true, restoreGap);
      else restoreGap?.();
      if (!restoreGap && latest === entry) release(entry);
    }
  }
  function submit(removing) {
    const entry = active;
    if (!isOpen(entry) || !entry.action) return;
    if (!owns(entry)) {
      error.textContent = 'This edit no longer matches the document. Cancel and reopen it.';
      return;
    }
    const wake = changed(entry);
    let resolved = false, submitting = true;
    function resolve(adopt) {
      if (!submitting || resolved || applying || !owns(entry)) return false;
      const focused = document.activeElement;
      if (!close(entry) || !entry.isCurrent?.()) return false;
      if (!adopt) return resolved = true;
      applying = entry;
      let result;
      try {
        result = adopt();
        resolved = result.status !== 'rejected';
        return result;
      } finally {
        applying = null;
        // A validation refusal is not an edit or a settlement. Keep the same
        // draft available for correction, unless ownership changed during Apply.
        if (!resolved && latest === entry && !dialog.open && entry.isCurrent?.()) {
          active = entry;
          dialog.showModal();
          if (dialog.contains(focused)) focused.focus({ preventScroll: true });
        }
      }
    }
    try {
      const problem = entry.action(Object.fromEntries(new FormData(form)), removing, resolve);
      if (isOpen(entry) && problem) error.textContent = problem;
    } finally {
      submitting = false;
      if (wake && resolved && opening === entry.opening) editingStatusChanged?.(true);
    }
  }
  // Long-lived listeners must not close over open()'s original projection callbacks.
  function watchInput(input, entry) {
    const publish = () => publishChange(entry);
    input.addEventListener('input', publish);
    input.addEventListener('change', publish);
  }
  function watchBrowse(picker, input, entry, browse) {
    picker.addEventListener('click', async () => {
      const current = () => owns(entry);
      if (picker.disabled || !current()) return;
      const previous = input.value;
      picker.disabled = true;
      try {
        const selected = await browse.pick();
        if (current() && selected !== null && input.value === previous) {
          input.value = selected;
          error.textContent = '';
          publishChange(entry);
        }
      } catch {
        if (current()) error.textContent = 'Could not open a local image file.';
      } finally {
        picker.disabled = false;
        if (current() && document.hasFocus() &&
            [document.body, dialog, picker].includes(document.activeElement)) input.focus({ preventScroll: true });
      }
    });
  }
  form.addEventListener('submit', event => { event.preventDefault(); submit(false); });
  form.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && /^[syz]$/i.test(event.key)) event.stopPropagation();
  });
  remove.addEventListener('click', () => submit(true));
  cancel.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  return {
    dialog,
    hasChangedDraft: () => !!((dialog.open && active && changed(active) && active.isCurrent?.()) ||
      (closing && changed(closing) && closing.isCurrent?.()) ||
      (applying && changed(applying) && applying.isCurrent?.())),
    get applying() { return !!applying; },
    mayAdopt: () => !applying || (latest === applying && !dialog.open && !!applying.isCurrent?.()),
    retire(failed = false, requireResolution = false) {
      if (applying) return requireResolution ? null : false;
      const entry = latest;
      const lost = isOpen(entry) && changed(entry);
      // Losing the projection is not a decision to apply or cancel.
      close(entry);
      if (entry && active === entry && (dialog.open || closing === entry)) return requireResolution ? null : false;
      if (latest !== entry) return requireResolution ? null : lost;
      if (failed && latest) {
        release(latest);
      } else if (!failed && entry) {
        release(entry);
      }
      if (failed) opening++;
      return lost;
    },
    open(heading, settings, applyAction = null, canRemove = false, onCancel = null, isCurrent = null) {
      if (dialog.open) return;
      const entry = { action: applyAction, restore: onCancel, isCurrent, initial: [], pending: false };
      title.textContent = heading;
      error.textContent = '';
      remove.hidden = !canRemove;
      apply.hidden = !applyAction;
      cancel.textContent = applyAction ? 'Cancel' : 'Close';
      const inputs = [];
      fields.replaceChildren(...settings.flatMap(({ name, label, value, options, readOnly, browse, description }) => {
        const row = document.createElement('label');
        row.textContent = label;
        const input = document.createElement(options ? 'select' : 'input');
        input.className = 'note-dialog-input';
        input.name = name;
        if (options) input.append(...options.map(([id, name]) => new Option(name, id)));
        else input.readOnly = !!readOnly;
        input.value = value;
        if (applyAction && !readOnly) {
          entry.initial.push([input, input.value]);
          watchInput(input, entry);
        }
        row.append(input);
        inputs.push(input);
        if (!browse) return row;
        const group = document.createElement('div');
        group.className = 'wysiwyg-browse-field';
        const picker = button('Open...', 'secondary');
        picker.setAttribute('aria-label', 'Open image file');
        group.append(row, picker);
        watchBrowse(picker, input, entry, browse);
        if (!description) return group;
        const helper = document.createElement('p');
        helper.id = `wysiwyg-field-${name}-description`;
        helper.className = 'wysiwyg-field-description';
        helper.textContent = description;
        input.setAttribute('aria-describedby', helper.id);
        return [group, helper];
      }));
      if (latest) release(latest);
      entry.opening = ++opening;
      active = latest = entry;
      dialog.showModal();
      const focused = applyAction ? inputs[0] : cancel;
      focused.focus({ preventScroll: true });
      focused.select?.();
    },
  };
}

function domTextOffset(element, node, offset, countBreaks = false) {
  if (!node || !element.contains(node)) return null;
  const range = document.createRange();
  range.setStart(element, 0);
  range.setEnd(node, offset);
  return range.toString().length + (countBreaks ? range.cloneContents().querySelectorAll('br').length : 0);
}

function pointAt(element, offset, preferNext = false, countBreaks = false) {
  const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT | (countBreaks ? NodeFilter.SHOW_ELEMENT : 0));
  let boundary;
  for (let node; (node = walk.nextNode());) {
    if (countBreaks && node.nodeName === 'BR') {
      const index = [...node.parentNode.childNodes].indexOf(node);
      if (offset === 0) return [node.parentNode, index];
      offset--;
      boundary = [node.parentNode, index + 1];
      continue;
    }
    if (node.nodeType !== Node.TEXT_NODE) continue;
    if (offset < node.length || offset === node.length && !preferNext) return [node, offset];
    if (offset === node.length) boundary = [node, offset];
    offset -= node.length;
  }
  return offset ? null : boundary ?? [element, 0];
}

function tableWordDoubleClick(event, cell, selection) {
  if (event.detail !== 2 || !cell || selection.rangeCount !== 1) return false;
  const range = selection.getRangeAt(0);
  if (range.collapsed || !cell.contains(range.startContainer) || !cell.contains(range.endContainer) ||
      !range.toString().trim()) return false;
  if (range.startContainer === range.endContainer && range.endContainer.nodeType === Node.TEXT_NODE) {
    const trailing = range.toString().match(/\s+$/)?.[0];
    if (trailing) {
      const end = Math.max(range.startOffset, range.endOffset - trailing.length);
      range.setEnd(range.endContainer, end);
      selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, end);
    }
  }
  const hit = (rect, tolerance) => rect.width > 0 && rect.height > 0 &&
    event.clientX >= rect.left - tolerance && event.clientX <= rect.right + tolerance &&
    event.clientY >= rect.top - tolerance && event.clientY <= rect.bottom + tolerance;
  // Blink already selected the word before click(detail=2). A range may span
  // several runs at zoom; test its painted glyphs, not the cell's padding.
  if ([...range.getClientRects()].some(rect => hit(rect, 2))) return true;
  const position = document.caretPositionFromPoint?.(event.clientX, event.clientY);
  if (position?.offsetNode.nodeType !== Node.TEXT_NODE || !cell.contains(position.offsetNode)) return false;
  const node = position.offsetNode, offset = position.offset;
  const glyph = document.createRange();
  glyph.setStart(node, Math.max(0, offset - 1));
  glyph.setEnd(node, Math.min(node.length, offset + 1));
  return [...glyph.getClientRects()].some(rect => hit(rect, 0)) && range.intersectsNode(node);
}

function matchesProse(element, node) {
  const runs = [];
  function read(parent, marks) {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (!child.data) continue;
        const last = runs.at(-1);
        if (last?.marks === marks) last.text += child.data;
        else runs.push({ text: child.data, marks });
      } else {
        const bit = child.tagName === 'STRONG' ? 1 : child.tagName === 'EM' ? 2 : child.tagName === 'CODE' ? 4 : 0;
        if (!bit || marks & bit || child.attributes.length || !read(child, marks | bit)) return false;
      }
    }
    return true;
  }

  return read(element, 0) && node.childCount === runs.length && runs.every(({ text, marks }, i) => {
    const part = node.child(i);
    return part.text === text && part.marks.reduce((bits, mark) =>
      bits | (mark.type.name === 'strong' ? 1 : mark.type.name === 'em' ? 2 : mark.type.name === 'code' ? 4 : 8),
    0) === marks;
  });
}

export function createSurface(viewer, callbacks) {
  const shell = document.createElement('section');
  shell.id = 'wysiwyg-surface';
  shell.hidden = true;
  const toolbar = document.createElement('div');
  toolbar.className = 'wysiwyg-toolbar';
  toolbar.role = 'group';
  toolbar.ariaLabel = 'Visual Markdown';
  const status = document.createElement('div');
  status.role = 'status';
  const notice = document.createElement('div');
  notice.className = 'wysiwyg-notice';
  const errorIcon = toolbarIcon('error');
  errorIcon.classList.add('wysiwyg-notice-icon');
  const dismissWarning = document.createElement('button');
  dismissWarning.type = 'button';
  dismissWarning.ariaLabel = dismissWarning.title = 'Dismiss Visual edit warning';
  dismissWarning.append(toolbarIcon('done'));
  dismissWarning.hidden = true;
  notice.append(errorIcon);
  notice.append(status, dismissWarning);
  const fieldDialog = createFieldDialog(callbacks.editingStatusChanged);
  shell.append(toolbar, notice, fieldDialog.dialog);
  viewer.before(shell);
  const scroller = shell.parentElement;
  const toolbarSize = new ResizeObserver(([entry]) => {
    scroller.style.setProperty('--wysiwyg-toolbar-height', `${entry.borderBoxSize[0].blockSize}px`);
    const groups = [...toolbar.children];
    const rows = groups.map(group => group.offsetTop);
    groups.forEach((group, i) => group.toggleAttribute('data-separated', i > 0 && rows[i] === rows[i - 1]));
  });
  toolbarSize.observe(shell, { box: 'border-box' });
  shell.addEventListener('keydown', event => {
    // The in-app picker bubbles its keys; the browser still owns select navigation.
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && event.target.closest('select')) event.stopPropagation();
  });

  let session, owner, mapping, hosts = new Map(), active, gap, pendingCaret, contextTarget;
  const listTextHosts = new Map();
  let verticalArrow;
  let historySession;
  let gapRevision = 0;
  document.addEventListener('focusin', () => {
    // The repaint may yield before rebinding; a newer focus action wins.
    if (pendingCaret?.repaintGeneration != null) pendingCaret.retired = true;
  }, true);
  const imageHosts = new Map();
  let activeImage, fieldHistoryCaret, blockedImage = false;
  let releaseCodeFocus;
  let composing = false, compositionFinish = null, compositionCaret = null, repairNeeded = false;
  let compositionErrorRevision = 0;
  let checkRecoveryFocus = false;
  let dragStart = null, suppressDragClick = false, heldCross = null;
  let tableDrag = null;
  const dragHighlight = 'markaloo-visual-drag';
  function cancelMouseDrag() {
    if (dragStart?.crossed) CSS.highlights.delete(dragHighlight);
    dragStart = null;
  }
  function clearHeldCross() {
    heldCross = null;
    CSS.highlights.delete(dragHighlight);
  }
  document.addEventListener('mousedown', event => {
    if (!viewer.contains(event.target)) clearHeldCross();
  }, true);
  document.addEventListener('focusin', event => {
    if (heldCross && !viewer.contains(event.target)) clearHeldCross();
  }, true);
  window.addEventListener('keydown', event => {
    if (event.isTrusted && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') clearHeldCross();
    if (!heldCross || heldCross.source !== session?.source || !current() || shell.hidden ||
        event.ctrlKey || event.altKey || event.metaKey) return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab', 'Escape'].includes(event.key)) {
      if (!event.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) clearHeldCross();
      return;
    }
    if (!viewer.contains(event.target) || !['Delete', 'Backspace'].includes(event.key) ||
        !deleteSelectedLists(true)) return;
    event.preventDefault();
    event.stopPropagation();
    deleteSelectedLists();
  }, true);
  function paintCross(start, end) {
    const a = pointAt(start.host.element, start.offset), b = pointAt(end.host.element, end.offset);
    if (!a || !b) return null;
    const range = document.createRange();
    range.setStart(...a);
    if (range.comparePoint(...b) < 0) { range.setStart(...b); range.setEnd(...a); }
    else range.setEnd(...b);
    CSS.highlights.set(dragHighlight, new Highlight(range));
    return range;
  }
  let warningFocus;
  const notify = message => {
    warningFocus = message && current() ? selectionPoints() : null;
    status.textContent = message;
    dismissWarning.hidden = !message;
  };
  const notifyAction = (action, reason) => notify(callbacks.actionMessage(action, reason));
  const formatResult = (result, action) => action && result.status === 'rejected' ?
    { ...result, reason: callbacks.actionMessage(action, result.reasonCode ?? 'projection') } : result;
  dismissWarning.addEventListener('focus', () => {
    if (current()) warningFocus = selectionPoints() || warningFocus;
  });
  dismissWarning.addEventListener('focusout', event => {
    if (gap && event.relatedTarget !== gap.element) clearGap();
  });
  dismissWarning.addEventListener('mousedown', event => event.preventDefault());
  dismissWarning.addEventListener('click', () => {
    if (document.activeElement === dismissWarning) {
      const { start, end, anchor, head } = warningFocus || {};
      if (current() && gap && viewer.contains(gap.element)) {
        gap.element.focus({ preventScroll: true });
        document.getSelection().collapse(gap.element, 0);
      } else if (!current() || !start || !end || hosts.get(start.element) !== start ||
          hosts.get(end.element) !== end || !place(start, anchor, head, end)) {
        viewer.focus({ preventScroll: true });
      }
    }
    notify('');
  });
  const current = () => !shell.hidden && session && mapping?.source === session.source &&
    callbacks.current(owner, session.source);
  const advanced = () => toolbar.querySelector('[data-action="advanced"]');
  const isContextualInsertion = action => action === 'Table' || action === 'Mermaid';

  function hasGapCaret(selection) {
    return selection.rangeCount === 1 && selection.isCollapsed && gap.element.contains(selection.focusNode);
  }

  function gapStop(selection) {
    if (!hasGapCaret(selection)) return null;
    const { element } = gap;
    const offset = selection.focusNode === element ? selection.focusOffset :
      [...element.childNodes].indexOf(selection.focusNode);
    return Math.max(0, Math.min(offset, element.childNodes.length - 1));
  }

  function placeGapCaret(stop) {
    gap.stop = stop;
    document.getSelection().collapse(gap.element, stop);
  }

  function contextualGap(action) {
    if (!gap || !viewer.contains(gap.element) || !gap.element.isContentEditable ||
        gap.element.textContent || !document.hasFocus()) return null;
    const selection = document.getSelection(), focus = document.activeElement;
    if (focus === gap.element ? !hasGapCaret(selection) :
        focus !== gap.toolbarButton || focus.dataset.action !== action ||
        (selection.rangeCount && !hasGapCaret(selection))) return null;
    const target = gap;
    const { at: boundary, interior, reuseGap, lines, history } = target;
    const stop = gapStop(selection) ?? gap.stop;
    const at = lines?.[stop] ?? boundary;
    const revision = gapRevision, projection = mapping;
    const isCurrent = () => current() && !composing && (!gap || gap === target) &&
      gapRevision === revision && mapping === projection &&
      (!interior || (hosts.get(interior.element) === interior && viewer.contains(interior.element)));
    const restoreGap = () => {
      if (!isCurrent() || gap) return false;
      openGap(boundary, interior, reuseGap, true, null, history ? { lines, stop } : null, target);
      return true;
    };
    if (!interior) return { kind: 'gap', at, restoreGap };
    const listGap = session.emptyListGap(boundary, interior.item);
    if (!listGap || !isCurrent()) return null;
    return { kind: 'gap', at: listGap.from, restoreGap, listGap: {
      isCurrent, plan: listGap.plan, caret: { gapAt: boundary, gapItem: interior.item, listGapHistory: true },
    } };
  }

  function clearGap() {
    const old = gap;
    gap = null;
    old?.element.remove();
    const item = old?.interior?.element;
    if (item) {
      item.classList.remove('wysiwyg-list-gap-item');
      if (!old.hadItemClass && !item.classList.length) item.removeAttribute('class');
    }
  }

  function retireBindings(failed = false, canRetire = null, keepListHosts = false) {
    const lostField = fieldDialog.retire(failed, true);
    if (lostField === null || (canRetire && !canRetire())) return false;
    verticalArrow = null;
    focusTableInput(null);
    for (const table of keyboardTables.keys()) retireKeyboardTable(table);
    for (const table of visualTables) unmarkVisualTable(table);
    if (failed) warningFocus = null;
    fieldHistoryCaret = null;
    releaseCodeFocus?.();
    clearGap();
    selectImage(null);
    for (const [image, { originalTabIndex }] of imageHosts) {
      if (originalTabIndex === null) image.removeAttribute('tabindex');
      else image.setAttribute('tabindex', originalTabIndex);
      callbacks.noteAttribute(image, 'tabindex');
    }
    imageHosts.clear();
    for (const element of hosts.keys()) {
      if (!keepListHosts) {
        element.removeAttribute('contenteditable');
        callbacks.noteAttribute(element, 'contenteditable');
      }
    }
    hosts.clear();
    for (const [element, { original, spacing }] of listTextHosts) {
      if (keepListHosts && !spacing) {
        continue;
      }
      if (original) element.replaceWith(original);
      else element.remove();
      spacing?.remove();
    }
    listTextHosts.clear();
    restoredListToggle = null;
    blockedImage = false;
    cancelMouseDrag();
    mapping = active = contextTarget = null;
    if (lostField) callbacks.fieldDraftRetired();
    return true;
  }

  function place(host, anchor = 0, head = anchor, endHost = host) {
    if (!host || !endHost || !viewer.contains(host.element) || !viewer.contains(endHost.element)) return false;
    const a = pointAt(host.element, anchor), b = pointAt(endHost.element, head);
    if (!a || !b) return false;
    verticalArrow = null;
    active = host.node ? host : null;
    selectImage(null);
    blockedImage = false;
    contextTarget = null;
    if (host.element !== endHost.element) viewer.focus({ preventScroll: true });
    else endHost.element.focus({ preventScroll: true });
    document.getSelection().setBaseAndExtent(...a, ...b);
    return true;
  }

  function revealCaret(element = active?.element, fallback = null, paintedRow = null) {
    const selection = document.getSelection();
    let caret = paintedRow;
    if (!caret && element?.contains(selection.focusNode)) {
      const range = document.createRange();
      range.setStart(selection.focusNode, selection.focusOffset);
      range.collapse(true);
      caret = range.getBoundingClientRect();
    }
    if (!caret?.height && fallback) caret = fallback.getBoundingClientRect();
    if (!caret?.height) return;
    const bounds = scroller.getBoundingClientRect();
    // Rects are in viewport pixels; the scrollports and offsets are in local CSS pixels.
    const scrollZoom = scroller.currentCSSZoom;
    const portTop = bounds.top + scroller.clientTop * scrollZoom;
    const top = Math.max(portTop, shell.getBoundingClientRect().bottom);
    const bottom = portTop + scroller.clientHeight * scrollZoom;
    if (bottom <= top) return;
    if (fallback && caret.height > bottom - top && caret.bottom > top && caret.top < bottom) return;
    // Reveal the chosen line, not the entire (potentially tall) code block.
    if (caret.bottom > bottom) scroller.scrollTop += (caret.bottom - bottom + 2) / scrollZoom;
    else if (caret.top < top) scroller.scrollTop += (caret.top - top - 2) / scrollZoom;
    const pre = element.closest('pre');
    if (!pre || !element.contains(selection.focusNode)) return;
    const codeZoom = pre.currentCSSZoom;
    const left = pre.getBoundingClientRect().left + pre.clientLeft * codeZoom;
    const right = left + pre.clientWidth * codeZoom;
    if (caret.right >= right) pre.scrollLeft += (caret.right - right + 2) / codeZoom;
    else if (caret.left < left) pre.scrollLeft += (caret.left - left - 2) / codeZoom;
  }

  function revealFocusedHeadingCaret(heading) {
    if (active?.element === heading && document.activeElement === heading && document.getSelection().isCollapsed) {
      revealCaret();
    }
  }

  function addHost(element, position, node, block, displaySuffix = '', item = null) {
    if (!element || element.textContent !== node.textContent + displaySuffix || element.querySelector(interactive)) return;
    const host = { element, position, node, block, item, text: element.textContent };
    hosts.set(element, host);
    element.contentEditable = 'true';
    callbacks.noteAttribute(element, 'contenteditable');
    return host;
  }

  function addCodeHost(root, block) {
    const code = root.querySelector(':scope > code');
    // Marked's final display newline is not part of the authored code body.
    const suffix = code?.textContent === block.node.textContent + '\n' ? '\n' : '';
    return addHost(code, block.position + 1, block.node, block, suffix);
  }

  function presentationSpan(host) {
    const { block, item, text, run } = host;
    if (run != null) {
      const part = listTextLocation(block.listText, run)?.part;
      if (!part || part.placeholder) return null;
      const from = block.from + part.from;
      return { from, to: from + text.length + (part.leading ?? 0) * 4, leading: part.leading ?? 0 };
    }
    return literalTextSpan(session.source, block, host.node.textContent, item, block.node.childCount);
  }

  function presentationCell(cell) {
    const entry = mapping.blocks.find(block => block.type === 'table' && block.body === cell.closest('table'));
    if (!entry || !isTableInput(cell)) return null;
    const span = callbacks.presentationCellSpan(session.source, entry, cell);
    return span && { element: cell, span, cell: true };
  }

  function presentationPoint(node, offset) {
    const host = mappedPoint(node, offset) ?? hostFor(node);
    if (host) {
      const span = presentationSpan(host);
      if (span) return { element: host.element, span };
    }
    const cell = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('td,th');
    return cell && viewer.contains(cell) ? presentationCell(cell) : null;
  }

  function presentationOffset(node, offset) {
    const target = presentationPoint(node, offset);
    if (!target) return null;
    const { element, span: { from, to, leading = 0 } } = target;
    const raw = session.source.slice(from, to);
    const local = domTextOffset(element, node, offset);
    if (local == null) return null;
    const exact = local <= leading ? local * 5 : 5 * leading + exactOffset(raw.slice(5 * leading), local - leading);
    return exact <= raw.length ? from + exact : null;
  }

  function restorePresentationSelection(selection) {
    if (!current() || !selection) return;
    const savedGap = selection.gap;
    if (savedGap && selection.anchor === selection.head) {
      if (savedGap.listExit && selection.head === savedGap.at) {
        openGap(savedGap.at, null, savedGap.reuseGap, true, null, null, savedGap);
        return;
      }
      if (selection.head === savedGap.lines?.[savedGap.stop]) {
        openGap(savedGap.at, null, savedGap.reuseGap, true, null, savedGap);
        return;
      }
    }
    const blockAt = at => mapping.blocks.find(block => block.from <= at && at <= block.to);
    const a = blockAt(selection.anchor), b = blockAt(selection.head);
    if (!a || !b) return;
    const targets = [];
    for (const host of [...hosts.values(), ...listTextHosts.values()]) {
      if (host.block.from !== a.from && host.block.from !== b.from) continue;
      const span = presentationSpan(host);
      if (span) targets.push({ element: host.element, span });
    }
    for (const entry of new Set([a, b])) {
      if (entry.type !== 'table') continue;
      for (const cell of entry.body.querySelectorAll('th,td')) {
        const target = presentationCell(cell);
        if (target) targets.push(target);
      }
    }
    const point = at => {
      const target = targets.find(({ element, span }) => span.from <= at && at <= span.to &&
        element.getClientRects().length);
      if (!target) return null;
      const { from, leading = 0 } = target.span;
      const local = at - from;
      if (local < 5 * leading && local % 5) return null;
      const offset = local < 5 * leading ? local / 5 :
        leading + normalizedOffset(session.source.slice(from + 5 * leading), local - 5 * leading);
      const dom = pointAt(target.element, offset);
      return dom && { ...target, dom };
    };
    const anchor = point(selection.anchor), head = point(selection.head);
    if (!anchor || !head || ((anchor.cell || head.cell) && anchor.element !== head.element)) return;
    if (head.cell) focusTableInput(head.element);
    active = hosts.get(head.element) ?? null;
    if (anchor.element !== head.element) viewer.focus({ preventScroll: true });
    else head.element.focus({ preventScroll: true });
    document.getSelection().setBaseAndExtent(...anchor.dom, ...head.dom);
    if (head.cell) syncTableToolbar();
  }

  function bindListText(root, block) {
    const pending = [];
    const caret = pendingCaret;
    const pendingLinkStarts = caret?.listToggle?.filter(point => point.from === block.from && point.beforeLink)
      .map(point => listToggleTarget(root, point.route)) ?? [];
    function match(list, plan) {
      if (list?.tagName !== (plan.ordered ? 'OL' : 'UL') ||
          plan.ordered && list.start !== plan.start || list.children.length !== plan.items.length ||
          [...list.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.data.trim())) return false;
      return [...list.children].every((item, index) => {
        if (item.tagName !== 'LI') return false;
        const { checked, parts, nested, following } = plan.items[index];
        const wrapper = plan.loose && item.firstElementChild?.tagName === 'P' ? item.firstElementChild : null;
        const children = [...(wrapper ?? item).childNodes];
        if (checked !== null) {
          const box = children.shift();
          if (!box?.matches?.('input[type=checkbox]:disabled') || box.checked !== checked) return false;
          if ((parts[0]?.run == null || parts[0]?.beforeLink) && children.shift()?.data !== ' ') return false;
        }
        for (const [i, part] of parts.entries()) {
          const node = children.shift();
          const reused = node?.matches?.('span[data-wysiwyg-list-host]');
          if (part.run == null) {
            if (node?.tagName !== 'A' || !node.hasAttribute('href') ||
                node.href !== URL.parse(part.href, node.baseURI)?.href || node.textContent !== part.label) return false;
          } else {
            // Marked paints an extra space after a checkbox, not part of the authored text.
            const prefix = checked !== null && i === 0 && !part.beforeLink ? ' ' : '';
            const painted = prefix + (part.painted ?? part.text);
            if (!painted) {
              if (node) children.unshift(node);
              if (reused) {
                pending.push({ node, part, reuse: true, empty: true, item: wrapper ?? item, before: null });
                children.shift();
              }
              // A link-leading row can receive the split caret before the
              // link without making the link or its label editable.
              else if (!part.beforeLink || caret && ownsListTextCaret(caret) &&
                  (caret.from === block.from && [caret.listTextRun, caret.endListTextRun].includes(part.run) ||
                    pendingLinkStarts.includes(wrapper ?? item))) {
                pending.push({ item: wrapper ?? item, before: node ?? null, part });
              }
            } else {
              const text = reused ? node.firstChild : node;
              if (text?.nodeType !== Node.TEXT_NODE || text.data !== (reused ? part.text : painted)) return false;
              pending.push({ node, prefix, part, reuse: !!reused });
            }
          }
        }
        if (!following) return (!nested || match(children.shift(), nested)) &&
          children.every(node => node.nodeType === Node.TEXT_NODE && !node.data.trim());
        if (wrapper && children.some(node => node.nodeType !== Node.TEXT_NODE || node.data.trim())) return false;
        const tail = (wrapper ? [...item.childNodes].slice([...item.childNodes].indexOf(wrapper) + 1) : children)
          .filter(node => node.nodeType !== Node.TEXT_NODE || node.data.trim());
        return tail.length === following.length && following.every(({ list }, i) => list ?
          match(tail[i], list) : tail[i].tagName === 'P');
      });
    }
    if (!match(root, block.listText)) return;
    // Record the undecorated path before any run is split into a host and task spacing.
    for (const entry of pending) {
      if (entry.empty) {
        const path = [];
        for (let node = entry.item; node !== root; node = node.parentNode) {
          path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
        }
        entry.emptyPath = path;
        entry.emptyIndex = [...entry.item.childNodes].indexOf(entry.node);
        continue;
      }
      if (!entry.node) {
        const path = [];
        for (let node = entry.item; node !== root; node = node.parentNode) {
          path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
        }
        entry.emptyPath = path;
        entry.emptyIndex = entry.before ? [...entry.item.childNodes].indexOf(entry.before) : entry.item.childNodes.length;
        entry.emptyTag = entry.before?.tagName ?? null;
        continue;
      }
      const path = [];
      for (let node = entry.node; node !== root; node = node.parentNode) {
        path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
      }
      entry.path = path;
    }
    for (const { node, prefix, part, item, before, path, emptyPath, emptyIndex, emptyTag, reuse } of pending) {
      const element = reuse ? node : document.createElement('span');
      element.contentEditable = 'true';
      element.dataset.wysiwygListHost = '';
      if (part.beforeLink) element.dataset.listLinkStart = '';
      if (!reuse) element.append(document.createTextNode(part.text));
      const spacing = prefix && !reuse ? document.createTextNode(prefix) : null;
      if (node && !reuse) node.replaceWith(...(spacing ? [spacing, element] : [element]));
      else if (reuse && !emptyPath) {
        if (path) {
          const original = document.createTextNode(node.firstChild.data);
          listTextHosts.set(element, { element, block, run: part.run, text: part.text, original, spacing, root, path });
        }
        continue;
      } else if (reuse) {
        listTextHosts.set(element, { element, block, run: part.run, text: part.text, original: null, spacing, root,
          emptyPath, emptyIndex, emptyTag });
        continue;
      }
      else item.insertBefore(element, before);
      listTextHosts.set(element, { element, block, run: part.run, text: part.text, original: node, spacing, root, path,
        emptyPath, emptyIndex, emptyTag });
    }
  }

  function addImageHost(image, block) {
    imageHosts.set(image, { block, originalTabIndex: image.getAttribute('tabindex') });
    image.tabIndex = 0;
    callbacks.noteAttribute(image, 'tabindex');
  }

  function bind(rendered) {
    if (!retireBindings()) return;
    mapping = rendered;
    if (!current()) return;
    const recovering = checkRecoveryFocus;
    checkRecoveryFocus = false;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    for (const entry of mapping.blocks) {
      const block = blocks.get(entry.from);
      if (!block || block.to !== entry.to) continue;
      const root = entry.body;
      if (block.listText && block.type === 'list' && block.node?.type.name === 'ordered_list' &&
          block.node.childCount === 1 && !block.node.textContent && /^\d{1,9}\.$/.test(session.source.slice(block.from,block.to))) {
        bindListText(root, block);
        continue;
      }
      if (entry.type === 'table') {
        if (block.kind === 'Table') markVisualTable(root);
        addKeyboardTable(root);
      }
      if (block.kind === 'Image' && root.tagName === 'P') {
        const images = root.querySelectorAll('img');
        const image = images.length === 1 && images[0];
        if (image && !image.closest('a')) addImageHost(image, block);
      }
      if (!block.node) {
        if (block.kind === 'Unsupported list' && block.listText) bindListText(root, block);
        continue;
      }
      const { node, position } = block;
      if ((node.type.name === 'paragraph' && root.tagName === 'P') ||
          (node.type.name === 'heading' && root.tagName === `H${node.attrs.level}`)) {
        addHost(root, position + 1, node, block);
      } else if (node.type.spec.code && root.tagName === 'PRE') {
        addCodeHost(root, block);
      } else if (['OL', 'UL'].includes(root.tagName) && node.childCount === root.children.length &&
          [...root.children].every(item => item.tagName === 'LI')) {
        node.forEach((item, offset, i) => addHost(root.children[i], position + offset + 3, item.firstChild, block, '', i));
      }
    }
    let caret = pendingCaret;
    pendingCaret = null;
    if (caret?.repaintGeneration != null) {
      const focus = document.activeElement;
      const ownsFocus = !caret.retired && (focus === document.body || focus === caret.focus);
      if (caret.repaintGeneration === rendered.generation) {
        if (caret.ownsGap() && ownsFocus) restoreCaret(caret);
        return;
      }
      // A superseded recovery must not reintroduce focus via the empty-document fallback.
      if (!ownsFocus) return;
      caret = null;
    }
    // Failed carets are gone; only the live focus at bind can admit a new empty gap.
    if (!caret && !blocks.size && document.hasFocus() &&
        (!recovering || document.activeElement === document.body)) openGap(session.source.length);
    restoreCaret(caret);
  }

  let listGapDrafts = [], listGapDraftSource;
  let splitReceipt;
  let restoredListToggle;

  function ownsListTextCaret(caret) {
    const focus = document.activeElement;
    return !caret.retired && (focus === document.body || focus === caret.focus);
  }

  function restoreCaret(caret) {
    if (!caret || caret.retired || caret.owner !== owner || caret.source !== session.source) return;
    if (caret.historyMetadataOnly) return;
    if (!document.hasFocus() || document.activeElement !== document.body &&
        document.activeElement !== caret.focus && !viewer.contains(document.activeElement)) return;
    if (caret.imageAt != null) {
      const image = imageAt(caret.imageAt);
      if (image) {
        if (caret.expandImage && !image.checkVisibility()) callbacks.expandAncestors(image);
        selectImage(image);
        image.focus({ preventScroll: true });
      }
    } else if (caret.gapAt != null) {
      const interior = caret.gapItem == null ? null : [...hosts.values()].find(host =>
        host.block.from === caret.gapAt && host.item === caret.gapItem);
      if (caret.gapItem == null || interior) {
        openGap(caret.gapAt, interior, caret.reuseGap, caret.preventGapScroll, null, caret.lineCaret, caret);
      }
    } else if (caret.cell) {
      const { row, column } = caret.cell;
      const cell = mapping.blocks.find(block => block.from === caret.from && block.type === 'table')
        ?.body.rows[row]?.cells[column];
      if (!cell || !isTableInput(cell)) return;
      const point = ({ path, offset }) => {
        const node = path.reduce((parent, i) => parent?.childNodes[i], cell);
        const size = node?.nodeType === Node.TEXT_NODE ? node.length : node?.childNodes.length;
        return offset <= size ? [node, offset] : null;
      };
      const anchor = point(caret.anchor), head = point(caret.head);
      if (!anchor || !head) return;
      focusTableInput(cell);
      cell.focus({ preventScroll: true });
      document.getSelection().setBaseAndExtent(...anchor, ...head);
      syncTableToolbar();
    } else if (caret.listToggle) {
      if (ownsListTextCaret(caret)) restoreListToggle(caret);
      return;
    } else if (caret.listTextRun != null) {
      if (!ownsListTextCaret(caret)) return;
      const find = run => [...listTextHosts.values()].find(host => host.block.from === caret.from && host.run === run);
      const host = find(caret.listTextRun), end = caret.endListTextRun == null ? host : find(caret.endListTextRun);
      if (place(host, caret.anchor, caret.head, end) && caret.reveal) revealCaret(end.element);
      return;
    } else if (caret.from != null) {
      const host = [...hosts.values()].find(host => host.block.from === caret.from && host.item === caret.item);
      const endHost = caret.endFrom == null ? host : [...hosts.values()].find(host =>
        host.block.from === caret.endFrom && host.item === caret.endItem);
      place(host, caret.anchor, caret.head, endHost);
    } else if (caret.gapAfter != null) {
      openGap(nextBoundary(caret.gapAfter), null, false, false, null, null, { ...caret, listExit: true });
    } else {
      const selection = session.state.selection;
      const hostAt = pos => [...hosts.values()].find(host => host.position <= pos &&
        pos <= host.position + host.node.content.size);
      const host = hostAt(selection.anchor), endHost = hostAt(selection.head);
      if (!place(host, selection.anchor - (host?.position ?? 0),
        selection.head - (endHost?.position ?? 0), endHost)) {
        viewer.focus({ preventScroll: true });
      }
    }
    if (caret.reveal) revealCaret();
  }

  function imageAt(from) {
    return [...imageHosts].find(([, host]) => host.block.from === from)?.[0];
  }

  function hostFor(node) {
    for (let element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
      element && element !== viewer; element = element.parentElement) {
      if (hosts.has(element)) return hosts.get(element);
    }
    return null;
  }

  function captureCaret() {
    if (!current()) return null;
    const focus = document.activeElement;
    if (gap?.element === focus) return {
      gapAt: gap.at, gapItem: gap.interior?.item, reuseGap: gap.reuseGap,
      listGapHistory: gap.listGapHistory, bulletExit: gap.bulletExit, listExit: gap.listExit,
      lineCaret: gap.history ? { lines: gap.lines, stop: gapStop(document.getSelection()) ?? gap.stop } : null,
    };
    if (!viewer.contains(focus) && !toolbar.contains(focus)) return null;
    const selection = document.getSelection();
    if (restoredListToggle?.source === session.source &&
        selection.anchorNode === restoredListToggle.a[0] && selection.anchorOffset === restoredListToggle.a[1] &&
        selection.focusNode === restoredListToggle.b[0] && selection.focusOffset === restoredListToggle.b[1]) {
      return restoredListToggle.caret;
    }
    const listCaret = mappedSelection();
    if (listCaret) return listCaret;
    const points = selectionPoints();
    if (!points) return null;
    const { start, end, anchor, head } = points;
    return { from: start.block.from, item: start.item, anchor, head,
      ...(start === end ? {} : { endFrom: end.block.from, endItem: end.item }) };
  }

  function mappedPoint(node, offset) {
    const host = listTextHosts.get(node) ?? listTextHosts.get(node?.parentElement);
    if (!host || host.element.childNodes.length !== 1 || (node === host.element ?
      host.text !== '' || offset !== 0 : node.data !== host.text)) return null;
    return host;
  }

  function mappedSelection() {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
    const start = mappedPoint(anchorNode, anchorOffset), end = mappedPoint(focusNode, focusOffset);
    if (!start || start.block !== end?.block) return null;
    return { from: start.block.from, listTextRun: start.run, anchor: anchorOffset, head: focusOffset,
      ...(start !== end && { endListTextRun: end.run }) };
  }

  function listTextCaret(expected) {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
    const host = mappedPoint(anchorNode, anchorOffset);
    return host && anchorNode === focusNode && (!expected || host === expected) ?
      { from: host.block.from, listTextRun: host.run, anchor: anchorOffset, head: focusOffset } : null;
  }

  function listToggleTarget(element, route) {
    for (const index of route) {
      if (index === -1 && element?.tagName === 'LI') continue;
      element = element?.tagName === 'LI' ? element.querySelectorAll(':scope > p, :scope > ul, :scope > ol')[index] :
        element?.children[index];
    }
    return element;
  }

  function restoreListToggle(caret) {
    const resolve = ({ from, route, offset, painted = offset, preferNext, beforeLink }) => {
      const element = listToggleTarget(mapping.blocks.find(block => block.from === from)?.body, route);
      if (!element?.matches('p,li')) return null;
      if (beforeLink) {
        const host = element.querySelector(':scope > [data-list-link-start]');
        if (host && listTextHosts.has(host)) return [host.firstChild, 0];
      }
      const point = pointAt(element, offset, preferNext);
      // At a body's right edge the next text may belong to a child list.
      const owns = point => point &&
        (element.tagName === 'P' || point[0] === element || point[0].parentElement?.closest('li') === element);
      if (owns(point)) return point;
      const edge = pointAt(element, painted);
      return owns(edge) ? edge : null;
    };
    const [a, b] = caret.listToggle.map(resolve);
    if (!a || !b) return;
    const host = hostFor(b[0]) ?? mappedPoint(...b);
    const anchorHost = hostFor(a[0]) ?? mappedPoint(...a);
    active = host?.node ? host : null;
    const element = host && anchorHost && host.element !== anchorHost.element ? viewer : host?.element ?? viewer;
    element.focus({ preventScroll: true });
    document.getSelection().setBaseAndExtent(...a, ...b);
    restoredListToggle = { source: session.source, caret: { listToggle: caret.listToggle }, a, b };
    if (caret.reveal) revealCaret(element);
  }

  function unwrapOrdinaryList(host) {
    const element=host.element,parent=element.parentElement,block=host.block;
    if(!block.node||parent?.tagName!=='LI')return null;
    const index=[...parent.parentElement.children].indexOf(parent);
    if(index<0||index>=block.node.childCount)return null;
    const item=block.node.child(index);
    if(!item?.firstChild)return null;
    const text=element.firstChild;
    listTextHosts.delete(element);
    if(text?.nodeType===Node.TEXT_NODE)element.replaceWith(text);
    else element.remove();
    let position=block.position+3;
    for(let i=0;i<index;i++)position+=block.node.child(i).nodeSize;
    const ordinary=addHost(parent,position,item.firstChild,block,'',index);
    if(ordinary)active=ordinary;
    return ordinary;
  }

  function splitMappedListText(host) {
    if(host.block.node) {
      const offset=document.getSelection().anchorOffset;
      const ordinary=unwrapOrdinaryList(host);
      if(ordinary) {place(ordinary,offset);run('enter',ordinary,null,true);return;}
    }
    const caret = listTextCaret(host);
    if (!caret || host.element !== document.activeElement || caret.anchor !== caret.head ||
        caret.head !== host.text.length && graphemes.segment(host.text).containing(caret.head)?.index !== caret.head) {
      notify('Use Advanced to edit across protected Markdown.');
      return;
    }
    const result = session.splitListText(caret.from, host.run, caret.head);
    if (result.status === 'changed' && session.validation === 'local' && patchMappedListSplit(host, result)) return;
    presentResult(result, result.caret);
  }

  function patchMappedListSplit(host, result) {
    const old = host.block, focus = document.activeElement;
    if (!mapping || mapping.source === session.source || !result.splice || result.splice.from < old.from ||
        result.splice.to > old.to || listTextHosts.get(host.element) !== host) return false;
    const blocks = session.renderedBlocks(), next = blocks.find(block => block.from === old.from);
    if (!next?.listText) return false;
    const updates = bindingUpdates(new Map(blocks.map(block => [block.from, block])), old.from, old.to,
      session.source.length - mapping.source.length, true, next.to);
    if (!updates) return false;
    const projected = callbacks.patchMappedListSplit(owner, mapping, old, next, session.source);
    if (!projected) return false;
    mapping = projected.projection;
    for (const [element, binding] of listTextHosts) if (binding.root === host.root) listTextHosts.delete(element);
    rebaseBindings(updates);
    pendingCaret = { ...result.caret, owner, source: session.source, focus };
    bindListText(projected.body, next);
    restoreCaret(pendingCaret);
    pendingCaret = null;
    status.dataset.validation = session.validation;
    notify('');
    return true;
  }

  function patchMappedListToggle(mapped, result) {
    const focus = document.activeElement, old = mapping.blocks.find(block => block.from === mapped.from);
    const block = [...listTextHosts.values()].find(host => host.block.from === mapped.from)?.block;
    if (!old || !block || !result.splice || result.splice.from < old.from || result.splice.to > old.to) return false;
    const blocks = session.renderedBlocks(), delta = session.source.length - mapping.source.length;
    const next = blocks.filter(entry => entry.from >= old.from && entry.from < old.to + delta);
    if (next[0]?.from !== old.from || next.at(-1)?.to !== old.to + delta) return false;
    const updates = bindingUpdates(new Map(blocks.map(entry => [entry.from, entry])), old.from, old.to, delta, true,
      next.at(-1).to);
    if (!updates) return false;
    const projected = callbacks.patchMappedListToggle(owner, mapping, { ...old, listLinks: block.listLinks }, next, session.source);
    if (!projected) return false;
    mapping = projected.projection;
    for (const [element, binding] of listTextHosts) if (binding.root === old.body) listTextHosts.delete(element);
    rebaseBindings(updates);
    pendingCaret = { ...result.caret, owner, source: session.source, focus };
    for (const [i, entry] of next.entries()) {
      const body = projected.bodies[i];
      if (entry.node && entry.type === 'paragraph') addHost(body, entry.position + 1, entry.node, entry);
      else if (entry.listText) bindListText(body, entry);
    }
    restoreCaret(pendingCaret);
    pendingCaret = null;
    status.dataset.validation = session.validation;
    notify('');
    return true;
  }

  function submitListText(host, type, data) {
    const caret = listTextCaret(host);
    if (!caret || host.element !== document.activeElement) return;
    let start = Math.min(caret.anchor, caret.head), end = Math.max(caret.anchor, caret.head);
    const insert = type === 'insertText' ? data : '';
    if (type !== 'insertText' && start === end) {
      const segment = graphemes.segment(host.text).containing(type === 'deleteContentBackward' ? start - 1 : start);
      if (!segment) return;
      start = segment.index;
      end = start + segment.segment.length;
    }
    const finalBackspace = type === 'deleteContentBackward' && caret.anchor === caret.head;
    const result = session.replaceListText(caret.from, host.run, start, end, insert, finalBackspace);
    const offset = start + insert.length;
    const nextCaret = { ...caret, anchor: offset, head: offset, reveal: true };
    if (result.status === 'changed' && session.validation === 'local' && patchMountedListText(host, result.splice, nextCaret)) {
      status.dataset.validation = session.validation;
      notify('');
    } else presentResult(result, nextCaret);
  }

  function selectionPoints() {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
    const start = hostFor(anchorNode), end = hostFor(focusNode);
    if (!start || !end || start.element.textContent !== start.text || end.element.textContent !== end.text) return null;
    return {
      start, end,
      anchor: Math.min(domTextOffset(start.element, anchorNode, anchorOffset), start.node.content.size),
      head: Math.min(domTextOffset(end.element, focusNode, focusOffset), end.node.content.size),
    };
  }

  function writableRange({ start, end }, paragraphsOnly = false) {
    const from = Math.min(start.position, end.position), to = Math.max(start.position, end.position);
    const first = Math.min(start.block.from, end.block.from), last = Math.max(start.block.from, end.block.from);
    const bound = new Map([...hosts.values()].filter(host =>
      host.element.textContent === host.text).map(host => [host.position, host]));
    for (const block of session.renderedBlocks()) {
      if (block.from < first || block.from > last) continue;
      if (paragraphsOnly && block.type !== 'paragraph') return false;
      if (block.node && block.type === 'list') {
        let safe = true;
        block.node.forEach((item, offset) => {
          const pos = block.position + offset + 3;
          if (pos >= from && pos <= to && !bound.has(pos)) safe = false;
        });
        if (safe) continue;
      } else if (block.node && bound.has(block.position + 1)) continue;
      return false;
    }
    return true;
  }

  function listSelectionEndpoint(node, offset) {
    const host = listTextHosts.get(node) ?? listTextHosts.get(node?.parentElement) ?? hostFor(node);
    if (!host || host.item === undefined && host.run == null) return null;
    const location = host.run != null && listTextLocation(host.block.listText, host.run);
    const item = location?.item;
    const line = item?.line;
    const text = host.text;
    const exact = approximate => {
      for (const start of [approximate, approximate + 1, approximate - 1]) {
        if (start < 0 || start && session.source[start - 1] !== '\n') continue;
        const marker = /^ *(?:[-+*]|\d{1,9}[.)])(?: +|(?=\r|\n|$))/.exec(session.source.slice(start, start + 32))?.[0];
        if (marker && session.source.startsWith(text, start + marker.length)) {
          return { from: start, to: start + marker.length + text.length, text, offset, count: 1 };
        }
      }
      return null;
    };
    if (line) {
      if (offset !== 0 && offset !== text.length ||
          text !== session.source.slice(host.block.from + line.content, host.block.from + line.to)) return null;
      return exact(host.block.from + line.from);
    }
    if (host.item == null || host.block.type !== 'list' || offset !== 0 && offset !== text.length) return null;
    const raw = session.source.slice(host.block.from, host.block.to);
    const lines = [...raw.matchAll(/^( *)([-+*]|\d{1,9}[.)])(?: +(.*?))?(\r\n?|\n|$)/gm)];
    const match = lines[host.item];
    if (!match || (match[3] ?? '') !== text) return null;
    return exact(host.block.from + match.index);
  }

  function deleteSelectedLists(preview = false) {
    const selection = document.getSelection();
    const held = heldCross?.source === session.source && !heldCross.keyboard && heldCross;
    if (selection.isCollapsed && !held) return false;
    const a = held ? listSelectionEndpoint(held.start.host.element, held.start.offset) :
      listSelectionEndpoint(selection.anchorNode, selection.anchorOffset);
    const b = held ? listSelectionEndpoint(held.end.host.element, held.end.offset) :
      listSelectionEndpoint(selection.focusNode, selection.focusOffset);
    if (!a || !b || a.from === b.from || a.offset !== 0 && a.offset !== a.text.length ||
        b.offset !== 0 && b.offset !== b.text.length) return false;
    const [left, right] = a.from < b.from ? [a, b] : [b, a];
    if (left.offset !== 0 || right.offset !== right.text.length) return false;
    const rows = session.source.slice(left.from, right.to).split(/\r\n?|\n/);
    if (rows.some(row => row && !/^ *(?:[-+*]|\d{1,9}[.)])(?: +[^`<>\[\]#]+|[ \t]*)$/.test(row))) return false;
    left.count = rows.filter(Boolean).length;
    if (preview) return true;
    const result = session.deleteListSelection(left, right);
    if (result.status === 'changed') {
      callbacks.listHistorySnapshot?.(session.source, session.snapshot());
      clearHeldCross();
      notify('');
      const rowAt = node => (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('li');
      const a = held ? held.start.host.element.closest('li') : rowAt(selection.anchorNode);
      const b = held ? held.end.host.element.closest('li') : rowAt(selection.focusNode);
      const rows = a && b ? [...viewer.querySelectorAll('li')].filter(row => {
        const position = row.compareDocumentPosition(a), end = row.compareDocumentPosition(b);
        return row === a || row === b || (position & Node.DOCUMENT_POSITION_PRECEDING) &&
          (end & Node.DOCUMENT_POSITION_FOLLOWING) || (position & Node.DOCUMENT_POSITION_FOLLOWING) &&
          (end & Node.DOCUMENT_POSITION_PRECEDING);
      }) : [];
      const projected = rows.length && callbacks.patchListDeletion(owner, mapping, rows, session.renderedBlocks(), session.source, result.splice);
      if (projected) {
        const delta = result.splice.insert.length - (result.splice.to - result.splice.from);
        mapping = projected.projection;
        const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
        for (const root of projected.roots) {
          const originals = new Map();
          for (const [element, host] of hosts) if (root.contains(element) || !viewer.contains(element)) hosts.delete(element);
          for (const [element, host] of listTextHosts) if (root.contains(element) || !viewer.contains(element)) {
            originals.set(element, host.original);
            listTextHosts.delete(element);
          }
          const block = session.renderedBlocks().find(entry => entry.type === 'list' && mapping.blocks.some(item =>
            item.body === root && item.from === entry.from && item.to === entry.to));
          if (!block) continue;
          if (block.node) block.node.forEach((item, offset, index) => {
            const row = root.children[index];
            if (row) addHost(row, block.position + offset + 3, item.firstChild, block, '', index);
          });
          else if (block.listText) {
            for (const span of root.querySelectorAll('[data-wysiwyg-list-host]')) {
              const spacing = span.previousSibling;
              const prefix = spacing?.nodeType === Node.TEXT_NODE && spacing.data === ' ' ? ' ' : '';
              if (prefix) spacing.remove();
              const original = originals.get(span);
              span.replaceWith(original ?? document.createTextNode(prefix + span.textContent));
            }
            if (root.tagName === 'OL') root.start = block.listText.start;
            bindListText(root, block);
          }
        }
        for (const [element, host] of [...hosts, ...listTextHosts, ...imageHosts]) {
          if (projected.roots.some(root => root.contains(element))) continue;
          const block = blocks.get(host.block.from + (host.block.from >= result.splice.to ? delta : 0));
          if (block && block.type === host.block.type) {
            if (host.position != null) host.position += block.position - host.block.position;
            host.block = block;
          }
        }
      } else redraw();
      if (document.activeElement === document.body || !viewer.contains(document.activeElement)) {
        viewer.focus({ preventScroll: true });
      }
      return true;
    }
    if (result.status === 'rejected') notify(result.reason);
    return true;
  }

  function submitRange(points, command, project = false, action) {
    if (!writableRange(points)) {
      if (action) notifyAction(action, 'proseProtected');
      else notify('Use Advanced to edit across protected Markdown.');
      return;
    }
    const { start, end, anchor, head } = points;
    const range = project && !gap && start.block.type === end.block.type &&
      (start.block.type === 'paragraph' || start.block.type === 'list' && start.block === end.block) ?
      { from: Math.min(start.block.from, end.block.from), to: Math.max(start.block.to, end.block.to),
        ...(start.block.type === 'list' && { flatList: true, listConversion: true }) } : null;
    const listType = action === 'bullet' ? schema.nodes.bullet_list : action === 'number' ? schema.nodes.ordered_list : null;
    const result = session.submitRange(start.position + anchor, end.position + head, command, undefined, listType);
    return presentResult(action ? formatResult(result, action) : result, undefined, undefined, range);
  }

  const projectsProse = action => ['strong', 'em', 'bullet', 'ordered'].includes(action);

  function readSelection(inputHost, points = selectionPoints()) {
    if (!points || points.start !== points.end || inputHost && points.start !== inputHost) return null;
    const { start: host, anchor, head } = points;
    const { state } = session;
    const mapped = TextSelection.create(state.doc, host.position + anchor, host.position + head);
    if (!state.selection.eq(mapped)) session.submit(state.tr.setSelection(mapped));
    active = host;
    return host;
  }

  function nextArrowHost(origin, step, listRow) {
    const after = step > 0 ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
    let next;
    let row;
    // List text runs have source coordinates, not ProseMirror positions.
    for (const bindings of [hosts, listTextHosts]) {
      for (const candidate of bindings.values()) {
        const el = candidate.element;
        if (el === origin || !(origin.compareDocumentPosition(el) & after) ||
            next && !(el.compareDocumentPosition(next.element) & after) ||
            !viewer.contains(el) || el.textContent !== candidate.text || !el.checkVisibility({ visibilityProperty: true })) continue;
        // A protected inline link can split one painted list row into two writable runs.
        let nextRow;
        if (listRow && bindings === listTextHosts && el.parentElement === origin.parentElement) {
          nextRow = arrowRow(arrowLayout(candidate).fragments(), listRow, step);
          if (!nextRow) continue;
        }
        next = candidate;
        row = nextRow;
      }
    }
    return next && { host: next, row };
  }

  function arrowLayout(host) {
    const { element, text } = host;
    const length = host.node?.content.size ?? text.length;
    const code = host.node?.type.spec.code;
    const rtl = getComputedStyle(element).direction === 'rtl';
    const range = document.createRange();
    const rect = (start, end = start) => {
      range.setStart(...pointAt(element, start, true));
      range.setEnd(...pointAt(element, end, start === end));
      return range.getBoundingClientRect();
    };
    const glyphOtherEdge = (offset, upper) => {
      range.setStart(...pointAt(element, offset - (upper ? 1 : 0), true));
      range.setEnd(...pointAt(element, offset + (upper ? 0 : 1)));
      // Collapse within this glyph's run, never into an adjacent bidi DOM node.
      range.collapse(upper);
      return range.getBoundingClientRect();
    };
    const wrap = offset => {
      if (offset <= 0 || offset >= length ||
          (code && text.slice(offset - 1, offset + 1).includes('\n'))) return null;
      const before = rect(offset - 1, offset), after = rect(offset, offset + 1);
      return before.height && after.height && !sameArrowRow(before, after) ? { before, after } : null;
    };
    const row = (offset, upper = false, split = wrap(offset)) => {
      if (!split) {
        const caret = rect(offset);
        if (caret.height) return caret;
        // An isolated preformatted newline has a line box but no collapsed
        // rect. The display suffix can paint the final authored caret row.
        if (offset < text.length) {
          const next = rect(offset, offset + 1);
          if (next.height) return next;
        }
        return offset ? rect(offset - 1, offset) : element.getBoundingClientRect();
      }
      const glyph = upper ? split.before : split.after;
      const x = wrapGlyphEdge(glyph, glyphOtherEdge(offset, upper), upper, rtl);
      return { top: glyph.top, bottom: glyph.bottom, height: glyph.height, left: x, right: x };
    };
    const fragments = () => {
      range.setStart(element, 0);
      range.setEnd(...pointAt(element, length, true));
      return [...range.getClientRects(), row(length)];
    };
    // Don't require horizontal navigation to visit the unpainted point after
    // a terminal code newline before it can leave the host.
    const last = code && text[length - 1] === '\n' && !rect(length).height &&
      (length === text.length || !rect(length, length + 1).height) ? length - 1 : length;
    const startOn = target => {
      // A failed hit test (for example a clipped code line) still must land
      // on the requested row. Glyph rows are monotonic in source order.
      let start = 0, end = length;
      while (start < end) {
        const middle = (start + end) >>> 1;
        const glyph = rect(middle, middle + 1);
        if (glyph.bottom <= target.top || !sameArrowRow(glyph, target) && glyph.top < target.top) start = middle + 1;
        else end = middle;
      }
      return start;
    };
    return { element, length, last, rect, wrap, row, fragments, startOn };
  }

  function selectArrowPoint(selection, layout, offset, upper = false) {
    selection.collapse(...pointAt(layout.element, upper ? offset - 1 : offset, true));
    // A DOM point alone has no affinity. Blink's line end command produces
    // the upstream caret without recollapsing it onto the next row.
    if (upper) selection.modify('move', 'forward', 'lineboundary');
  }

  function placeArrowRow(selection, layout, row, x, fallback) {
    const { element, length } = layout;
    const scrolled = scroller.scrollTop;
    const pre = element.closest('pre');
    const horizontal = pre?.scrollLeft;
    const padding = Math.min(0.25, (row.right - row.left) / 2);
    const column = Math.max(row.left + padding, Math.min(x, row.right - padding));
    revealCaret(element, null, { ...row, left: column, right: column });
    // Sticky toolbar and offscreen targets have to be revealed before hit testing.
    const dy = (scroller.scrollTop - scrolled) * scroller.currentCSSZoom;
    const dx = pre ? (pre.scrollLeft - horizontal) * pre.currentCSSZoom : 0;
    const clip = pre?.getBoundingClientRect();
    const hitX = clip ? Math.max(clip.left + 1, Math.min(column - dx, clip.right - 1)) : column;
    const hit = document.caretRangeFromPoint(hitX, (row.top + row.bottom) / 2 - dy);
    // Hit geometry is in the new viewport; the row was measured
    // before reveal moved the scrollport.
    const revealedRow = { ...row, top: row.top - dy, bottom: row.bottom - dy };
    if (hit && element.contains(hit.startContainer)) {
      const offset = Math.min(length, domTextOffset(element, hit.startContainer, hit.startOffset));
      const split = layout.wrap(offset);
      const upper = !!split && sameArrowRow(split.before, revealedRow);
      if (sameArrowRow(layout.row(offset, upper, split), revealedRow)) {
        selectArrowPoint(selection, layout, offset, upper);
        return upper;
      }
    }
    selectArrowPoint(selection, layout, fallback ?? layout.startOn(revealedRow));
    return false;
  }

  function moveShiftArrow(event) {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || !event.isTrusted || event.defaultPrevented ||
        event.ctrlKey || event.altKey || event.metaKey) return false;
    const selection = document.getSelection();
    if (selection.rangeCount !== 1) return false;
    const origin = hostFor(selection.focusNode) ?? mappedPoint(selection.focusNode, selection.focusOffset);
    const anchorHost = hostFor(selection.anchorNode) ?? mappedPoint(selection.anchorNode, selection.anchorOffset);
    if (heldCross && anchorHost && anchorHost === origin) clearHeldCross();
    if (!origin || event.target !== document.activeElement ||
        event.target !== origin.element && event.target !== viewer && event.target !== anchorHost?.element) return false;
    const offset = domTextOffset(origin.element, selection.focusNode, selection.focusOffset);
    const length = origin.node?.content.size ?? origin.text.length;
    const step = (event.key === 'ArrowRight') !== (getComputedStyle(origin.element).direction === 'rtl') ? 1 : -1;
    if (offset == null) return false;
    const anchor = [selection.anchorNode, selection.anchorOffset];
    const anchorOffset = anchorHost && domTextOffset(anchorHost.element, ...anchor);
    const extend = point => {
      event.preventDefault();
      event.stopPropagation();
      if (anchorHost === origin && document.activeElement !== origin.element) origin.element.focus({ preventScroll: true });
      selection.setBaseAndExtent(...anchor, ...point);
      if (anchorHost && anchorHost !== origin) {
        heldCross = { start: { host: anchorHost, offset: anchorOffset }, end: { host: origin, offset: domTextOffset(origin.element, ...point) },
          source: session.source, keyboard: true };
        paintCross(heldCross.start, heldCross.end);
      } else clearHeldCross();
    };
    if ((event.target === viewer || anchorHost && anchorHost !== origin) &&
        (step > 0 ? offset < length : offset > 0)) {
      const text = origin.node?.textContent ?? origin.text;
      const segment = graphemes.segment(text).containing(step > 0 ? offset : offset - 1);
      const point = segment && pointAt(origin.element, step > 0 ? segment.index + segment.segment.length : segment.index);
      if (!point) return false;
      extend(point);
      revealCaret(origin.element);
      return true;
    }
    if (step > 0 ? offset !== length : offset !== 0) return false;
    const next = nextArrowHost(origin.element, step)?.host;
    if (!next || (origin.block.type !== 'list' && origin.run == null) ||
        (next.block.type !== 'list' && next.run == null)) return false;
    const end = pointAt(next.element, step > 0 ? 0 : next.node?.content.size ?? next.text.length);
    if (!end) return false;
    if (origin.element !== next.element && !viewer.contains(anchor[0])) return false;
    event.preventDefault();
    event.stopPropagation();
    if (document.activeElement !== viewer) viewer.focus({ preventScroll: true });
    selection.setBaseAndExtent(...anchor, ...end);
    if (anchorHost === next) {
      clearHeldCross();
      next.element.focus({ preventScroll: true });
      selection.setBaseAndExtent(...anchor, ...end);
    } else if (anchorHost) {
      heldCross = { start: { host: anchorHost, offset: anchorOffset }, end: { host: next, offset: step > 0 ? 0 :
        next.node?.content.size ?? next.text.length }, source: session.source, keyboard: true };
      paintCross(heldCross.start, heldCross.end);
    }
    revealCaret(next.element);
    return true;
  }

  function moveArrow(event) {
    if (event.shiftKey) return moveShiftArrow(event);
    const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    if (!vertical && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' ||
        !event.isTrusted || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return false;
    const selection = document.getSelection();
    const origin = document.activeElement;
    if (event.target !== origin || selection.rangeCount !== 1 || !selection.isCollapsed) return false;
    const listHost = listTextHosts.get(origin);
    const host = hosts.get(origin) ?? (listHost && listTextCaret(listHost) ? listHost : null);
    const fromGap = origin === gap?.element && !origin.textContent && hasGapCaret(selection);
    if (!fromGap && (!host || !origin.contains(selection.focusNode) || host.text !== origin.textContent)) return false;
    const step = vertical ? (event.key === 'ArrowDown' ? 1 : -1) :
      ((event.key === 'ArrowRight') !== (getComputedStyle(origin).direction === 'rtl') ? 1 : -1);
    if (fromGap && !vertical && gap.lines) {
      const stop = gapStop(selection) + step;
      if (stop >= 0 && stop < gap.lines.length) {
        event.preventDefault();
        placeGapCaret(stop);
        return true;
      }
    }
    const layout = host && arrowLayout(host);
    const offset = host ? Math.min(layout.length, domTextOffset(origin, selection.focusNode, selection.focusOffset)) : 0;
    if (!vertical && host && (step > 0 ? offset < layout.last : offset !== 0)) return false;
    let x, upper, row, split, retained, listRow;
    const pre = origin.closest('pre');
    const arrowScrollLeft = pre?.scrollLeft;
    if (vertical) {
      const previous = verticalArrow;
      retained = previous?.host === origin && previous.source === session.source &&
        previous.node === selection.focusNode && previous.offset === selection.focusOffset;
      split = layout?.wrap(offset);
      if (split) {
        if (retained) upper = previous.upper;
        else {
          selection.modify('move', 'backward', 'lineboundary');
          upper = domTextOffset(origin, selection.focusNode, selection.focusOffset) !== offset;
        }
      }
      const currentRow = layout ? layout.row(offset, upper, split) : origin.getBoundingClientRect();
      if (listHost) listRow = currentRow;
      x = retained ? previous.x : currentRow.left;
      row = layout && arrowRow(layout.fragments(), currentRow, step);
      if (!retained && !row && host?.node?.type.spec.code && !layout.rect(offset).height &&
          currentRow.left === currentRow.right) x = null;
    }
    const handoff = !row && nextArrowHost(origin, step, listRow);
    if (!row && !handoff) {
      if (split && !retained) selectArrowPoint(selection, layout, offset, upper);
      return false;
    }
    if (!vertical && host && !(step > 0 && layout.last < layout.length)) {
      // A logical endpoint can still have native horizontal travel within
      // a bidi run. Keep that move rather than transferring to another host.
      selection.modify('move', event.key === 'ArrowRight' ? 'right' : 'left', 'character');
      if (origin.contains(selection.focusNode) &&
          domTextOffset(origin, selection.focusNode, selection.focusOffset) !== offset) {
        event.preventDefault();
        return true;
      }
    }

    let destination = layout, landedUpper = false, targetScrollLeft = arrowScrollLeft, codeX = x;
    if (row) {
      if (retained && pre && pre === verticalArrow.pre) {
        codeX = verticalArrow.codeX - (arrowScrollLeft - verticalArrow.scrollLeft) * pre.currentCSSZoom;
      }
      landedUpper = placeArrowRow(selection, layout, row, codeX);
    } else {
      const { host: next, row: entryRow } = handoff;
      destination = arrowLayout(next);
      const edge = step > 0 ? 0 : destination.last;
      if (!place(next, edge) || document.activeElement !== next.element) {
        if (split && !retained && document.activeElement === origin) selectArrowPoint(selection, layout, offset, upper);
        return false;
      }
      if (vertical && x !== null && destination.length) {
        row = entryRow ?? arrowRow(destination.fragments(), destination.row(edge), 0);
        landedUpper = placeArrowRow(selection, destination, row, x, entryRow ? undefined : edge);
      } else revealCaret(next.element, next.element);
      // On entry, the viewport column is relative to the revealed scrollport,
      // not the scroll position the fence retained from an earlier visit.
      targetScrollLeft = destination.element.closest('pre')?.scrollLeft;
    }
    if (vertical && x !== null) {
      const targetPre = destination.element.closest('pre');
      verticalArrow = {
        host: destination.element, source: session.source, node: selection.focusNode, offset: selection.focusOffset,
        x, codeX, upper: landedUpper, pre: targetPre,
        scrollLeft: targetScrollLeft,
      };
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  function watchCaretNavigation(onRetire, heading = false) {
    const navigation = new AbortController();
    const retire = () => {
      onRetire();
      navigation.abort();
    };
    const options = { capture: true, signal: navigation.signal };
    window.addEventListener('keydown', event => {
      if (!event.isTrusted) return;
      const spaceScroll = event.key === ' ' &&
        !event.target?.closest?.('button,input,textarea,select,[contenteditable="true"],[role="button"]');
      if (event.key === 'Tab' || heading && (spaceScroll ||
          ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key))) retire();
    }, options);
    window.addEventListener('pointerdown', event => {
      if (event.isTrusted) retire();
    }, options);
    if (heading) {
      window.addEventListener('wheel', event => {
        if (event.isTrusted && (event.deltaX || event.deltaY)) retire();
      }, options);
    }
    window.addEventListener('blur', retire, { signal: navigation.signal });
    return () => navigation.abort();
  }

  function redraw(caret = {}, viewportMutation) {
    const sequence = owner, source = session.source;
    const pending = { owner: sequence, source, focus: document.activeElement, ...caret };
    const headingStart = active?.block.type === 'heading' && active.element === pending.focus ? active.block.from : null;
    const insertingImage = viewportMutation?.image?.inserting;
    const style = viewportMutation?.style;
    const code = viewportMutation?.code;
    pendingCaret = insertingImage || style || code ? null : pending;
    if (viewportMutation || headingStart != null) {
      // Protect the handoff during the redraw, without treating bind()'s own focus as newer input.
      const stopWatching = watchCaretNavigation(() => { pending.retired = true; }, !viewportMutation || !!style || !!code);
      const render = callbacks.render(source, false, permit => {
        if (pending.retired) return;
        if (style) {
          const replacement = [...hosts.values()].find(host => host.block.from === style.from && host.item === pending.item);
          restoreStyleCaret(replacement, pending, viewportMutation, permit);
          return;
        }
        if (code) {
          restoreCodeCaret(pending, viewportMutation, permit);
          return;
        }
        if (!viewportMutation) {
          if (owner === sequence && mapping?.source === source && current() &&
              callbacks.isViewportPermitCurrent(permit) &&
              active?.block.type === 'heading' && active.block.from === headingStart) {
            revealFocusedHeadingCaret(active.element);
          }
          return;
        }
        // Binding can run after a wheel gesture, before the redraw returns
        // its permit. Do not let an old insertion reopen a fold or take focus.
        if (insertingImage && callbacks.isViewportPermitCurrent(permit)) restoreCaret(pending);
        restoreImageViewport(sequence, source, caret, viewportMutation.anchor, permit);
      }, viewportMutation?.after, !!viewportMutation?.image);
      if (render) render.finally(stopWatching);
      else stopWatching();
    } else if (caret.listTextRun != null || caret.listToggle) {
      const stopWatching = watchCaretNavigation(() => { pending.retired = true; }, true);
      const render = callbacks.render(source);
      if (render) render.finally(stopWatching);
      else stopWatching();
    } else callbacks.render(source);
  }

  function restoreImageViewport(sequence, source, caret, anchor, permit) {
    if (owner !== sequence || mapping?.source !== source || !current()) return;
    const image = caret.imageAt != null ? imageAt(caret.imageAt) : null;
    const gapElement = gap?.at === caret.gapAt && gap?.reuseGap ? gap.element : null;
    callbacks.restoreImageViewport(sequence, source, anchor, permit, image, gapElement);
  }

  function submit(tr, caret, proseRange, action, trustedSplit = false) {
    const result = trustedSplit ? session.submitSplit(tr) : session.submit(tr, composing);
    if (result.splitReceipt) splitReceipt = result.splitReceipt;
    return presentResult(action ? formatResult(result, action) : result, caret, undefined, proseRange);
  }

  function restoreStyleCaret(host, caret, viewport, permit) {
    const { owner: sequence, source, focus, anchor, head } = caret;
    const owns = () => owner === sequence && mapping?.source === source && current() &&
      callbacks.isViewportPermitCurrent(permit);
    const focused = document.activeElement;
    if (!host || !document.hasFocus() || !owns() ||
        !([focus, document.body, host.element].includes(focused) || viewport.style.picker?.contains(focused))) return;
    if (!host.element.checkVisibility()) callbacks.expandAncestors(host.element);
    if (!owns()) return;
    callbacks.restoreHeadingViewport(viewport.anchor, sequence, source, permit);
    if (place(host, anchor, head)) revealCaret();
  }

  function submitStyle(tr, host, type, picker) {
    const { from, to } = host.block;
    const viewport = { style: { from, to, type, element: host.element, picker } };
    const result = session.submit(tr, composing, undefined, viewport);
    if (result.status !== 'changed') return presentResult(result);
    status.dataset.validation = session.validation;
    notify('');
    const { $anchor, $head } = tr.selection;
    const source = session.source;
    const caret = { from, item: host.item, owner, source, focus: document.activeElement,
      anchor: $anchor.parentOffset, head: $head.parentOffset };
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = blocks.get(from);
    const delta = source.length - mapping.source.length;
    const updates = next?.node && next.type === type && next.to === to + delta &&
      bindingUpdates(blocks, from, to, delta, true);
    const patched = updates && session.validation === 'local' &&
      callbacks.patchStyle(owner, mapping, host.block, next, source, viewport);
    if (patched) {
      mapping = patched.projection;
      hosts.delete(host.element);
      rebaseBindings(updates);
      const replacement = addHost(patched.body, next.position + 1, next.node, next);
      let retired = false;
      const stopWatching = watchCaretNavigation(() => { retired = true; }, true);
      // Closing the native picker applies its own focus/scroll default after
      // change handlers. Restore the edit anchor once that action has settled.
      setTimeout(() => {
        stopWatching();
        if (!retired && mapping === patched.projection) restoreStyleCaret(replacement, caret, viewport, viewport.after);
      }, 0);
    } else redraw(caret, viewport);
    return result;
  }

  function bindingUpdates(blocks, from, to, delta, dropTarget = false, targetEnd = to + delta) {
    const updates = [];
    for (const binding of [...hosts.values(), ...imageHosts.values(), ...listTextHosts.values()]) {
      const old = binding.block;
      if (dropTarget && old.from >= from && old.to <= to) continue;
      const following = old.from >= to;
      const replacement = blocks.get(old.from + (following ? delta : 0));
      if (!replacement || replacement.to !== (old.from === from && to > from ? targetEnd : old.to + (following ? delta : 0)) ||
          replacement.type !== old.type || replacement.kind !== old.kind ||
          binding.run != null && !replacement.listText) return null;
      updates.push([binding, replacement]);
    }
    return updates;
  }

  function rebaseBindings(updates) {
    cancelMouseDrag();
    for (const [binding, block] of updates) {
      if (binding.position != null) binding.position += block.position - binding.block.position;
      binding.block = block;
    }
  }

  function refreshHistoryListText(binding,element) {
    if(binding.text===element.textContent) return;
    const prefix=binding.spacing?.data??(binding.original?.data===' '+binding.text?' ':'');
    binding.text=element.textContent;
    binding.painted=prefix+element.textContent;
    if(binding.original?.nodeType===Node.TEXT_NODE) binding.original.data=prefix+element.textContent;
  }

  function patchMountedListText(host, splice, caret) {
    const { element, block: { from, to }, original, root, path, emptyPath, emptyIndex, emptyTag, spacing } = host;
    const text = element.firstChild;
    if (!mapping || mapping.source === session.source || splice.from < from ||
        splice.to > to && !/^ +$/.test(mapping.source.slice(to, splice.to)) ||
        listTextHosts.get(element) !== host || element !== document.activeElement ||
        element.childNodes.length !== 1 || text?.nodeType !== Node.TEXT_NODE ||
        text.data !== host.text || (!path && !emptyPath) || original?.parentNode) return false;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = blocks.get(from);
    const after = next?.listText && listTextLocation(next.listText, host.run)?.part;
    if (!after) return false;
    const updates = bindingUpdates(blocks, from, to, session.source.length - mapping.source.length, false, next.to);
    if (!updates) return false;
    const painted = (spacing?.data ?? '') + (after.painted ?? after.text);
    const projection = callbacks.patchListText(owner, mapping, root, from, to, next.to, element, path ?? emptyPath,
      original?.data ?? host.painted ?? '', painted, after.text, session.source, original ? null : emptyIndex, emptyTag);
    if (!projection) return false;
    mapping = projection;
    rebaseBindings(updates);
    if (original) original.data = painted;
    host.painted = painted;
    host.text = after.text;
    if(next.node && after.text && host.element.parentElement?.tagName==='LI') {
      const ordinary=unwrapOrdinaryList(host);
      if(ordinary) {document.getSelection().collapse(ordinary.element.firstChild,caret.head);return true;}
    }
    if (!painted && path) {
      host.original = null;
      host.path = null;
      host.emptyPath = path.slice(0, -1);
      host.emptyIndex = path.at(-1);
      host.emptyTag = element.nextSibling?.tagName ?? null;
    } else if (after.text && emptyPath) {
      host.original = document.createTextNode(painted);
      host.path = [...emptyPath, emptyIndex];
      host.emptyPath = host.emptyIndex = host.emptyTag = null;
    }
    document.getSelection().collapse(text, caret.head);
    revealCaret(element);
    return true;
  }

  function patchParagraphRemoval(host, splice) {
    if (!mapping || mapping.source === session.source || !splice) return false;
    const {from,to}=host.block,blocks=session.renderedBlocks();
    const updates=bindingUpdates(new Map(blocks.map(block=>[block.from,block])),from,to,session.source.length-mapping.source.length,true);
    if(!updates)return false;
    const projected=callbacks.patchParagraphRemoval(owner,mapping,from,to,splice,session.source);
    if(!projected)return false;
    mapping=projected;hosts.delete(host.element);rebaseBindings(updates);active=null;
    openGap(from,null,true,true);
    return true;
  }

  function patchPlainText(splice) {
    const host = active;
    if (host?.block.type === 'code') return patchCodeText(host, splice);
    if (!host || !['paragraph', 'heading'].includes(host.block.type) ||
        host.element.childNodes.length !== 1 || host.element.firstChild.nodeType !== Node.TEXT_NODE ||
        host.element.firstChild.data !== host.text || !mapping || mapping.source === session.source) return false;
    const { from, to } = host.block;
    if (splice.from < from || splice.to > to) return false;
    const delta = session.source.length - mapping.source.length;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = blocks.get(from);
    if (next?.type !== host.block.type || next.to !== to + delta || !next.node ||
        next.node.childCount !== 1 || !next.node.firstChild.isText || next.node.firstChild.marks.length) return false;
    const { anchor, head } = session.state.selection;
    const start = next.position + 1, end = start + next.node.content.size;
    if (anchor < start || anchor > end || head < start || head > end) return false;
    const updates = bindingUpdates(blocks, from, to, delta);
    if (!updates) return false;
    const projected = callbacks.patchPlainText(owner, mapping, host.element, from, to, next.node.textContent, session.source);
    if (!projected) return false;
    mapping = projected.projection;
    rebaseBindings(updates);
    host.node = next.node;
    host.text = next.node.textContent;
    document.getSelection().setBaseAndExtent(host.element.firstChild, anchor - start,
      host.element.firstChild, head - start);
    if (projected.permit && callbacks.isViewportPermitCurrent(projected.permit)) revealFocusedHeadingCaret(host.element);
    return true;
  }

  function patchCodeText(host, splice) {
    if (!splice || !mapping || mapping.source === session.source || !host.node?.type.spec.code ||
        host.node.attrs.lang || host.element !== document.activeElement ||
        host.element.childNodes.length !== 1 || host.element.firstChild.nodeType !== Node.TEXT_NODE ||
        host.element.firstChild.data !== host.text) return false;
    const { from, to } = host.block;
    if (splice.from < from || splice.to > to) return false;
    const delta = session.source.length - mapping.source.length;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = blocks.get(from);
    if (next?.type !== 'code' || next.to !== to + delta || !next.node || next.node.attrs.lang ||
        next.node.childCount !== 1 || !next.node.firstChild.isText) return false;
    const { anchor, head } = session.state.selection, start = next.position + 1, end = start + next.node.content.size;
    if (anchor < start || anchor > end || head < start || head > end) return false;
    const updates = bindingUpdates(blocks, from, to, delta);
    if (!updates) return false;
    const projected = callbacks.patchCodeText(owner, mapping, host.element, from, to, next.node.textContent, session.source);
    if (!projected) return false;
    mapping = projected;
    rebaseBindings(updates);
    host.node = next.node;
    host.text = host.element.textContent;
    document.getSelection().setBaseAndExtent(host.element.firstChild, anchor - start, host.element.firstChild, head - start);
    revealCaret();
    return true;
  }

  function restoreCodeCaret(caret, viewport, permit) {
    const { owner: sequence, source, focus, anchor, head, renderedText } = caret;
    const { from, end, scrollLeft } = viewport.code;
    const owns = () => owner === sequence && mapping?.source === source && current() &&
      callbacks.isViewportPermitCurrent(permit);
    const entry = mapping?.blocks.find(entry => entry.from === from && entry.to === end && entry.type === 'code');
    const pre = entry?.body;
    const code = pre?.tagName === 'PRE' && pre.querySelector(':scope > code');
    if (!code || !viewer.contains(pre) || !document.hasFocus() || !owns() ||
        ![focus, document.body, code].includes(document.activeElement)) return;
    if (!pre.checkVisibility() && viewport.anchor?.from === from) callbacks.expandAncestors(pre);
    if (!owns() || !pre.checkVisibility()) return;
    callbacks.restoreHeadingViewport(viewport.anchor, sequence, source, permit);
    const host = hosts.get(code);
    const matchingText = code.textContent === renderedText;
    const limit = host?.node.content.size;
    if (host && place(host, matchingText ? Math.min(anchor, limit) : 0, matchingText ? Math.min(head, limit) : 0)) {
      if (owns() && document.activeElement === code) {
        pre.scrollLeft = scrollLeft;
        revealCaret(code, pre);
      }
      return;
    }
    if (!focusReadOnlyCode(code, owns)) return;
    active = null;
    selectImage(null);
    blockedImage = false;
    contextTarget = session.renderedBlocks().find(block => block.from === from && block.to === end) ?? null;
    const selection = document.getSelection();
    const a = matchingText && pointAt(code, anchor), b = matchingText && pointAt(code, head);
    if (a && b) selection.setBaseAndExtent(...a, ...b);
    else selection.removeAllRanges();
    pre.scrollLeft = scrollLeft;
    revealCaret(code, pre);
  }

  function focusReadOnlyCode(code, owns) {
    releaseCodeFocus?.();
    const tabIndex = code.getAttribute('tabindex');
    releaseCodeFocus = () => {
      releaseCodeFocus = null;
      code.removeEventListener('blur', release);
      if (tabIndex === null) code.removeAttribute('tabindex');
      else code.setAttribute('tabindex', tabIndex);
      callbacks.noteAttribute(code, 'tabindex');
    };
    const release = releaseCodeFocus;
    code.tabIndex = -1;
    callbacks.noteAttribute(code, 'tabindex');
    code.addEventListener('blur', release, { once: true });
    code.focus({ preventScroll: true });
    if (document.activeElement !== code || !owns()) {
      if (releaseCodeFocus === release) release();
      return false;
    }
    return true;
  }

  function patchCode(splice, previous, caret, viewport) {
    if (!previous || !splice || !mapping || mapping.source === session.source ||
        !['paragraph', 'code'].includes(previous.type)) return false;
    const { from, to } = previous;
    if (splice.from < from || splice.to > to) return false;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const delta = session.source.length - mapping.source.length;
    const next = blocks.get(from);
    if (next?.type !== 'code' || next.to !== to + delta || (!viewport && !next.node?.type.spec.code)) return false;
    const updates = bindingUpdates(blocks, from, to, delta, true);
    if (!updates) return false;
    const start = next.position + 1;
    const anchor = caret ? caret.anchor : session.state.selection.anchor - start;
    const head = caret ? caret.head : session.state.selection.head - start;
    const length = caret?.renderedText?.length ?? next.node.content.size;
    if (anchor < 0 || head < 0 || anchor > length || head > length) return false;
    const projected = callbacks.patchCode(owner, mapping, previous, next, session.source, viewport?.code);
    if (!projected) return false;
    mapping = projected.projection;
    for (const [element, host] of hosts) if (host.block.from === from) hosts.delete(element);
    rebaseBindings(updates);
    const host = next.node && addCodeHost(projected.body, next);
    if (viewport) {
      restoreCodeCaret({ ...caret, owner, source: session.source }, viewport, viewport.after);
      return true;
    }
    if (!place(host, anchor, head)) return false;
    revealCaret();
    return true;
  }

  function patchEmptyListConversion(splice, range) {
    if(!mapping||!splice||mapping.source===session.source)return false;
    const patched=callbacks.patchContextHistory(mapping.source,session.source,mapping);
    if(!patched||!surface.patchContextHistory(session.source,patched.projection,patched.from,patched.to,patched.end))return false;
    const target=patched.projection.blocks.find(block=>block.type==='list'&&block.body.tagName==='OL'&&!block.body.textContent.trim()&&
      block.from>=splice.from&&block.from<=splice.from+splice.insert.length);
    const element=target?.body.querySelector('[data-wysiwyg-list-host]')??target?.body.querySelector('li');
    if(!element)return false;
    element.focus({preventScroll:true});document.getSelection().collapse(element.firstChild??element,0);
    return true;
  }

  function patchProseRange(splice, { from, to, inlineCode = false, flatList = false, listGap = false,
    listConversion = false }, history = false) {
    const continuation = flatList && !listConversion && !listGap && splice?.from === splice?.to &&
      splice.from >= to && /^(?:\r\n|\r|\n)$/.test(mapping?.source.slice(to, splice.from) ?? '') &&
      /^(?:[-+*]|\d{1,9}[.)])(?:\r\n|\r|\n|$)/.test(splice.insert);
    if (!splice || splice.from < from || (splice.to > to && !continuation) || !mapping ||
        mapping.source === session.source) return false;
    const delta = session.source.length - mapping.source.length;
    const blocks = session.renderedBlocks();
    const next = flatList && !listConversion && !listGap ?
      blocks.filter(block => block.from === from && block.to === to + delta) :
      blocks.filter(block => block.from >= from && block.from < to + delta);
    if (next[0]?.from !== from || next.at(-1)?.to !== to + delta ||
        next.some(block => !block.node || !['paragraph', 'list'].includes(block.type))) return false;
    const updates = bindingUpdates(new Map(blocks.map(block => [block.from, block])), from, to, delta, true);
    if (!updates) return false;
    const stage = callbacks.stageProseRange(owner, mapping, from, to, next, session.source, inlineCode, flatList, history,
      listGap);
    if (!stage) return false;

    const pending = [];
    for (const [i, block] of next.entries()) {
      const { node, position } = block;
      const body = stage.bodies[i];
      if (block.type === 'paragraph') {
        pending.push({ element: body, position: position + 1, node, block, item: null });
      } else {
        if (node.childCount !== body.children.length || body.tagName !==
            (node.type.name === 'ordered_list' ? 'OL' : 'UL') ||
            (body.tagName === 'OL' && body.start !== node.attrs.order)) return false;
        node.forEach((item, offset, index) => {
          pending.push({ element: body.children[index], position: position + offset + 3,
            node: item.firstChild, block, item: index });
        });
      }
    }
    if (pending.some(host => host.element.tagName !== (host.item === null ? 'P' : 'LI') ||
        !matchesProse(host.element, host.node))) return false;
    const { anchor, head } = session.state.selection;
    const at = pos => pending.find(host => host.position <= pos && pos <= host.position + host.node.content.size);
    const start = at(anchor), end = at(head);
    const a = start && pointAt(start.element, anchor - start.position);
    const b = end && pointAt(end.element, head - end.position);
    if (!history && (!a || !b)) return false;

    const scrollTop = scroller.scrollTop, scrollLeft = scroller.scrollLeft;
    const projected = stage.apply();
    if (!projected) return false;
    mapping = projected;
    if (listGap !== false) clearGap();
    for (const [element, host] of hosts) if (host.block.from >= from && host.block.to <= to) hosts.delete(element);
    rebaseBindings(updates);
    for (const host of pending) {
      host.text = host.node.textContent;
      hosts.set(host.element, host);
      host.element.contentEditable = 'true';
      callbacks.noteAttribute(host.element, 'contenteditable');
    }
    active = history ? (active && hosts.get(active.element)) : start;
    dragStart = contextTarget = null;
    selectImage(null);
    blockedImage = false;
    if (!history) {
      end.element.focus({ preventScroll: true });
      document.getSelection().setBaseAndExtent(...a, ...b);
    }
    scroller.scrollTop = scrollTop;
    scroller.scrollLeft = scrollLeft;
    if (flatList && !history) revealCaret(end.element, end.element);
    return true;
  }

  function patchHeadingMarks(splice, host) {
    const { from, to } = host.block, source = session.source;
    if (!splice || splice.from < from || splice.to > to || !mapping || mapping.source === source) return false;
    const delta = source.length - mapping.source.length;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = blocks.get(from);
    if (next?.type !== 'heading' || next.to !== to + delta || !next.node?.sameMarkup(host.node) ||
        next.node.textContent !== host.text || !matchesProse(host.element, host.node)) return false;
    const { anchor, head } = session.state.selection, position = next.position + 1;
    const offsets = [anchor - position, head - position];
    if (offsets.some(offset => offset < 0 || offset > next.node.content.size)) return false;
    const updates = bindingUpdates(blocks, from, to, delta, true);
    if (!updates) return false;
    const stage = callbacks.stageHeadingMarks(owner, mapping, host.element, next, source);
    if (!stage || !matchesProse(stage.body, next.node)) return false;
    const projected = stage.apply();
    if (!projected) return false;
    mapping = projected;
    rebaseBindings(updates);
    Object.assign(host, { block: next, node: next.node, position });
    return true;
  }

  function patchImage(splice, { image, host, viewportMutation }, caret) {
    const { from, to } = host.block;
    const source = session.source;
    if (!splice || splice.from !== from || splice.to !== to || !mapping || mapping.source === source ||
        imageHosts.get(image) !== host) return false;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const next = splice.insert ? blocks.get(from) : null;
    const delta = source.length - mapping.source.length;
    if (splice.insert && (next?.kind !== 'Image' || next.from !== caret.imageAt || next.to !== to + delta)) return false;
    const updates = bindingUpdates(blocks, from, to, delta, true);
    if (!updates) return false;
    const focus = document.activeElement;
    const projected = callbacks.patchImage(owner, mapping, from, to, image, next, source);
    if (!projected) return false;
    mapping = projected.projection;
    if (activeImage === image) selectImage(null);
    imageHosts.delete(image);
    rebaseBindings(updates);
    active = dragStart = contextTarget = null;
    blockedImage = false;
    if (projected.image) addImageHost(projected.image, next);
    restoreCaret({ ...caret, owner, source, focus, preventGapScroll: true });
    restoreImageViewport(owner, source, caret, viewportMutation.anchor, viewportMutation.after);
    return true;
  }

  function patchImageInsert(splice, viewportMutation, caret) {
    const source = session.source;
    if (!mapping || !splice?.insert || splice.from !== splice.to || mapping.source === source) return false;
    const blocks = session.renderedBlocks();
    const index = blocks.findIndex(block => block.from === caret.imageAt && block.kind === 'Image');
    if (index < 0) return false;
    const next = blocks[index], delta = splice.insert.length;
    const updates = bindingUpdates(new Map(blocks.map(block => [block.from, block])), splice.from, splice.to, delta);
    if (!updates) return false;
    const focus = document.activeElement;
    const projected = callbacks.patchImageInsert(owner, mapping, splice, next, source,
      blocks[index - 1], blocks[index + 1], gap?.at === splice.from ? gap.element : null);
    if (!projected) return false;
    mapping = projected.projection;
    clearGap();
    rebaseBindings(updates);
    active = dragStart = contextTarget = null;
    blockedImage = false;
    addImageHost(projected.image, next);
    restoreCaret({ ...caret, owner, source, focus });
    restoreImageViewport(owner, source, caret, viewportMutation.anchor, viewportMutation.after);
    return true;
  }

  function presentResult(result, caret, codeApply, proseRange, imageEdit) {
    if (result.status === 'rejected') notify(result.reason);
    else if (result.status === 'changed') {
      status.dataset.validation = session.validation;
      notify('');
      if (imageEdit) {
        const patched = imageEdit.image ? patchImage(result.splice, imageEdit, caret) :
          patchImageInsert(result.splice, imageEdit.viewportMutation, caret);
        if (!patched) {
          redraw({ ...caret, preventGapScroll: true }, imageEdit.viewportMutation);
        }
      } else if (codeApply) {
        const { previous, viewport } = codeApply;
        if (!patchCode(result.splice, previous, caret, viewport)) redraw({ ...caret, reveal: true }, viewport);
      } else if (proseRange) {
        const patched = proseRange.listConversion && proseRange.emptyList ?
          patchEmptyListConversion(result.splice, proseRange) : proseRange.headingHost ?
          session.validation === 'local' && patchHeadingMarks(result.splice, proseRange.headingHost) :
          (!proseRange.flatList || session.validation === 'local' || proseRange.listConversion ||
            proseRange.trustedListSplit || proseRange.trustedListText) &&
          patchProseRange(result.splice, proseRange);
        if (!patched) redraw(caret);
      } else if (caret || session.validation !== 'local' || !result.splice || !patchPlainText(result.splice)) redraw(caret);
    }
    return result;
  }

  function nextBoundary(after) {
    return session.renderedBlocks().find(block => block.from >= after)?.from ?? session.source.length;
  }

  function topBody(entry) {
    const root = entry.body;
    const wrapper = root.closest('.table-container,.mermaid-container');
    return wrapper && viewer.contains(wrapper) ? wrapper : root;
  }

  function openGap(at, interior = null, reuseGap = false, preventScroll = false, slot = null, lineCaret = null,
    { listGapHistory = false, bulletExit = false, listExit = false, mappedGap = null } = {}) {
    if (!current() || composing) return;
    const projection = mapping;
    const next = projection.blocks.find(entry => entry.from >= at);
    const last = projection.blocks.at(-1);
    clearGap();
    if (slot && (mapping !== projection || !current() || composing)) return;
    const element = document.createElement('p');
    element.contentEditable = 'true';
    element.className = 'wysiwyg-gap';
    element.ariaLabel = 'New paragraph';
    for (let i = 0; i < (lineCaret?.lines?.length ?? 1); i++) element.append(document.createElement('br'));
    const hadItemClass = interior?.element.hasAttribute('class');
    if (interior) {
      interior.element.after(element);
      interior.element.classList.add('wysiwyg-list-gap-item');
    } else if (slot && viewer.contains(slot.parent) && (slot.reference?.parentElement === slot.parent || slot.append)) {
      // A mounted Mermaid Delete owns the slot *before* the next fence's leading pad.
      slot.parent.insertBefore(element, slot.reference ?? null);
    } else if (next) topBody(next).before(element);
    else if (last) topBody(last).after(element);
    else viewer.append(element);
    callbacks.expandAncestors(element);
    selectImage(null);
    blockedImage = false;
    const stop = lineCaret?.stop ?? 0;
    gap = { at, element, interior, hadItemClass, reuseGap, lines: lineCaret?.lines, stop, history: !!lineCaret,
      listGapHistory, bulletExit, listExit, mappedGap };
    gapRevision++;
    active = contextTarget = null;
    element.focus({ preventScroll });
    document.getSelection().collapse(element, stop);
  }

  function extendGap() {
    const target = gap, stop = gapStop(document.getSelection());
    // A gap over a middle list item still owns that marker, not a root separator.
    if (stop == null || target.interior) return;
    const wasInHistory = target.history;
    target.history = true;
    const result = session.insertBlankLines(target.at, target.lines ? 1 : 2, target.reuseGap);
    if (result.status !== 'changed') {
      target.history = wasInHistory;
      notify(result.reason);
      return;
    }
    const tail = target.lines?.at(-1);
    const added = tail === result.lines[0] ? [target.at + result.splice.insert.length] : result.lines;
    const lines = [...(target.lines ?? []), ...added];
    const caret = { gapAt: target.at + result.splice.insert.length, reuseGap: target.reuseGap,
      lineCaret: { lines, stop: stop + 1 } };
    if (patchGapLines(result.splice, session.source, caret, target)) return;
    presentResult(result, caret);
  }

  function patchGapLines(splice, source, caret, target = gap) {
    if (window.qaGapPatchTrace) window.qaGapPatchTrace.surface = { gap:!!target, same:target===gap, mapping:!!mapping, session:!!session, connected:target?.element.isConnected, focus:target?.element===document.activeElement, caret:!!caret?.lineCaret };
    if (!target || target !== gap || !mapping || !session || !viewer.contains(target.element) ||
        target.element !== document.activeElement || !caret?.lineCaret) return false;
    const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
    const delta = source.length - mapping.source.length;
    const updates = bindingUpdates(blocks, splice.from, splice.to, delta);
    if (window.qaGapPatchTrace) window.qaGapPatchTrace.updates = !!updates;
    if (!updates) return false;
    const projection = callbacks.patchGapLines(owner, mapping, splice, source, target.element);
    if (window.qaGapPatchTrace) window.qaGapPatchTrace.projection = !!projection;
    if (!projection) return false;
    mapping = projection;
    rebaseBindings(updates);
    const count = caret.lineCaret.lines?.length ?? 1;
    while (target.element.childNodes.length < count) target.element.append(document.createElement('br'));
    while (target.element.childNodes.length > count) target.element.lastChild.remove();
    target.at = caret.gapAt;
    target.reuseGap = caret.reuseGap;
    target.lines = caret.lineCaret.lines;
    target.stop = caret.lineCaret.stop;
    target.history = true;
    gapRevision++;
    placeGapCaret(target.stop);
    status.dataset.validation = session.validation;
    notify('');
    return true;
  }

  function patchGapParagraph(target, projection, edit, sequence, splice, block, blocks, text) {
    const isolated = !target.reuseGap && edit.validation === 'local';
    if ((!target.reuseGap && !isolated) || target.interior || !projection || splice?.from !== target.at ||
        splice.from !== splice.to || block.kind !== 'writable' || block.type !== 'paragraph' ||
        block.node.childCount !== 1 || !block.node.firstChild.isText || block.node.firstChild.marks.length ||
        block.node.textContent !== text) return false;
    const source = edit.source, element = target.element;
    const index = blocks.indexOf(block);
    const updates = bindingUpdates(new Map(blocks.map(item => [item.from, item])), splice.from, splice.to,
      splice.insert.length);
    if (!updates) return false;
    const mounted = [...hosts], images = [...imageHosts];
    const unchanged = (bindings, snapshot) => bindings.size === snapshot.length &&
      snapshot.every(([node, binding]) => bindings.get(node) === binding && viewer.contains(node));
    const caret = block.position + 1 + text.length;
    const live = () => {
      const selection = document.getSelection();
      return !shell.hidden && !composing && owner === sequence && session === edit && edit.source === source &&
        edit.state.selection.anchor === caret && edit.state.selection.head === caret && mapping === projection &&
        gap === target && element === document.activeElement && document.hasFocus() &&
        selection?.isCollapsed && selection.anchorNode === element && selection.anchorOffset === 0 &&
        viewer.contains(element) && element.isContentEditable && element.childNodes.length === 1 &&
        element.firstChild.tagName === 'BR' && unchanged(hosts, mounted) && unchanged(imageHosts, images);
    };
    if (!live()) return false;
    const projected = callbacks.patchGapParagraph(sequence, projection, splice, block, source,
      blocks[index - 1], blocks[index + 1], element, live, isolated);
    if (!projected) return false;
    mapping = projected.projection;
    clearGap();
    rebaseBindings(updates);
    place(addHost(projected.body, block.position + 1, block.node, block), text.length);
    return true;
  }

  function reopenMermaidGap(splice, { block, element }) {
    if (!mapping || mapping.source === session.source || document.activeElement !== element) return false;
    const projection = mapping, edit = session, sequence = owner;
    const apply = callbacks.stageMermaidParagraphRemoval(sequence, projection, splice, block, edit.source, element);
    if (!apply) return false;
    const blocks = new Map(session.renderedBlocks().map(entry => [entry.from, entry]));
    const delta = session.source.length - mapping.source.length;
    const updates = bindingUpdates(blocks, splice.from, splice.to, delta, true);
    if (!updates) return false;
    const patched = apply();
    if (!patched || mapping !== projection || session !== edit || owner !== sequence) return false;
    mapping = patched.projection;
    hosts.delete(element);
    rebaseBindings(updates);
    openGap(block.from, null, true, true, patched.gapSlot);
    const selection = document.getSelection();
    return !!gap && document.activeElement === gap.element && selection.isCollapsed &&
      selection.focusNode === gap.element && selection.focusOffset === 0;
  }

  function useGap(text) {
    const target = gap, projection = mapping, edit = session, sequence = owner;
    const stop = target.lines && gapStop(document.getSelection());
    if (target.lines && stop == null) return;
    const inHistory = target.listGapHistory;
    if (target.interior) target.listGapTyping = target.listGapHistory = true;
    const result = target.mappedGap ? edit.insertMappedGap(target.mappedGap, text) :
      target.interior ? edit.replaceEmptyListItem(target.at, target.interior.item, text) :
      edit.insertParagraph(target.lines?.[stop] ?? target.at, text, !!target.lines || target.reuseGap);
    if (session !== edit || owner !== sequence) return;
    if (result.status === 'changed') {
      notify('');
      if (result.listGap) {
        listGapDrafts = [...listGapDrafts, result.listGap];
        listGapDraftSource = edit.source;
        status.dataset.validation = edit.validation;
        if (result.from != null && patchProseRange(result.splice, { from: result.from, to: result.to, flatList: true,
          listGap: target.element })) return;
      } else {
        const blocks = edit.renderedBlocks();
        const block = blocks.find(block => block.from === result.paragraphStart);
        const { state } = edit;
        edit.submit(state.tr.setSelection(TextSelection.create(state.doc, block.position + 1 + text.length)));
        if (patchGapParagraph(target, projection, edit, sequence, result.splice, block, blocks, text)) return;
      }
      if (session !== edit || owner !== sequence) return;
      clearGap();
      if (target.mappedGap) {
        const paragraph = edit.renderedBlocks().find(block => block.from === result.paragraphStart);
        if (paragraph) redraw({ from: paragraph.from, item: null, anchor: text.length, head: text.length });
        else redraw();
        return;
      }
      redraw();
    } else {
      target.listGapTyping = false;
      target.listGapHistory = inHistory;
      notify(result.reason);
    }
  }

  function exitList(host) {
    const selection = session.state.selection;
    if (!selection.empty || selection.$from.parentOffset !== 0 || host.node.textContent ||
        host.block.type !== 'list' || host.item === null) return false;
    if (host.item < host.block.node.childCount - 1) {
      // The list remains one Markdown block until there is text between its
      // two halves. Do not write an invented separator for a caret.
      openGap(host.block.from, host);
      return true;
    }
    const bulletExit = host.block.node.type === schema.nodes.bullet_list;
    if (host.block.node.childCount === 1) {
      const result = session.removeSoleEmptyList(host.block.from);
      if (result.status === 'changed') {
        notify('');
        redraw({ gapAfter: host.block.from, bulletExit });
      } else notify(result.reason);
    } else {
      removeEmptyListTail(session.state, tr => {
        const result = session.submit(tr);
        if (result.status === 'changed') {
          const block = session.renderedBlocks().find(block => block.from === host.block.from);
          notify('');
          redraw({ gapAfter: block.to, bulletExit });
        } else notify(result.reason);
      });
    }
    return true;
  }

  function run(action, inputHost = null, stylePicker = null, trustedEnter = false) {
    if (composing || shell.hidden) return;
    if (['advanced', 'done', 'save', 'undo', 'redo'].includes(action)) {
      if (action === 'undo' || action === 'redo') {
        if (fieldDialog.hasChangedDraft()) return;
        // Redo must capture an atom insertion's restored gap for the next Undo.
        if (!gap?.history && !gap?.listGapHistory) clearGap();
      }
      callbacks[action]();
      return;
    }
    if (!current()) return;
    const mapped = mappedSelection();
    const selection = document.getSelection();
    if (listTextHosts.has(document.activeElement) || mapped ||
        mappedPoint(selection.anchorNode, selection.anchorOffset) || mappedPoint(selection.focusNode, selection.focusOffset)) {
      if (mapped && (action === 'bullet' || action === 'ordered')) {
        const host = mappedPoint(selection.anchorNode, selection.anchorOffset);
        const location = host && listTextLocation(host.block.listText, host.run);
        if(host?.block.node && action==='ordered' && location?.item.parts.every(part=>!part.text&&!part.label)) {
          const ordinary=unwrapOrdinaryList(host);
          if(ordinary){place(ordinary,0);run(action,ordinary,null,true);return;}
        }
        if (location?.item.parts.every(part => !part.text && !part.label) &&
            location.plan.ordered === (action === 'ordered')) {
          const result = session.removeMappedEmptyItem(mapped.from, host.run);
          if (result.status === 'changed') {
            const previous = location.plan.items[location.index - 1]?.parts.find(part => part.text)?.text;
            const showMappedGap = () => {
              const root = mapping.blocks.find(block => block.from === mapped.from)?.body;
              const row = previous && [...root?.querySelectorAll('li') ?? []].find(item =>
                [...item.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.data === previous ||
                  child.matches?.('[data-wysiwyg-list-host]') && child.textContent === previous));
              const slot = row && { parent: row.parentElement, reference: row.nextElementSibling, append: !row.nextElementSibling };
              openGap(result.gapAfter, null, false, false, slot, null, { mappedGap: result.gapAfter });
            };
            if (patchMappedListSplit(host, result)) {
              if (result.gapAfter != null) showMappedGap();
              return;
            }
            presentResult(result, result.caret);
            if (result.gapAfter == null) return;
            const source = session.source, sequence = owner;
            const waitMappedGap = () => {
              if (owner !== sequence || session.source !== source || shell.hidden) return;
              if (retired) return;
              if (mapping?.source !== source) {
                if (++attempts > 300) { stop(); notify('The list gap could not be restored. Use Advanced.'); return; }
                setTimeout(waitMappedGap, 10); return;
              }
              stop();
              showMappedGap();
            };
            let retired = false, attempts = 0;
            const stop = watchCaretNavigation(() => { retired = true; }, true);
            waitMappedGap();
            return;
          }
          notify(result.reason);
          return;
        }
        const result = session.toggleMappedList(mapped.from, { run: mapped.listTextRun, offset: mapped.anchor },
          { run: mapped.endListTextRun ?? mapped.listTextRun, offset: mapped.head }, action === 'ordered');
        if (result.status === 'changed' && patchMappedListToggle(mapped, result)) return;
        presentResult(result, result.caret);
        return;
      }
      notify('Use Advanced to change the structure or formatting of this list.');
      return;
    }
    const tableSelection = selectedTableCell();
    const cellCommand = cellCommands.get(action);
    if (tableSelection && (cellCommand || cellInsertions.has(action) || stylePicker)) {
      const control = stylePicker && action !== 'paragraph' ? 'heading' : action;
      const reason = tableActionReason(control, tableSelection);
      if (reason) {
        notifyAction(cellCommand ?? control, reason);
        return;
      }
    }
    if (tableSelection && cellCommand) {
      const { cell, selection, range } = tableSelection;
      // Marks preserve BR boundaries. Lists can replace them with item boundaries.
      const countBreaks = action !== 'bullet' && action !== 'ordered' && !!cell.querySelector('br');
      const start = domTextOffset(cell, range.startContainer, range.startOffset, countBreaks);
      const end = domTextOffset(cell, range.endContainer, range.endOffset, countBreaks);
      const forward = selection.anchorNode === range.startContainer && selection.anchorOffset === range.startOffset;
      const result = callbacks.formatTableCell(owner, session.source, cell, range, cellCommand);
      if (result.reason) notify(result.reason);
      else {
        if (result.selection) {
          const { first, last } = result.selection;
          const [a, b] = forward ? [first, last] : [last, first];
          selection.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
        } else if (result.projected && start != null && end != null && viewer.contains(cell)) {
          // A selection that now starts inside a list must not include the line
          // break between preceding cell text and the newly created list.
          const a = pointAt(cell, start, true, countBreaks), b = pointAt(cell, end, false, countBreaks);
          if (a && b) selection.setBaseAndExtent(...(forward ? a : b), ...(forward ? b : a));
        }
        notify('');
      }
      syncTableToolbar();
      return;
    }
    const points = selectionPoints();
    if (action === 'Image') {
      openImageFields(points);
      return;
    }
    if (action === 'code') {
      const sameHost = points && points.start === points.end;
      const selection = document.getSelection();
      if (!selection.isCollapsed) {
        const fence = node => (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('pre > code');
        const first = fence(selection.anchorNode), last = fence(selection.focusNode);
        if (first || last) {
          const entry = first && first === last && mapping.blocks.find(block =>
            block.type === 'code' && block.body === first.parentElement);
          const block = entry && session.renderedBlocks().find(block => block.from === entry.from && block.to === entry.to);
          const target = block && session.codeTarget(block);
          if (target) openCodeLanguage(points, block, target);
          else notifyAction('codeBlock', first !== last ? 'blockSelection' :
            viewer.contains(first) ? 'readOnlyBlock' : 'missingTarget');
          return;
        }
      }
      const context = selection.isCollapsed ? contextTarget : null;
      const selectedBlock = context ?? (sameHost ? points.start.block : null);
      const target = selectedBlock && session.codeTarget(selectedBlock);
      if (target) openCodeLanguage(points, selectedBlock, target);
      else if (!context && sameHost) {
        const { start, anchor, head } = points;
        const fullBlock = start.item === null && Math.min(anchor, head) === 0 &&
          Math.max(anchor, head) === start.node.content.size;
        if (anchor === head || fullBlock) {
          if (writableRange(points)) openCodeLanguage(points);
          else notifyAction('code', 'proseProtected');
        } else {
          const { from, to } = start.block;
          const result = session.toggleInlineCode(start.position + anchor, start.position + head, { composing });
          presentResult(formatResult(result, 'code'), undefined, undefined, { from, to, inlineCode: true });
        }
      } else if (context?.type === 'code') notifyAction('codeBlock', 'readOnlyBlock');
      else notifyAction('code', !selection.rangeCount ? 'noLocation' :
        !points && viewer.contains(selection.focusNode) ? 'proseProtected' : 'selection');
      return;
    }
    if (points && (points.start !== points.end || ['bullet', 'ordered'].includes(action) &&
        points.start.item !== null && points.start.node.content.size)) {
      const command = commands.get(action);
      if (command && action !== 'enter') {
        if (submitRange(points, command, projectsProse(action), cellCommand)?.status === 'unchanged' &&
            ['bullet', 'ordered'].includes(action)) {
          notifyAction(cellCommand, 'selection');
        }
      } else if (isContextualInsertion(action)) notifyAction(action, 'insertTarget');
      else notify('Select a single edit location.');
      return;
    }
    const host = readSelection(inputHost, points);
    if (host?.block.type === 'list' && host.item !== null && !host.node.textContent &&
        ((action === 'bullet' && host.block.node.type === schema.nodes.bullet_list) ||
          (action === 'ordered' && host.block.node.type === schema.nodes.ordered_list))) {
      if (exitList(host)) return;
    }
    if (isContextualInsertion(action)) {
      const emptyBlock = contextualGap(action);
      if (emptyBlock) {
        callbacks.contextual(action, owner, session.source, emptyBlock);
        return;
      }
      const range = contextTarget ?? host?.block;
      if (range?.kind === action || range?.kind === 'writable') callbacks.contextual(action, owner, session.source, range);
      else {
        const selection = document.getSelection();
        notifyAction(action, !selection.rangeCount ? 'noLocation' :
          !gap && !range && selection.isCollapsed && viewer.contains(selection.focusNode) ?
            'insertNonEditable' : 'insertTarget');
      }
      return;
    }
    if (action === 'paragraph' && (contextTarget || !host || host.block.type === 'list' || host.node.type.spec.code)) {
      const after = contextTarget?.to ?? host?.block.to;
      const at = after != null ? nextBoundary(after) : session.renderedBlocks()[0]?.from ?? session.source.length;
      if (contextTarget?.kind === 'Table' && stylePicker) {
        const target = contextTarget, projection = mapping;
        let retired = false;
        const stopWatching = watchCaretNavigation(() => { retired = true; }, true);
        // The picker takes focus back after change, which would close a gap opened synchronously.
        setTimeout(() => {
          stopWatching();
          if (!retired && current() && mapping === projection && contextTarget === target &&
              document.hasFocus() && stylePicker.contains(document.activeElement)) openGap(at);
        }, 0);
      } else openGap(at);
      return;
    }
    if (!host) {
      // Enter already removed the tail marker; an owned plain Gap has no bullet to toggle.
      if (action === 'bullet' && gap?.bulletExit && document.activeElement === gap.element &&
          document.hasFocus() && viewer.contains(gap.element) && gap.element.isContentEditable &&
          !gap.element.textContent && hasGapCaret(document.getSelection())) {
        notify('');
        return;
      }
      if (action === 'enter' && contextTarget) openGap(nextBoundary(contextTarget.to));
      else if (cellCommand) {
        const selection = document.getSelection();
        notifyAction(cellCommand, !selection.rangeCount ? 'noLocation' :
          viewer.contains(selection.focusNode) ? 'proseProtected' : 'selection');
      }
      return;
    }
    const { state } = session;
    if ((action === 'enter' || action === 'bullet' && host.block.node?.type === schema.nodes.bullet_list ||
        action === 'ordered' && host.block.node?.type === schema.nodes.ordered_list) && exitList(host)) return;
    if (action === 'enter' && host.block.type !== 'list' && !host.node.type.spec.code && state.selection.empty) {
      if (!state.selection.$from.parentOffset) { openGap(host.block.from); return; }
      if (state.selection.$from.parentOffset === host.node.content.size) {
        openGap(nextBoundary(host.block.to));
        return;
      }
    }
    const style = action === 'paragraph' ? 'paragraph' : /^h[1-6]$/.test(action) ? 'heading' : null;
    const retainStyleAnchor = style && ['paragraph', 'heading'].includes(host.block.type);
    const { $from, $to, empty } = state.selection;
    const headingMarks = !gap && host.block.type === 'heading' && (action === 'strong' || action === 'em') &&
      !empty && ($from.parentOffset !== 0 || $to.parentOffset !== host.node.content.size);
    const trustedSplit = trustedEnter && !gap && empty && document.getSelection().isCollapsed &&
      host.element === document.activeElement && (host.block.type === 'paragraph' || host.block.type === 'list');
    const proseRange = headingMarks ? { headingHost: host } :
      !gap && host.block.type === 'paragraph' && (projectsProse(action) || trustedSplit) ? host.block :
      !gap && action === 'enter' && host.block.type === 'list' ? { ...host.block, flatList: true, trustedListSplit: trustedSplit } :
      !gap && action === 'ordered' && host.block.type === 'list' && !host.node.textContent ?
        { ...host.block, listConversion: true, emptyList: true } : null;
    if (!commands.get(action)?.(state, tr => retainStyleAnchor ? submitStyle(tr, host, style, stylePicker) :
      submit(tr, undefined, proseRange, cellCommand, trustedSplit))) {
      if (multilineConversionRefused(action, state)) notify('Use Advanced to convert multiline code without losing line breaks.');
      else if (cellCommand) notifyAction(cellCommand, 'selection');
      else notify('This command does not apply to the current selection.');
    } else if (!retainStyleAnchor && active && viewer.contains(active.element)) {
      const { anchor, head } = session.state.selection;
      if (anchor >= active.position && head >= active.position) place(active, anchor - active.position, head - active.position);
    }
  }

  function openReadOnlyCodeLanguage(language) {
    const supported = callbacks.codeLanguages.includes(language.toLowerCase());
    fieldDialog.open('Code block language', [{ name: 'language',
      label: supported ? 'Use Advanced to change this fence' : 'Generic/unsupported language',
      value: language, readOnly: true }]);
  }

  function selectedTableCell() {
    if (composing) return null;
    const selection = document.getSelection();
    if (selection.rangeCount !== 1) return null;
    const range = selection.getRangeAt(0);
    const cellAt = node => {
      const cell = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('td,th');
      return viewer.contains(cell) ? cell : null;
    };
    const a = cellAt(selection.anchorNode), b = cellAt(selection.focusNode);
    if (!a && !b) {
      // A row-relative selection has structural endpoints, not cell text.
      const node = range.commonAncestorContainer;
      const table = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest('table');
      if (!table || !viewer.contains(table)) return null;
    }
    // Click and history-caret capture also ask about non-table selections.
    if (!current()) return null;
    const cell = a === b ? a : null;
    return { cell, selection, range };
  }

  function tableActionReason(action, { cell, range }) {
    if ((action === 'Table' || action === 'Image' || action === 'style' || action === 'paragraph') &&
        cell && range.collapsed && contextTarget?.kind === 'Table' &&
        mapping.blocks.some(block => block.body === cell.closest('table') &&
          block.from === contextTarget.from && block.to === contextTarget.to)) return '';
    if (action === 'Table' && cell && range.collapsed && tableInput === cell) return '';
    if (cellInsertions.has(action) || action === 'paragraph' || action === 'heading') {
      return action === 'Table' ? (cell ? 'cellCaret' : 'tableRange') : 'inTable';
    }
    if (!cell) return 'multiCell';
    if (cell.querySelector('pre')) return 'fencedCell';
    if (action === 'bullet' || action === 'ordered') {
      return range.collapsed && !callbacks.cellListState(cell, range) && cell.textContent.trim() ? 'cellSelection' : '';
    }
    if (range.collapsed || (action === 'code' && !range.toString().trim())) {
      return 'cellSelection';
    }
    return '';
  }

  const tableControls = new Map();
  const keyboardTables = new Map();
  const visualTables = new Set();
  let tableInput;
  function markVisualTable(table) {
    if (table.tagName !== 'TABLE' || visualTables.has(table)) return;
    visualTables.add(table);
    table.setAttribute('data-wysiwyg-table', '');
    callbacks.noteAttribute(table, 'data-wysiwyg-table');
  }
  function unmarkVisualTable(table) {
    if (!visualTables.delete(table)) return;
    table.removeAttribute('data-wysiwyg-table');
    callbacks.noteAttribute(table, 'data-wysiwyg-table');
  }
  function pruneVisualTables() {
    for (const table of visualTables) if (!viewer.contains(table)) unmarkVisualTable(table);
  }
  function addKeyboardTable(table) {
    if (keyboardTables.has(table)) return;
    const cell = table.querySelector('th,td');
    if (!cell || !isTableInput(cell)) return;
    keyboardTables.set(table, { cell, tabIndex: cell.getAttribute('tabindex') });
    cell.tabIndex = 0;
    callbacks.noteAttribute(cell, 'tabindex');
  }
  function retireKeyboardTable(table) {
    const { cell, tabIndex } = keyboardTables.get(table);
    keyboardTables.delete(table);
    if (tabIndex === null) cell.removeAttribute('tabindex');
    else cell.setAttribute('tabindex', tabIndex);
    callbacks.noteAttribute(cell, 'tabindex');
  }
  function isTableInput(cell) {
    return cell && !cell.querySelector('pre') &&
      mapping.blocks.some(block => block.type === 'table' && block.body === cell.closest('table'));
  }
  function focusTableInput(cell) {
    if (tableInput !== cell) {
      if (tableInput) {
        tableInput.removeAttribute('contenteditable');
        callbacks.noteAttribute(tableInput, 'contenteditable');
      }
      tableInput = cell;
      if (cell) {
        cell.contentEditable = 'true';
        callbacks.noteAttribute(cell, 'contenteditable');
      }
    }
  }

  function submitTableInput(type, data) {
    const target = selectedTableCell();
    if (!tableInput || target?.cell !== tableInput || document.activeElement !== tableInput) return false;
    const { cell, range, selection } = target;
    const node = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
    if (type !== 'insertParagraph' || node?.closest('li')) {
      const result = callbacks.formatTableCell(owner, session.source, cell, range, undefined, { type, data });
      if (result.reason) notify('This edit cannot be applied safely in the rendered table. Use Edit Table or Advanced.');
      else if (result.projected && current() && tableInput === cell && viewer.contains(cell)) {
        const { path, offset } = result.caret;
        const node = path.reduce((parent, index) => parent?.childNodes[index], cell);
        if (node) selection.collapse(node, offset);
        syncTableToolbar();
      }
    }
    return true;
  }

  function syncTableToolbar() {
    const selected = selectedTableCell();
    const textSelectionAllowed = !selected && current();
    const points = textSelectionAllowed ? selectionPoints() : null;
    const mapped = textSelectionAllowed && mappedSelection();
    const host = mapped && mappedPoint(document.getSelection().anchorNode, mapped.anchor);
    const location = host && listTextLocation(host.block.listText, host.run);
    const end = location && listTextLocation(host.block.listText, mapped.endListTextRun ?? host.run);
    const listType = location && location.plan === end?.plan ?
      (location.plan.ordered ? schema.nodes.ordered_list : schema.nodes.bullet_list) :
      points && points.start.item !== null && points.start.block.from === points.end.block.from ?
      points.start.block.node.type : null;
    const cellType = selected && callbacks.cellListState(selected.cell, selected.range);
    for (const [action, { element, label }] of tableControls) {
      if (action === 'bullet' || action === 'ordered') {
        const pressed = String(action === 'bullet' ? cellType === 'bullet' || listType === schema.nodes.bullet_list :
          cellType === 'number' || listType === schema.nodes.ordered_list);
        if (element.ariaPressed !== pressed) element.ariaPressed = pressed;
      }
      const reason = selected && tableActionReason(action, selected);
      const message = reason && callbacks.actionMessage(cellCommands.get(action) ?? action, reason);
      const name = selected && action === 'code' ? 'Inline Code' :
        selected && action === 'Table' && !reason ? 'Edit Table' : label;
      if (element.disabled !== !!reason) element.disabled = !!reason;
      if (element.ariaLabel !== name) element.ariaLabel = name;
      if (element.title !== (message || name)) element.title = message || name;
      if (element.ariaDescription !== (message || null)) element.ariaDescription = message || null;
      if (action === 'style') {
        for (const option of element.options) {
          if (/^h[1-6]$/.test(option.value) && option.disabled !== !!selected) option.disabled = !!selected;
        }
      }
    }
  }
  document.addEventListener('selectionchange', syncTableToolbar);
  window.addEventListener('keydown', event => {
    if (!event.isTrusted || event.altKey || !(event.ctrlKey || event.metaKey) ||
        ![document.body, viewer, ...toolbar.querySelectorAll('button')].includes(document.activeElement)) return;
    const action = { b: 'strong', i: 'em' }[event.key.toLowerCase()];
    if (!action || !selectedTableCell()) return;
    event.preventDefault();
    event.stopPropagation();
    run(action);
  }, true);

  function selectImage(image) {
    if (activeImage === image) return;
    if (activeImage) {
      activeImage.removeAttribute('data-wysiwyg-image-selected');
      callbacks.noteAttribute(activeImage, 'data-wysiwyg-image-selected');
    }
    activeImage = image;
    if (image) {
      image.setAttribute('data-wysiwyg-image-selected', '');
      callbacks.noteAttribute(image, 'data-wysiwyg-image-selected');
      contextTarget = imageHosts.get(image).block;
      active = null;
      blockedImage = false;
    }
  }

  function ownsFieldOpening({ session: edit, owner: sequence, source, mapping: projection, documentOwner }) {
    return !composing && session === edit && owner === sequence && session.source === source &&
      mapping === projection && callbacks.isFieldOwnerCurrent(documentOwner) && current();
  }

  function imageGapRestore(opened, openedGapRevision, caret) {
    return (canRestore, latest) => {
      const ownsGap = () => latest() && gapRevision === openedGapRevision && session === opened.session &&
        callbacks.isFieldOwnerCurrent(opened.documentOwner);
      return generation => {
        if (!canRestore() || !ownsGap()) return false;
        if (caret) {
          if (generation == null) openGap(caret.gapAt, null, caret.reuseGap, false, null, caret.lineCaret, caret);
          // The old binding is about to retire; only this repaint may restore the gap.
          else pendingCaret = { ...caret, owner, source: opened.source, focus: document.activeElement,
            repaintGeneration: generation, ownsGap };
        }
        return true;
      };
    };
  }

  function openImageFields(points) {
    if (fieldDialog.dialog.open) return;
    const image = activeImage, host = imageHosts.get(image), target = host && session.imageTarget(host.block);
    if (image && !target || blockedImage) {
      notify('Use Advanced to change an image that is inline or uses unsupported syntax.');
      return;
    }
    if (!target && (gap?.interior || points && points.start !== points.end)) {
      notify('Select a single block or a paragraph gap to insert an image.');
      return;
    }
    const placement = gap ?? (contextTarget || points?.start.block);
    const gapCaret = gap && { gapAt: gap.at, reuseGap: gap.reuseGap, listExit: gap.listExit,
      lineCaret: gap.history ? { lines: gap.lines, stop: gapStop(document.getSelection()) ?? gap.stop } : null };
    const at = gapCaret?.lineCaret?.lines?.[gapCaret.lineCaret.stop] ?? gapCaret?.gapAt ??
      (placement ? nextBoundary(placement.to) : session.renderedBlocks()[0]?.from ?? session.source.length);
    const reuse = !!(gap?.lines || gap?.reuseGap);
    const openedGapRevision = gapRevision;
    const gapOwner = { session, source: session.source, documentOwner: callbacks.captureFieldOwner() };
    const opened = { ...gapOwner, owner, mapping };
    const stillCurrent = () => ownsFieldOpening(opened);
    fieldHistoryCaret = target ? { imageAt: host.block.from } : captureCaret();
    fieldDialog.open(target ? 'Edit image' : 'Insert image', [
      { name: 'path', label: 'HTTPS URL or local path', value: target?.path ?? '',
        description: 'The Markdown file only stores an image link. If you move or share this file without the linked ' +
          'image (at the same relative location), the image may not display. An HTTPS image must remain available at its URL.',
        browse: { pick: callbacks.pickImagePath } },
      { name: 'alt', label: 'Alternative text', value: target?.alt ?? '' },
      { name: 'title', label: 'Title (optional)', value: target?.title ?? '' },
    ], (fields, removing, close) => {
      const viewportMutation = { image: target ? { from: host.block.from, removing } :
        { from: at, inserting: true, gap: gap?.at === at ? gap.element : null }, before: null, after: null };
      const result = close(() => target
        ? session.updateImage(host.block.from, host.block.to, removing ? null : fields, viewportMutation)
        : session.insertImage(at, fields, reuse, viewportMutation));
      if (!result) return 'Could not close the Visual field editor. Try again.';
      if (result.status === 'rejected') return result.reason;
      const caret = result.status === 'changed' && (removing
        ? { gapAt: host.block.from, reuseGap: true }
        : { imageAt: result.imageStart, expandImage: !target && viewportMutation.anchor?.revealImage });
      presentResult(result, caret || undefined, undefined, undefined, { image, host, viewportMutation });
    }, !!target, target ? null : imageGapRestore(gapOwner, openedGapRevision, gapCaret), stillCurrent);
  }

  function openCodeLanguage(points, existing = null, target = null) {
    if (fieldDialog.dialog.open) return;
    const { start, end } = points ?? {};
    if (!existing && start !== end && session.renderedBlocks().some(block => block.type === 'code' &&
      block.from >= Math.min(start.block.from, end.block.from) && block.from <= Math.max(start.block.from, end.block.from))) {
      notifyAction('codeBlock', 'blockSelection');
      return;
    }
    const language = target?.language ?? '';
    const supported = callbacks.codeLanguages;
    if (target && (!target.editable || (language && !supported.includes(language.toLowerCase())))) {
      openReadOnlyCodeLanguage(language);
      return;
    }
    const options = [['', 'Plain text / generic code'], ...supported.map(name => [name, name])];
    if (language && !supported.includes(language)) options.splice(1, 0, [language, language.toLowerCase()]);
    const opened = { session, owner, source: session.source, mapping, documentOwner: callbacks.captureFieldOwner() };
    const stillCurrent = () => ownsFieldOpening(opened);
    const caret = !contextTarget ? captureCaret() : null;
    const element = existing && mapping.blocks.find(entry => entry.from === existing.from && entry.to === existing.to &&
      entry.type === 'code')?.body;
    if (existing && element?.tagName !== 'PRE') {
      notifyAction('codeBlock', 'missingTarget');
      return;
    }
    const code = element?.querySelector(':scope > code');
    const renderedText = code?.textContent;
    const selection = document.getSelection();
    const anchor = code && domTextOffset(code, selection.anchorNode, selection.anchorOffset);
    const head = code && domTextOffset(code, selection.focusNode, selection.focusOffset);
    const returnFocus = code && document.activeElement === code && !hosts.has(code);
    function restoreUnchangedCodeFocus() {
      const owns = () => stillCurrent() && viewer.contains(code);
      if (!returnFocus || !document.hasFocus() || !owns() ||
          !(document.activeElement === document.body || document.activeElement === code ||
            fieldDialog.dialog.contains(document.activeElement) ||
            document.activeElement === toolbar.querySelector('[data-action="code"]')) ||
          !focusReadOnlyCode(code, owns)) return;
      const a = anchor != null && pointAt(code, anchor), b = head != null && pointAt(code, head);
      if (code.textContent === renderedText && a && b) selection.setBaseAndExtent(...a, ...b);
    }
    fieldHistoryCaret = caret;
    fieldDialog.open(existing ? 'Code block language' : 'Create code block',
      [{ name: 'language', label: 'Language', value: language, options }],
      (fields, _removing, close) => {
        const choice = fields.language;
        const command = options.some(([id]) => id === choice) && codeLanguageCommand(choice);
        if (!command) return 'Select a supported language or plain text.';
        if (!existing && !writableRange(points)) return 'This selection can no longer be edited in Visual. Cancel and reopen it.';
        if (existing) {
          const viewport = { code: { element, projection: opened.mapping } };
          const result = close(() => session.updateCodeLanguage(existing.from, existing.to, choice, undefined, viewport));
          if (!result) return 'Could not close the Visual field editor. Try again.';
          if (result.status === 'rejected') return result.reason;
          if (result.status !== 'changed') { restoreUnchangedCodeFocus(); return; }
          const targetCaret = { focus: document.activeElement, renderedText,
            ...(anchor != null && head != null ? { anchor, head } : { anchor: 0, head: 0 }) };
          presentResult(result, targetCaret, { previous: existing, viewport });
        } else {
          const result = close(() => session.submitRange(start.position + points.anchor, end.position + points.head, command,
            callbacks.keepsSpecialBlocks));
          if (!result) return 'Could not close the Visual field editor. Try again.';
          if (result.status === 'rejected') return result.reason;
          presentResult(result, undefined, { previous: start === end ? start.block : null });
        }
      }, false, restoreUnchangedCodeFocus, stillCurrent);
  }

  for (const controls of controlGroups) {
    const group = document.createElement('div');
    group.className = 'wysiwyg-toolbar-group';
    for (const [action, label, glyph] of controls) {
      if (action === 'style') {
        const picker = document.createElement('select');
        picker.dataset.action = action;
        picker.ariaLabel = picker.title = label;
        for (const [value, name] of [['', 'Style'], ['paragraph', 'Text'],
          ...Array.from({ length: 6 }, (_, index) => [`h${index + 1}`, `H${index + 1}`])]) {
          picker.append(new Option(name, value));
        }
        picker.addEventListener('change', () => {
          run(picker.value, null, picker);
          picker.value = '';
        });
        tableControls.set(action, { element: picker, label });
        group.append(picker);
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.action = action;
        button.append(glyph ?? toolbarIcon(action));
        button.ariaLabel = button.title = label;
        if (cellCommands.has(action) || cellInsertions.has(action)) tableControls.set(action, { element: button, label });
        if (action === 'undo' || action === 'redo') {
          const mirror = document.getElementById(editorIcons.get(action));
          if (mirror) {
            button.disabled = mirror.disabled;
            const observer = new MutationObserver(() => { button.disabled = mirror.disabled; });
            observer.observe(mirror, { attributes: true, attributeFilter: ['disabled'] });
          }
        }
        button.addEventListener('mousedown', event => event.preventDefault());
        button.addEventListener('click', () => run(action));
        group.append(button);
      }
    }
    toolbar.append(group);
  }

  function blockComposition() {
    if (!composing) {
      const caret = captureCaret();
      const focus = document.activeElement;
      const heading = hosts.get(focus)?.block.type === 'heading';
      compositionCaret = caret && { ...caret, focus, heading,
        viewport: heading && caret.from != null && caret.endFrom == null
          ? callbacks.captureHeadingViewport(owner, session.source, caret.from) : null };
      notify('IME input is not applied in Visual. Finish composition, then use Advanced.');
    }
    if (compositionFinish?.boundary === 'blur' && !viewer.contains(document.activeElement)) return;
    compositionFinish = null;
    const started = !composing;
    composing = true;
    if (started) callbacks.editingStatusChanged?.();
  }

  function finishComposition(boundary) {
    if (!composing || compositionFinish?.boundary === 'blur' || compositionFinish?.boundary === boundary) return;
    const focus = document.activeElement;
    const episode = compositionCaret;
    const finish = { boundary, owner, source: session.source,
      retired: episode?.retired, caret: boundary === 'end' && episode?.focus === focus ? episode : null };
    let pending;
    const stopWatching = episode?.heading ? watchCaretNavigation(() => {
      episode.viewport = null;
      episode.retired = finish.retired = true;
      if (pending) pending.retired = true;
    }, true) : null;
    compositionFinish = finish;
    requestAnimationFrame(() => {
      if (compositionFinish !== finish || !session || finish.owner !== owner || finish.source !== session.source) {
        stopWatching?.();
        return;
      }
      const viewport = episode?.viewport;
      composing = false;
      compositionFinish = compositionCaret = null;
      callbacks.editingStatusChanged?.();
      if (repairNeeded) {
        repairNeeded = false;
        const errorRevision = compositionErrorRevision;
        if (!finish.retired && document.hasFocus() && viewer.contains(document.activeElement)) {
          const focus = document.activeElement;
          const caret = finish.caret?.focus === focus ? finish.caret : captureCaret();
          if (caret) pendingCaret = pending = { ...caret, focus, owner, source: session.source, compositionRepair: true };
        }
        let render;
        if (viewport?.permit && callbacks.isViewportPermitCurrent(viewport.permit)) {
          // Repair browser-only preedit DOM without moving the viewport or reclaiming focus from the exit control.
          render = callbacks.render(finish.source, true, permit => {
            if (!finish.retired && errorRevision === compositionErrorRevision) {
              callbacks.restoreHeadingViewport(viewport.anchor, finish.owner, finish.source, permit);
            }
          }, viewport.permit);
        } else render = callbacks.render(session.source, true);
        if (render && stopWatching) {
          render.finally(stopWatching);
          return;
        }
      }
      stopWatching?.();
    });
  }

  window.addEventListener('pointerdown', event => {
    if (event.isTrusted) suppressDragClick = false;
    if (event.isTrusted && gap?.toolbarButton && !gap.toolbarButton.contains(event.target) &&
        !gap.element.contains(event.target)) clearGap();
    if (event.isTrusted && compositionCaret?.heading) {
      compositionCaret.viewport = null;
      compositionCaret.retired = true;
    }
  }, true);
  window.addEventListener('blur', event => {
    if (!event.isTrusted || !session) return;
    if (gap?.toolbarButton) clearGap();
    if (compositionCaret?.heading) {
      compositionCaret.viewport = null;
      compositionCaret.retired = true;
    }
    finishComposition('blur');
  });
  viewer.addEventListener('compositionstart', event => { if (event.isTrusted && current()) blockComposition(); });
  viewer.addEventListener('compositionupdate', event => { if (event.isTrusted && current()) blockComposition(); });
  viewer.addEventListener('compositionend', event => { if (event.isTrusted && session) finishComposition('end'); });
  viewer.addEventListener('focusout', event => {
    if (dragStart?.host.element === event.target && event.relatedTarget !== event.target) {
      if (dragStart.crossed) {
        CSS.highlights.delete(dragHighlight);
        dragStart.retired = true;
      } else cancelMouseDrag();
    }
    if (gap?.element === event.target && event.relatedTarget !== dismissWarning &&
        !gap.element.contains(event.relatedTarget)) {
      const button = event.relatedTarget;
      // Only a direct handoff from the live caret to its contextual button can survive blur.
      if (!composing && toolbar.contains(button) && isContextualInsertion(button.dataset.action) &&
          hasGapCaret(document.getSelection()) && current()) {
        gap.toolbarButton = button;
      } else clearGap();
    }
    if (event.isTrusted && session && !viewer.contains(event.relatedTarget)) finishComposition('blur');
  });
  toolbar.addEventListener('focusout', event => {
    if (!gap?.toolbarButton || gap.toolbarButton !== event.target) return;
    if (event.relatedTarget === gap.element) gap.toolbarButton = null;
    else clearGap();
  });
  viewer.addEventListener('focusin', event => {
    if (composing) return;
    const target = event.target;
    const cell = target.matches('td,th') && target !== tableInput;
    const image = imageHosts.has(target);
    const clearContext = !image && (activeImage || blockedImage || (contextTarget && hostFor(target)));
    // Ordinary typing focus has no contextual state to update.
    if ((!cell && !image && !clearContext) || !current()) return;
    if (cell && isTableInput(target)) {
      focusTableInput(target);
      document.getSelection().collapse(target, 0);
    }
    if (image) selectImage(target);
    else if (clearContext) {
      selectImage(null);
      contextTarget = null;
      blockedImage = false;
    }
  });
  viewer.addEventListener('beforeinput', event => {
    if (shell.hidden) { if (event.cancelable) event.preventDefault(); return; }
    if (!session) return;
    event.preventDefault();
    if (!current() || !event.isTrusted) return;
    const type = event.inputType;
    if (event.isComposing || /composition/i.test(type)) blockComposition();
    if (composing) return;
    if (type === 'historyUndo' || type === 'historyRedo') {
      run(type === 'historyUndo' ? 'undo' : 'redo');
      return;
    }
    if (event.target === tableInput) {
      if (['insertText', 'insertLineBreak', 'insertParagraph', 'deleteContentBackward', 'deleteContentForward'].includes(type)) {
        submitTableInput(type, event.data);
      }
      return;
    }
    if (gap?.element === event.target) {
      if (type === 'insertText' && event.data) useGap(event.data);
      else if (type === 'insertParagraph') extendGap();
      return;
    }
    if ((type === 'deleteContentBackward' || type === 'deleteContentForward') && deleteSelectedLists()) return;
    let listHost = listTextHosts.get(event.target);
    if (!listHost && event.target.matches?.('li')) {
      listHost=[...listTextHosts.values()].find(host=>host.element.parentElement===event.target&&!host.text);
      if(listHost){listHost.element.focus({preventScroll:true});document.getSelection().collapse(listHost.element.firstChild??listHost.element,0);}
    }
    if (listHost) {
      if(listHost.block.node && type==='insertText' && event.data) {
        const {from,to}=listHost.block,source=session.source;
        const bounded=(from===0||/\n\n$/.test(source.slice(Math.max(0,from-4),from)))&&
          (to===source.length||/^\n\n/.test(source.slice(to,to+4)));
        if(!bounded || event.data===' ' || event.data==='-' || !/^[A-Za-z0-9 ,.!?:;'()/-]*$/.test(event.data)) {
          const offset=document.getSelection().anchorOffset;
          const ordinary=unwrapOrdinaryList(listHost);
          if(ordinary) {
            ordinary.element.focus({preventScroll:true});
            const point=pointAt(ordinary.element,offset??0);
            if(point)document.getSelection().collapse(...point);
            const points=selectionPoints();readSelection(ordinary,points);
            submit(insertVisualText(session.state.tr,event.data),undefined,{...ordinary.block,flatList:true});
            return;
          }
        }
      }
      if (type === 'insertParagraph') splitMappedListText(listHost);
      else if (type === 'insertText' && event.data || type === 'deleteContentBackward' || type === 'deleteContentForward') {
        submitListText(listHost, type, event.data);
      }
      return;
    }
    const points = selectionPoints();
    if (points && points.start !== points.end) {
      if (type === 'deleteContentBackward' || type === 'deleteContentForward') {
        const { start, end, anchor, head } = points;
        const [left, right, from, to] = start.position < end.position ?
          [start, end, anchor, head] : [end, start, head, anchor];
        if (from === 0 && to === right.node.content.size &&
            left.block.type === 'paragraph' && right.block.type === 'paragraph' &&
            writableRange(points, true)) {
          presentResult(session.removeParagraphs(left.block.from, right.block.from),
            { gapAt: left.block.from, reuseGap: true });
        } else {
          submitRange(points, (state, dispatch) => dispatch(state.tr.deleteSelection()));
        }
      } else if (type === 'insertText' && event.data) {
        submitRange(points, (state, dispatch) => dispatch(insertVisualText(state.tr, event.data)));
      }
      return;
    }
    const host = readSelection(hostFor(event.target), points);
    if (!host) return;
    const { state } = session;
    const range = host.block.type === 'list' ? { ...host.block, flatList: true,
      trustedListText: !host.node.textContent && /^[A-Za-z]$/.test(event.data ?? '') } : null;
    if (type === 'insertText' && event.data) {
      submit(insertVisualText(state.tr, event.data), undefined, range);
    } else if (type === 'insertParagraph' || type === 'insertLineBreak') {
      run('enter', host, null, type === 'insertParagraph');
    } else if (type === 'deleteContentBackward' || type === 'deleteContentForward') {
      const { selection } = state;
      let from = selection.from, to = selection.to;
      if (selection.empty) {
        const offset = selection.from - host.position;
        const backward = type === 'deleteContentBackward';
        if (backward && offset === 0 && event.target === host.element && host.element === document.activeElement &&
            document.getSelection().isCollapsed) {
          const joined = session.joinSplit(splitReceipt);
          if (joined) {
            presentResult(joined, joined.caret);
            return;
          }
        }
        const text = host.node.textContent;
        const segment = graphemes.segment(text).containing(backward ? offset - 1 : offset);
        if (!segment) return;
        from = host.position + segment.index;
        to = from + segment.segment.length;
      }
      if (host.node.type.name === 'paragraph' && host.block.type === 'paragraph' &&
          from === host.position && to === host.position + host.node.content.size) {
        const draft = listGapDrafts.find(draft => host.block.from === draft.at + draft.prefix.length);
        const restored = session.restoreEmptyListGap(draft, host.block.from);
        if (restored) {
          if (restored.status === 'changed') {
            listGapDrafts = listGapDrafts.filter(entry => entry !== draft);
            status.dataset.validation = session.validation;
            notify('');
            const caret = { gapAt: draft.at, gapItem: draft.index, listGapHistory: true };
            if (patchProseRange(restored.splice, { from: restored.from, to: restored.to, flatList: true, listGap: true })) {
              openGap(draft.at, active, false, true, null, null, { listGapHistory: true });
            } else redraw(caret);
          } else notify(restored.reason);
          return;
        }
        const result = session.removeParagraphs(host.block.from);
        if (result.status === 'changed' && /^[A-Za-z]$/.test(host.text) && patchParagraphRemoval(host, result.splice)) {
          status.dataset.validation = session.validation;
          notify('');
        } else if (result.status === 'changed' && /^[A-Za-z]$/.test(host.text) && reopenMermaidGap(result.splice, host)) {
          status.dataset.validation = session.validation;
          notify('');
        } else presentResult(result, { gapAt: host.block.from, reuseGap: true });
      } else {
        submit(state.tr.delete(from, to), undefined, range);
      }
    }
  });
  viewer.addEventListener('input', event => {
    if (!session || shell.hidden) return;
    if (event.isComposing || /composition/i.test(event.inputType)) blockComposition();
    const host = hostFor(event.target) ?? listTextHosts.get(event.target);
    const targetCell = event.target.closest('td,th');
    const table = targetCell && targetCell.closest('table');
    const body = mapping?.blocks.find(entry => entry.from === host?.block.from ||
      entry.type === 'table' && entry.body === table)?.body;
    if (body) delete body.dataset.blockHash;
    repairNeeded = true;
    // Non-cancelable DOM input is never written to the source.
    if (!composing) {
      repairNeeded = false;
      callbacks.render(session.source, true);
    }
  });
  viewer.addEventListener('paste', event => {
    if (!current()) return;
    event.preventDefault();
    if (composing) return;
    const text = event.clipboardData?.getData('text/plain')?.replace(/\r\n?/g, '\n');
    if (!text) return;
    if (gap?.element === event.target && !text.includes('\n')) useGap(text);
    else if (listTextHosts.has(event.target)) {
      const mapped=listTextHosts.get(event.target);
      if(!mapped.block.node){notify('Use Advanced to paste into this list.');return;}
      const offset=document.getSelection().anchorOffset;
      const ordinary=unwrapOrdinaryList(mapped);
      if(!ordinary){notify('Use Advanced to paste into this list.');return;}
      place(ordinary,offset);
      readSelection(ordinary);
      if(!text.includes('\n'))submit(insertVisualText(session.state.tr,text));
      else notify('Paste one line, or use Advanced for multiline Markdown.');
    }
    else {
      const host = readSelection(hostFor(event.target));
      if (host && (!text.includes('\n') || host.node.type.spec.code)) submit(insertVisualText(session.state.tr, text));
      else notify('Paste one line, or use Advanced for multiline Markdown.');
    }
  });
  viewer.addEventListener('drop', event => { if (current()) event.preventDefault(); });
  function mousePoint({ clientX, clientY }, target) {
    const position = document.caretPositionFromPoint(clientX, clientY);
    let host = hostFor(position?.offsetNode) ?? (position && mappedPoint(position.offsetNode, position.offset)) ??
      hostFor(target) ?? listTextHosts.get(target);
    if (!host && target?.matches('li,p')) {
      const runs = [...listTextHosts.values()].filter(entry => entry.element.parentElement === target);
      const distance = entry => {
        const rect = entry.element.getBoundingClientRect();
        return Math.abs(clientY - (rect.top + rect.height / 2)) + Math.max(rect.left - clientX, 0, clientX - rect.right);
      };
      host = runs.sort((a, b) => distance(a) - distance(b))[0];
    }
    if (!host) return null;
    let offset = position && domTextOffset(host.element, position.offsetNode, position.offset);
    if (target !== host.element && target.contains(host.element) &&
        (offset == null || position?.offsetNode === host.element && position.offset === 0)) {
      const rect = host.element.getBoundingClientRect();
      if (clientX > rect.left + rect.width / 2) offset = host.text.length;
      else if (clientX <= rect.left + rect.width / 2) offset = 0;
    }
    if (offset == null && (host.element.contains(target) || target.contains(host.element))) {
      const text = document.createTreeWalker(host.element, NodeFilter.SHOW_TEXT).nextNode();
      if (text) {
        const range = document.createRange();
        let distance = Infinity;
        for (let i = 0; i <= text.length; i++) {
          range.setStart(text, i); range.collapse(true);
          const rect = range.getBoundingClientRect();
          if (!rect.height) continue;
          const d = Math.abs(rect.left - clientX) + Math.abs(rect.top + rect.height / 2 - clientY);
          if (d < distance) { distance = d; offset = i; }
        }
      }
    }
    return offset == null ? null : { host, offset: Math.min(offset, host.node?.content.size ?? host.text.length) };
  }
  function tableMousePoint(cell, x, y) {
    const native = document.caretPositionFromPoint?.(x, y);
    if (native?.offsetNode && cell.contains(native.offsetNode)) return [native.offsetNode, native.offset];
    const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let closest = null, distance = Infinity;
    for (let node; (node = walk.nextNode());) {
      const samples = Math.min(node.length + 1, 64);
      for (let i = 0; i < samples; i++) {
        const offset = samples === 1 ? 0 : Math.round(i * node.length / (samples - 1));
        range.setStart(node, offset); range.collapse(true);
        const rect = range.getBoundingClientRect();
        if (!rect.height) continue;
        const d = Math.abs(rect.left - x) + Math.abs(rect.top + rect.height / 2 - y) * 3;
        if (d < distance) { distance = d; closest = [node, offset]; }
      }
    }
    return closest;
  }
  viewer.addEventListener('pointerdown', event => {
    if (!event.isTrusted || event.button !== 0 || !current() || composing) return;
    const cell = event.target.closest('td,th');
    if (isTableInput(cell)) focusTableInput(cell);
  }, true);
  viewer.addEventListener('mousedown', event => {
    tableDrag = null;
    if (!event.isTrusted || event.button !== 0 || event.shiftKey || event.detail !== 1 || !current() || composing) return;
    const cell = event.target.closest('td,th');
    if (isTableInput(cell)) {
      const point = tableMousePoint(cell, event.clientX, event.clientY);
      if (point) tableDrag = { cell, start: point, moved: false };
    }
  }, true);
  viewer.addEventListener('mousemove', event => {
    if (!tableDrag || !event.isTrusted || !(event.buttons & 1) || !current() || composing) return;
    const { cell, start } = tableDrag;
    if (event.target.closest('td,th') !== cell) return;
    const end = tableMousePoint(cell, event.clientX, event.clientY);
    if (!end || start[0] === end[0] && start[1] === end[1]) return;
    tableDrag.moved = true;
    document.getSelection().setBaseAndExtent(...start, ...end);
  }, true);
  viewer.addEventListener('mouseup', event => {
    if (!tableDrag || !event.isTrusted || event.button !== 0) return;
    const { cell, start, moved } = tableDrag;
    if (moved && event.target.closest('td,th') === cell) {
      const end = tableMousePoint(cell, event.clientX, event.clientY);
      if (end) document.getSelection().setBaseAndExtent(...start, ...end);
    }
  }, true);
  viewer.addEventListener('mousedown', event => {
    cancelMouseDrag();
    clearHeldCross();
    const editing = event.isTrusted && event.button === 0 && current() && !composing;
    if (editing) {
      const cell = event.target.closest('td,th');
      focusTableInput(isTableInput(cell) ? cell : null);
    }
    if (editing && contextTarget && hostFor(event.target)) contextTarget = null;
    if (!editing || event.shiftKey || event.detail !== 1 || event.target.closest(interactive)) return;
    const start = mousePoint(event, event.target);
    if (!start) return;
    const selection = document.getSelection();
    const anchor = pointAt(start.host.element, start.offset);
    if (!anchor) return;
    if (!selection.isCollapsed) {
      const at = document.createRange();
      at.setStart(...anchor);
      at.collapse(true);
      const selected = selection.getRangeAt(0);
      if (selected.compareBoundaryPoints(Range.START_TO_START, at) < 0 &&
          selected.compareBoundaryPoints(Range.END_TO_END, at) > 0) return;
    }
    const { clientX, clientY } = event;
    dragStart = { ...start, source: session.source, pointer: { clientX, clientY } };
  });
  function paintMouseDrag(end) {
    const { host, offset } = dragStart;
    const anchor = pointAt(host.element, offset), head = pointAt(end.host.element, end.offset);
    if (!anchor || !head) return;
    // Blink can clamp a live cross-host Selection to its original editing
    // host or turn it into a native text drag. Paint it independently until up.
    if (!dragStart.crossed) {
      dragStart.crossed = true;
      document.getSelection().collapse(...anchor);
    }
    const range = document.createRange();
    range.setStart(...anchor);
    if (range.comparePoint(...head) < 0) {
      range.setStart(...head);
      range.setEnd(...anchor);
    } else range.setEnd(...head);
    dragStart.end = end;
    CSS.highlights.set(dragHighlight, new Highlight(range));
  }
  window.addEventListener('mousemove', event => {
    if (!dragStart || !event.isTrusted) return;
    if (!current() || session.source !== dragStart.source || composing || !(event.buttons & 1)) {
      cancelMouseDrag();
      return;
    }
    if (dragStart.retired) return;
    const { clientX, clientY } = event;
    dragStart.pointer = { clientX, clientY };
    const end = mousePoint(event, event.target);
    if (!dragStart.crossed && (!end || end.host === dragStart.host)) return;
    event.preventDefault();
    if (end) paintMouseDrag(end);
  }, true);
  scroller.addEventListener('scroll', () => {
    if (!dragStart?.pointer || dragStart.retired || !current() || session.source !== dragStart.source ||
        composing || document.activeElement !== dragStart.host.element) return;
    const point = dragStart.pointer;
    const end = mousePoint(point, document.elementFromPoint(point.clientX, point.clientY));
    if (!dragStart.crossed && end?.host === dragStart.host) return;
    if (end && (end.host !== dragStart.end?.host || end.offset !== dragStart.end.offset)) paintMouseDrag(end);
  });
  window.addEventListener('mouseup', event => {
    if (!event.isTrusted || event.button !== 0) return;
    const start = dragStart;
    cancelMouseDrag();
    // The click after a cross-host release can target their common parent.
    // It is not a new click in whitespace, even if focus retired the range.
    suppressDragClick = !!start?.crossed || !!tableDrag?.moved;
    tableDrag = null;
    if (!start?.end || start.retired || !current() || session.source !== start.source || composing ||
        document.activeElement !== start.host.element ||
        !viewer.contains(event.target) && event.target !== scroller) return;
    place(start.host, start.offset, start.end.offset, start.end.host);
    if (start.crossed) {
      heldCross = { start, end: start.end, source: session.source };
      paintCross(start, start.end);
    }
  });
  viewer.addEventListener('dragstart', event => {
    // Blink can try to drag the selected text on the next move after we
    // extend it; that native drag cancels the still-held selection gesture.
    if (event.isTrusted && dragStart?.crossed && current()) event.preventDefault();
    else cancelMouseDrag();
  });
  viewer.addEventListener('pointercancel', cancelMouseDrag);
  window.addEventListener('blur', cancelMouseDrag);
  window.addEventListener('blur', () => { verticalArrow = null; });
  document.addEventListener('pointerdown', () => { verticalArrow = null; }, true);
  document.addEventListener('focusin', () => { verticalArrow = null; }, true);
  viewer.addEventListener('keydown', event => {
    if (event.isTrusted && (event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) verticalArrow = null;
    if (shell.hidden || !session) return;
    if (composing || event.isComposing) {
      if (composing && event.isTrusted && event.key === 'Tab' && !event.isComposing &&
          !event.ctrlKey && !event.altKey && !event.metaKey) {
        event.preventDefault();
        advanced().focus();
      } else if (composing && !event.isComposing &&
          (event.ctrlKey || event.metaKey) && /^[syz]$/i.test(event.key)) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (!current()) return;
    if (event.isTrusted && imageHosts.has(event.target) && ['Enter', ' '].includes(event.key) &&
        !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      selectImage(event.target);
      run('Image');
      return;
    }
    if (gap?.lines && event.target === gap.element && !event.ctrlKey && !event.altKey && !event.metaKey &&
        !event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      const stop = gapStop(document.getSelection());
      const next = stop == null ? -1 : stop + (event.key === 'ArrowUp' ? -1 : 1);
      if (next >= 0 && next < gap.lines.length) {
        event.preventDefault();
        placeGapCaret(next);
        return;
      }
    }
    if (moveArrow(event)) return;
    const command = !event.altKey && (event.ctrlKey || event.metaKey) && {
      b: 'strong', i: 'em', u: 'underline', s: 'save', z: event.shiftKey ? 'redo' : 'undo', y: 'redo',
    }[event.key.toLowerCase()];
    if (command) {
      event.preventDefault();
      event.stopPropagation();
      if (command === 'underline') notifyAction(command, 'noUnderline');
      else run(command);
    } else if (event.key === 'Enter' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (event.target.closest(interactive)) return;
      event.preventDefault();
      if (event.target === gap?.element) {
        if (!event.shiftKey) extendGap();
        return;
      }
      if (!submitTableInput(event.shiftKey ? 'insertLineBreak' : 'insertParagraph') && event.target !== gap?.element) {
        const listHost = listTextHosts.get(event.target);
        if (listHost && event.isTrusted && !event.shiftKey) splitMappedListText(listHost);
        else run('enter', null, null, event.isTrusted && !event.shiftKey);
      }
    } else if (event.key === 'Backspace' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (event.target === gap?.element) {
        event.preventDefault();
        clearGap();
        viewer.focus({ preventScroll: true });
      } else {
        const host = readSelection(hostFor(event.target));
        if (host && exitList(host)) event.preventDefault();
      }
    }
  });
  viewer.addEventListener('click', event => {
    if (event.isTrusted && event.button === 0 && event.detail === 1 && suppressDragClick) {
      suppressDragClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (!current() || composing || event.button !== 0) return;
    const tableSelection = selectedTableCell();
    if (tableSelection && !tableSelection.range.collapsed && event.detail === 1) {
      contextTarget = null;
      syncTableToolbar();
      return;
    }
    if (imageHosts.has(event.target)) {
      clearGap();
      selectImage(event.target);
      event.target.focus({ preventScroll: true });
      if (event.detail === 2) run('Image');
      return;
    }
    selectImage(null);
    blockedImage = event.target.tagName === 'IMG';
    const host = hostFor(event.target) ?? listTextHosts.get(event.target);
    if (host) contextTarget = null;
    if (!document.getSelection().isCollapsed && event.detail === 1) return;
    if (host) {
      if (host.element.matches(headings) && event.clientX > host.element.getBoundingClientRect().left + 20) {
        event.stopPropagation();
      }
      if (gap) clearGap();
      return;
    }
    const hit = mapping.blocks.find(entry => topBody(entry).contains(event.target));
    if (event.target.closest(interactive) && !event.target.closest('.mermaid svg')) return;
    if (hit && hit.body.getBoundingClientRect().height) {
      const block = session.renderedBlocks().find(block => block.from === hit.from && block.to === hit.to);
      contextTarget = block ?? null;
      active = null;
      syncTableToolbar();
      // Selecting a word is an editing gesture, not an instruction to open
      // the structural editor. Its Table button still opens the exact owner.
      if (event.detail === 2 && block?.kind === 'Table') {
        if (event.target.closest('td,th') && tableWordDoubleClick(event, event.target.closest('td,th'), document.getSelection())) return;
        // Empty padding is not a structural edit; the explicit Table control remains available.
        return;
      }
      else if (event.detail === 2 && block?.kind === 'Mermaid') run(block.kind);
      return;
    }
    if (event.target === gap?.element || gap?.element.contains(event.target)) return;
    const next = mapping.blocks.find(entry => {
      const box = topBody(entry).getBoundingClientRect();
      return box.height > 0 && box.top >= event.clientY;
    });
    openGap(next?.from ?? session.source.length);
  }, true);

  const surface = {
    notify,
    captureHistoryBlock(splice) {
      const block = session.historyBlock(splice);
      return block && { historySession, block };
    },
    prepareHistoryReplay(edge, source) {
      if (!current() || composing || gap || historySession !== edge.target.historySession ||
          session.source !== edge.before) return null;
      const previous = session.historyBlock(edge.splice);
      if (!previous) return null;
      const { from, to, type } = previous.record;
      const next = edge.target.block;
      const code = type !== next.record.type && [type, next.record.type].includes('code') &&
        [type, next.record.type].includes('paragraph');
      const install = session.stageHistoryBlock(previous, edge.target.block, source);
      if (!install) return null;
      const stage = edge.cell && callbacks.stageHistoryTable(owner, edge.before, source, from, edge.cell);
      if (type === 'table' && !stage) return null;
      const projection = mapping, edit = session;
      return {
        reverse: { historySession, block: previous },
        apply() {
          if (mapping !== projection || session !== edit || !callbacks.current(owner, source) || !install()) return false;
          notify('');
          if (stage) {
            const { scrollTop, scrollLeft } = scroller;
            const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
            const updates = bindingUpdates(blocks, from, to, source.length - edge.before.length);
            if (!updates) return false;
            const projected = stage.apply();
            if (!projected) return false;
            mapping = projected;
            rebaseBindings(updates);
            contextTarget = null;
            stage.layout();
            scroller.scrollTop = scrollTop;
            scroller.scrollLeft = scrollLeft;
          } else if (code) {
            const blocks = session.renderedBlocks(), target = blocks.find(block => block.from === next.record.from);
            const old = mapping.blocks.find(block => block.from === previous.record.from && block.to === previous.record.to);
            if (old) {
              hosts.delete(old.body);
              hosts.delete(old.body.querySelector?.('code'));
            }
            const projected = target && old && callbacks.patchHistoryCode(owner, mapping, { ...old, node: previous.node }, target, source);
            if (!projected) return false;
            mapping = projected.projection;
            const updates = bindingUpdates(new Map(blocks.map(block => [block.from, block])), from, to,
              source.length - edge.before.length, true);
            if (!updates) return false;
            rebaseBindings(updates);
            const host = target.type === 'code' ? addCodeHost(projected.body, target) :
              target.node && addHost(projected.body, target.position + 1, target.node, target);
            if (host) active = host;
          } else if (!patchProseRange(edge.splice, { from, to, flatList: type === 'list' }, true)) return false;
          const caret = pendingCaret;
          restoreCaret(caret);
          if (pendingCaret === caret) pendingCaret = null;
          return true;
        },
      };
    },
    replaceContextualBlock(expectedOwner, before, candidate, range, apply, guard, viewportMutation) {
      if (!current() || composing || gap || owner !== expectedOwner || session.source !== before) return null;
      const result = session.replaceContextualBlock(range, candidate, guard, viewportMutation);
      if (!result || result.status !== 'changed') return result;
      notify('');
      const delta = candidate.length - before.length;
      const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
      const updates = bindingUpdates(blocks, range.from, range.to, delta);
      if (!updates) return result;
      let projected;
      try {
        projected = apply();
      } catch (error) {
        console.error('Could not project the accepted contextual edit:', error);
        return result;
      }
      if (!projected) return result;
      mapping = projected;
      if (range.kind === 'Table') {
        for (const table of keyboardTables.keys()) {
          if (!viewer.contains(table)) retireKeyboardTable(table);
        }
        pruneVisualTables();
        const table = projected.blocks.find(block => block.from === range.from && block.type === 'table')?.body;
        if (table) { markVisualTable(table); addKeyboardTable(table); }
      }
      rebaseBindings(updates);
      contextTarget = null;
      return { ...result, projected: true };
    },
    captureHistoryCaret(replaying = false, explicitCaret = null) {
      // The return receipt belongs to the draft, even when history has no
      // caret to restore (for example, typing in an unrelated virtual gap).
      const withDraft = caret => listGapDrafts.length || splitReceipt
        ? { ...(caret ?? { historyMetadataOnly: true }), listGapDrafts, splitReceipt } : caret;
      if (explicitCaret) return withDraft(explicitCaret);
      const table = selectedTableCell();
      const cell = table?.cell;
      if (cell && (cell === document.activeElement || toolbar.contains(document.activeElement))) {
        const entry = mapping.blocks.find(block => block.type === 'table' && block.body === cell.closest('table'));
        const point = (node, offset) => {
          const path = [];
          for (; node !== cell; node = node.parentNode) {
            path.unshift(Array.prototype.indexOf.call(node.parentNode.childNodes, node));
          }
          return { path, offset };
        };
        if (entry) return withDraft({
          from: entry.from, cell: { row: cell.parentElement.rowIndex, column: cell.cellIndex },
          anchor: point(table.selection.anchorNode, table.selection.anchorOffset),
          head: point(table.selection.focusNode, table.selection.focusOffset),
        });
      }
      const caret = (fieldDialog.dialog.open || fieldDialog.applying) && fieldHistoryCaret ||
        (activeImage && { imageAt: imageHosts.get(activeImage).block.from }) || captureCaret();
      // An interior gap has a real source-backed empty item on the old side of the edit.
      if (caret?.gapItem != null) return withDraft((replaying || gap?.listGapTyping) && caret.listGapHistory ? caret :
        { from: caret.gapAt, item: caret.gapItem, anchor: 0, head: 0 });
      // Only an authored gap (or its immediate before-image) belongs in source history.
      return withDraft(caret?.from != null || caret?.imageAt != null || caret?.lineCaret || caret?.listToggle ? caret : null);
    },
    restoreHistoryCaret(source, caret) {
      listGapDrafts = caret?.listGapDrafts ?? [];
      listGapDraftSource = source;
      splitReceipt = caret?.splitReceipt;
      pendingCaret = caret && { ...caret, owner, source, focus: document.activeElement };
    },
    patchGapHistory(source, caret, splice) {
      if (!gap || gap.interior || !caret?.lineCaret || caret.gapAt == null || !mapping || mapping.source === source) return false;
      if (!splice || !/^[\r\n]*$/.test(mapping.source.slice(splice.from, splice.to) + splice.insert)) return false;
      const next = createSession(source, { opaqueRanges: callbacks.opaqueRanges, expandShortcodes: callbacks.expandShortcodes,
        keepsSpecialBlocks: callbacks.keepsSpecialBlocks });
      if (!session.restore(next.snapshot())) return false;
      if (!patchGapLines(splice, source, caret)) return false;
      pendingCaret = null;
      return true;
    },
    patchSplitHistory(source, caret, splice) {
      if(window.qaHistoryTrace) window.qaHistoryTrace.push({surface:true,gap:!!gap,caret,splice});
      if (!mapping || mapping.source === source || !session || !splice ||
          !/^(?:&#32;|[ \t\r\n])*$/.test(mapping.source.slice(splice.from,splice.to)+splice.insert)) return false;
      const next = createSession(source, { opaqueRanges: callbacks.opaqueRanges, expandShortcodes: callbacks.expandShortcodes,
        keepsSpecialBlocks: callbacks.keepsSpecialBlocks });
      let projected;
      try { projected = callbacks.patchSplitHistory(owner,mapping,splice,source,gap?.element); }
      catch(error) { if(window.qaHistoryTrace) window.qaHistoryTrace.push({error:error.stack}); throw error; }
      if(window.qaHistoryTrace) window.qaHistoryTrace.push({projected:!!projected});
      if (!projected) return false;
      if (!session.restore(next.snapshot())) return false;
      const blocks = new Map(session.renderedBlocks().map(block=>[block.from,block]));
      const updates = bindingUpdates(blocks,projected.oldFrom,projected.oldTo,source.length-mapping.source.length,true,projected.newEnd);
      if (!updates) return false;
      for(const body of projected.removed) hosts.delete(body);
      if (gap) clearGap();
      mapping=projected.projection;
      rebaseBindings(updates);
      for(const body of projected.bodies) {
        const entry=mapping.blocks.find(block=>block.body===body), block=entry&&blocks.get(entry.from);
        if(block?.node) addHost(body,block.position+1,block.node,block);
      }
      if(caret) restoreCaret({...caret,owner,source,focus:document.activeElement});
      pendingCaret=null;
      notify('');
      return true;
    },
    patchContextHistory(source,projection,from,to,end) {
      if(!session||!mapping||mapping.source===source) return false;
      const next=createSession(source,{opaqueRanges:callbacks.opaqueRanges,expandShortcodes:callbacks.expandShortcodes,
        keepsSpecialBlocks:callbacks.keepsSpecialBlocks});
      if(!session.restore(next.snapshot())) return false;
      const blocks=new Map(session.renderedBlocks().map(block=>[block.from,block]));
      const replaced=mapping.blocks.some(block=>block.from>=from&&block.to<=to&&!projection.blocks.some(next=>next.body===block.body));
      const updates=bindingUpdates(blocks,from,to,source.length-mapping.source.length,replaced,end);
      if(!updates) return false;
      const old=new Set(mapping.blocks.map(block=>block.body));
      mapping=projection; rebaseBindings(updates);
      if(replaced)for(const bindings of [hosts,listTextHosts])for(const [element] of bindings)if(!element.isConnected)bindings.delete(element);
      for(const entry of mapping.blocks) {
        if(old.has(entry.body))continue;
        const block=blocks.get(entry.from);
        if(!block||block.to!==entry.to)continue;
        if(block.type==='list'&&block.listText&&block.node?.type.name==='ordered_list'&&block.node.childCount===1&&
          !block.node.textContent&&/^\d{1,9}\.$/.test(source.slice(block.from,block.to)))bindListText(entry.body,block);
        else if(block.type==='list'&&block.node)block.node.forEach((item,offset,index)=>
          addHost(entry.body.children[index],block.position+offset+3,item.firstChild,block,'',index));
        else if(block.type==='list'&&block.listText)bindListText(entry.body,block);
        else if(block.type==='paragraph'&&block.node)addHost(entry.body,block.position+1,block.node,block);
      }
      for(const [element,binding] of hosts) {
        if(!element.isConnected||binding.block.from<from||binding.block.to>end) continue;
        const block=blocks.get(binding.block.from);
        if(!block?.node) continue;
        if(binding.item!=null&&block.type==='list') {
          let offset=0;
          for(let i=0;i<binding.item;i++) offset+=block.node.child(i).nodeSize;
          binding.position=block.position+offset+3;
          binding.node=block.node.child(binding.item).firstChild;
        } else if(binding.item==null) {
          binding.position=block.position+1; binding.node=block.node;
        }
        binding.text=element.textContent;
      }
      for(const [element,binding] of listTextHosts) {
        if(!element.isConnected||binding.block.from<from||binding.block.to>end) continue;
        refreshHistoryListText(binding,element);
      }
      if(pendingCaret) { const caret=pendingCaret; pendingCaret=null; restoreCaret(caret); }
      notify(''); return true;
    },
    rebaseListGapDrafts(splice, delta, source) {
      if (!splice || !listGapDrafts.length) return;
      listGapDraftSource = source;
      if (delta) listGapDrafts = listGapDrafts.map(draft => splice.to <= draft.at &&
        (draft.prefix || splice.from < draft.at || /[\r\n]/.test(splice.insert))
        ? { ...draft, at: draft.at + delta } : draft);
    },
    get owner() { return owner; },
    get composing() { return composing; },
    captureListHistory() { return session?.snapshot(); },
    restoreListHistory(snapshot, source, rendered) {
      if (!snapshot || snapshot.source !== source || !session?.restore(snapshot)) return false;
      if (mapping === rendered) return true;
      const old = new Set(mapping?.blocks.map(block => block.body) ?? []);
      const entries = new Map(rendered.blocks.map(block => [block.body, block]));
      const blocks = new Map(session.renderedBlocks().map(block => [block.from, block]));
      for (const bindings of [hosts, listTextHosts, imageHosts]) {
        for (const [element, binding] of bindings) {
          const entry = entries.get(binding.root ?? binding.block.body);
          const block = entry && blocks.get(entry.from);
          if (!element.isConnected || !block) { bindings.delete(element); continue; }
          if (binding.position != null) binding.position += block.position - binding.block.position;
          binding.block = block;
        }
      }
      mapping = rendered;
      pruneVisualTables();
      for (const entry of rendered.blocks) {
        const block = blocks.get(entry.from);
        if (!block || block.to !== entry.to) continue;
        // A list replay can replace prose/code bodies too; leaving their old
        // hosts detached makes native typing silently return before submission.
        if (entry.type === 'table' && block.kind === 'Table') markVisualTable(entry.body);
        if (entry.type === 'table' && !keyboardTables.has(entry.body)) addKeyboardTable(entry.body);
        if (block.kind === 'Image' && entry.body.tagName === 'P') {
          const images = entry.body.querySelectorAll('img');
          const image = images.length === 1 && images[0];
          if (image && !image.closest('a') && !imageHosts.has(image)) addImageHost(image, block);
        }
        if (block.node && (block.node.type.name === 'paragraph' && entry.body.tagName === 'P' ||
            block.node.type.name === 'heading' && entry.body.tagName === `H${block.node.attrs.level}`)) {
          if (!hosts.has(entry.body)) addHost(entry.body, block.position + 1, block.node, block);
        } else if (block.node?.type.spec.code && entry.body.tagName === 'PRE') {
          const code = entry.body.querySelector(':scope > code');
          if (code && !hosts.has(code)) addCodeHost(entry.body, block);
        }
        if (entry.type !== 'list' || old.has(entry.body)) continue;
        if (block.node && entry.body.children.length === block.node.childCount) {
          block.node.forEach((item, offset, index) =>
            addHost(entry.body.children[index], block.position + offset + 3, item.firstChild, block, '', index));
        } else if (block.listText) bindListText(entry.body, block);
      }
      return true;
    },
    visibleListRowOffset(projection, block, rows, index, edge) {
      return current() && mapping === projection
        ? visibleListRowOffset(rows, index, edge, listTextHosts, block, presentationSpan) : null;
    },
    capturePresentationSelection() {
      if (!current()) return null;
      const focus = document.activeElement;
      if (gap?.element === focus) {
        const caretStop = gapStop(document.getSelection());
        const stop = caretStop ?? gap.stop;
        const at = gap.lines?.[stop] ?? gap.at;
        let receipt = null;
        if (gap.lines && !gap.interior) receipt = { at: gap.at, lines: gap.lines, stop, reuseGap: gap.reuseGap };
        // A virtual list exit can share its offset with the next text host.
        else if (gap.listExit && caretStop != null) {
          receipt = { at, reuseGap: gap.reuseGap, listExit: true, bulletExit: gap.bulletExit };
        }
        return { anchor: at, head: at, gap: receipt };
      }
      if (!viewer.contains(focus) && !toolbar.contains(focus)) return null;
      const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
      const anchor = presentationOffset(anchorNode, anchorOffset), head = presentationOffset(focusNode, focusOffset);
      return anchor == null || head == null ? null : { anchor, head };
    },
    restorePresentationSelection,
    hasChangedFieldDraft: fieldDialog.hasChangedDraft,
    mayAdoptField: fieldDialog.mayAdopt,
    beforeRender(failed = false, canRetire = null) {
      if (!retireBindings(failed, canRetire)) return false;
      if (failed) {
        // Detachment need not deliver compositionend or blur to the old writing host.
        composing = repairNeeded = false;
        compositionFinish = compositionCaret = null;
        compositionErrorRevision++;
        if (pendingCaret?.compositionRepair) pendingCaret = null;
        if (pendingCaret?.repaintGeneration != null) pendingCaret = null;
        checkRecoveryFocus = true;
      }
      return true;
    },
    show(nextOwner, source, rendered) {
      shell.hidden = false;
      viewer.tabIndex = -1;
      if (owner !== nextOwner || session?.source !== source) {
        // A whole repaint may build a new session for an accepted edit or
        // history stop. Keep its receipts even when focus is outside Visual.
        if (owner !== nextOwner || listGapDraftSource !== source) {
          listGapDrafts = [];
          listGapDraftSource = undefined;
        }
        if (owner !== nextOwner || splitReceipt?.source !== source) splitReceipt = undefined;
        owner = nextOwner;
        historySession = Symbol();
        composing = repairNeeded = false;
        compositionFinish = compositionCaret = null;
        session = createSession(source, {
          keepsSpecialBlocks: callbacks.keepsSpecialBlocks,
          opaqueRanges: callbacks.opaqueRanges,
          expandShortcodes: callbacks.expandShortcodes,
          acceptChange: (before, after, validation, splice, viewportMutation) => {
            if (!fieldDialog.mayAdopt() || !callbacks.commit(nextOwner, before, after, validation, splice, viewportMutation)) {
              return false;
            }
            splitReceipt = undefined;
            return true;
          },
        });
        notify('');
      }
      if (mapping !== rendered) bind(rendered);
    },
    focusHeading(heading) {
      if (!current() || composing) return;
      if (!viewer.contains(heading)) return;
      clearGap();
      contextTarget = null;
      if (place(hosts.get(heading))) return;
      heading.tabIndex = -1;
      callbacks.noteAttribute(heading, 'tabindex');
      heading.focus({ preventScroll: true });
    },
    openContextual(kind, element) {
      if (shell.hidden) return false;
      if (!current() || composing || !element) return true;
      const entry = mapping.blocks.find(entry => topBody(entry).contains(element));
      const block = entry && session.renderedBlocks().find(block => block.from === entry.from &&
        block.to === entry.to && block.kind === kind);
      if (block) callbacks.contextual(kind, owner, session.source, block);
      else {
        const readOnly = viewer.contains(element) && element.matches(kind === 'Table' ? 'table' : '.mermaid');
        notifyAction(kind === 'Table' ? 'editTable' : 'editMermaid', readOnly ? 'readOnlyBlock' : 'missingTarget');
      }
      return true;
    },
    restoreContextualFocus(expectedOwner, source, dialog, opener, restoreGap) {
      if (shell.hidden || owner !== expectedOwner || !callbacks.current(owner, source) ||
          !document.hasFocus() || dialog.getClientRects().length) return;
      const needsFocus = () => document.activeElement === document.body || dialog.contains(document.activeElement);
      if (restoreGap && (needsFocus() || document.activeElement === opener) && restoreGap()) return;
      if (!needsFocus()) return;
      if (opener?.isConnected && (viewer.contains(opener) || toolbar.contains(opener)) &&
          opener.getClientRects().length && !opener.matches(':disabled')) {
        opener.focus({ preventScroll: true });
      }
      if (needsFocus()) viewer.focus({ preventScroll: true });
    },
    hide(keepHosts = false) {
      if (!retireBindings(false, null, keepHosts)) return;
      if (!keepHosts) {
        for (const element of viewer.querySelectorAll('[contenteditable=true]')) {
          element.removeAttribute('contenteditable');
          callbacks.noteAttribute(element, 'contenteditable');
        }
        for (const element of viewer.querySelectorAll('[data-wysiwyg-list-host]')) {
          element.replaceWith(document.createTextNode(element.textContent));
        }
      }
      shell.hidden = true;
      notify('');
      viewer.removeAttribute('tabindex');
      session = owner = pendingCaret = compositionFinish = compositionCaret = null;
      listGapDrafts = [];
      listGapDraftSource = undefined;
      splitReceipt = undefined;
      composing = repairNeeded = false;
      checkRecoveryFocus = false;
    },
  };
  return surface;
}
