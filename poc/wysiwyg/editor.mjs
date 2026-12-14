import { EditorView } from 'prosemirror-view';
import { commands, multilineConversionRefused } from './commands.mjs';
import { createSession, decodeMarkdown } from './source.mjs';

const byId = id => document.getElementById(id);
const status = message => { byId('status').textContent = message; };
const mount = byId('mount');
const toolbar = byId('toolbar');
const historyButton = direction => toolbar.querySelector(`[data-history="${direction}"]`);
let session, view, blocked = false, finishPending = false, openRequest = 0;
let filename = 'visual-poc.md';

function indicators() {
  byId('dirty').textContent = session.dirty ? 'Modified since open' : 'Unchanged';
  historyButton('undo').disabled = blocked || !session.canUndo;
  historyButton('redo').disabled = blocked || !session.canRedo;
  byId('save').disabled = blocked;
}

function run(name, focus = false) {
  if (!blocked && !commands.get(name)(view.state, tr => view.dispatch(tr))) {
    status(multilineConversionRefused(name, view.state)
      ? 'Multiline code cannot be converted to prose without losing line breaks.'
      : 'This command does not apply to the current selection.');
  }
  if (focus && !blocked) view.focus();
}

function history(direction, focus = false) {
  if (!blocked && session.history(direction)) {
    view.updateState(session.state);
    status(direction === 'undo' ? 'Undid one visual edit.' : 'Redid one visual edit.');
    indicators();
  }
  if (focus && !blocked) view.focus();
}

function beginComposition() {
  blocked = true;
  status('IME input is deferred here. Use Advanced in Markaloo for composition.');
  indicators();
}

function discardComposition(editor) {
  if (!blocked || finishPending) return;
  finishPending = true;
  // Some browser composition changes aren't cancellable; discard the entire
  // transient view after the event and PM's observer have finished.
  requestAnimationFrame(() => {
    if (view !== editor) return;
    const refocus = editor.hasFocus();
    blocked = finishPending = false;
    mountView();
    indicators();
    if (refocus) view.focus();
  });
}

function mountView() {
  view?.destroy();
  view = new EditorView(mount, {
    state: session.state,
    attributes: { role: 'textbox', 'aria-label': 'Rendered Markdown', 'aria-multiline': 'true' },
    dispatchTransaction(tr) {
      const result = session.submit(tr, blocked || this.composing);
      if (result.status === 'rejected') status(result.reason);
      else if (result.status === 'changed') {
        byId('status').dataset.validation = session.validation;
        status('Updated Markdown.');
      }
      if (!blocked && !this.composing) this.updateState(session.state);
      indicators();
    },
    handleKeyDown(_, event) {
      if (blocked || event.isComposing) return true;
      if (event.key === 'Enter') {
        run('enter');
        return true;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return false;
      switch (event.key.toLowerCase()) {
        case 'z': history(event.shiftKey ? 'redo' : 'undo'); return true;
        case 'y': history('redo'); return true;
        case 'b': run('strong'); return true;
        case 'i': run('em'); return true;
        case 'u': status('Markdown has no standard underline syntax.'); return true;
        default: return false;
      }
    },
    handlePaste(editor, event) {
      if (blocked) return true;
      const text = event.clipboardData?.getData('text/plain')?.replace(/\r\n?/g, '\n');
      if (!text) status('Only plain text paste is supported.');
      else if (text.includes('\n') && !editor.state.selection.$from.parent.type.spec.code) {
        status('Paste multiple lines inside a code block, or use Advanced in Markaloo.');
      } else editor.dispatch(editor.state.tr.insertText(text));
      return true;
    },
    handleDrop() {
      status('Drag and drop editing is not supported.');
      return true;
    },
    handleDOMEvents: {
      compositionstart() { beginComposition(); return false; },
      compositionend(editor) { discardComposition(editor); return false; },
      blur(editor) { discardComposition(editor); return false; },
      input(editor, event) {
        if (blocked && !event.isComposing) discardComposition(editor);
        return false;
      },
      beforeinput(editor, event) {
        if (event.isComposing || /composition/i.test(event.inputType)) {
          if (!blocked) beginComposition();
          if (!editor.composing && !event.isComposing) discardComposition(editor);
          return false;
        }
        if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
          event.preventDefault();
          history(event.inputType === 'historyUndo' ? 'undo' : 'redo');
          return true;
        }
        return false;
      },
    },
  });
}

function open(source, name) {
  session = createSession(source);
  filename = name;
  blocked = finishPending = false;
  mountView();
  indicators();
}

const example = '# Markaloo visual editor\n\nSelect some text and choose Bold, Italic or a block command.\n\n' +
  'This paragraph is editable. Table and Mermaid examples below are locked.\n\n' +
  '| Name | Value |\n| --- | --- |\n| A | 1 |\n\n```mermaid\ngraph LR\n  A --> B\n```\n';
open(example, filename);

toolbar.addEventListener('mousedown', event => {
  if (event.target.closest('button')) event.preventDefault();
});
toolbar.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button?.dataset.command) run(button.dataset.command, true);
  if (button?.dataset.history) history(button.dataset.history, true);
});
byId('advanced').addEventListener('click', () => {
  status('Download the Markdown, then open it in Markaloo and use the existing split-pane Edit mode.');
});
byId('open').addEventListener('change', async event => {
  const file = event.target.files[0];
  const request = ++openRequest;
  event.target.value = '';
  if (!file) return;
  try {
    const source = decodeMarkdown(await file.arrayBuffer());
    if (request !== openRequest) return;
    if (session.dirty && !window.confirm('Open a different file and discard the current working copy?')) {
      status('Kept the current working copy.');
      return;
    }
    open(source, file.name);
    status(`Opened ${file.name}. Locked blocks are kept byte-for-byte.`);
  } catch (error) {
    if (request === openRequest) status(`Could not open ${file.name}: ${error.message}`);
  }
});
byId('save').addEventListener('click', () => {
  if (blocked) return;
  const url = URL.createObjectURL(new Blob([session.save()], { type: 'text/markdown' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status('Markdown download requested; the original file was not overwritten.');
});
