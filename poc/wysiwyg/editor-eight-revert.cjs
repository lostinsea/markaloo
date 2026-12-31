const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = process.env.EIGHT_ROOT || 'C:\\qa';
const archive = path.join(root, 'installed', 'resources', 'app.asar');
const out = path.join(root, 'eight-reverts');
const cases = {
  R2: ['renderer.js', 'advanced-table-screenshot', 'else if (right < from && to === from', 'else if (false && right < from && to === from'],
  R3: ['renderer.js', 'advanced-list-sections', 'if (task !== taskNext || task &&', 'if (task !== taskNext || task || task &&'],
  R4: ['source.mjs', 'empty-bullet', 'if (!location || location.item.parts.some', 'if (!location || location.index !== location.plan.items.length - 1 || location.item.parts.some'],
  R5: ['markaloo.mjs', 'history-boundaries', 'button.disabled = mirror.disabled;', 'button.disabled = false;'],
  R6: ['markaloo.mjs', 'repeated-enter', 'if (patchGapLines(result.splice, session.source, caret, target)) return;', 'if (false && patchGapLines(result.splice, session.source, caret, target)) return;'],
  R7: ['renderer.js', 'repeated-enter', 'if (gapCaret?.from != null && gapCaret.lineCaret == null', 'if (false && gapCaret?.from != null && gapCaret.lineCaret == null'],
  R7redo: ['renderer.js', 'contextual-blank-2', 'if (from !== to || insert) {\n      const splice = { from, to, insert };\n      if (/^(?:&#32;|[ \\t\\r\\n])+$/.test(before.slice(from,to)+insert) && /[\\r\\n]/.test(before.slice(from,to)+insert))', 'if (from !== to || insert) {\n      const splice = { from, to, insert };\n      if (/^[\\r\\n]+$/.test(before.slice(from,to)+insert))'],
  R7image: ['renderer.js', 'contextual-image-first', 'if (visualRendered?.source===reverse.source && canPatchVisualProjection(fileOpenSequence,visualRendered,reverse.source))', 'if (false && visualRendered?.source===reverse.source && canPatchVisualProjection(fileOpenSequence,visualRendered,reverse.source))'],
  R7mermaid: ['renderer.js', 'contextual-mermaid-duplicate', 'quoted.exec(oldLines[index]) || bare.exec(oldLines[index])', 'quoted.exec(oldLines[index]) || null'],
  R7list: ['renderer.js', 'contextual-bullet-90', 'if (visualRendered?.source===reverse.source && canPatchVisualProjection(fileOpenSequence,visualRendered,reverse.source))', 'if (false && visualRendered?.source===reverse.source && canPatchVisualProjection(fileOpenSequence,visualRendered,reverse.source))'],
  R7spacing: ['markaloo.mjs', 'contextual-task-history', 'binding.original.data=prefix+element.textContent;', 'binding.original.data=element.textContent;'],
  R7src: ['renderer.js', 'contextual-image-path', "if(staged.image.hasAttribute('data-original-src')) image.setAttribute('data-original-src',staged.image.getAttribute('data-original-src'));", "if(false) image.setAttribute('data-original-src',staged.image.getAttribute('data-original-src'));"],
  R7shape: ['renderer.js', 'contextual-mermaid-cylinder', 'const bare = /^\\s*([A-Za-z_][\\w-]*)\\s*\\[([A-Za-z0-9 _.,:;!?-]+)\\](.*)$/;', 'const bare = /^\\s*([A-Za-z_][\\w-]*)\\s*\\[([A-Za-z0-9 _.,:;!?()-]+)\\](.*)$/;'],
  R8: ['source.mjs', 'numbered-eight', 'const finish = to + (preceding && next ? next.length : ending.length);', 'const finish = to + ending.length;'],
  R1middle: ['inline-formatting.js', 'physical-r1-middle', 'if (listBoundary && start === end', 'if (false && listBoundary && start === end'],
  R1sole: ['inline-formatting.js', 'physical-r1-sole', 'const afterBreak = afterEmpty && !(node.previousSibling && isCellList(node.previousSibling));', 'const afterBreak = false;'],
  N1: ['renderer.js','new-table-padding','const valueEnd = Math.max(right, from) + source.length - before.length;','const valueEnd = right + source.length - before.length;'],
  N2: ['renderer.js','new-advanced-enter','if(enter) {','if(false && enter) {'],
  N4: ['markaloo.mjs','new-gap-bullet','(?: +[^`<>\\[\\]#]+|[ \\t]*)$/.test(row)',' +[^`<>\\[\\]#]+$/.test(row)'],
  N5: ['markaloo.mjs','new-first-numbered','listConversion: true, emptyList: true','listConversion: true, emptyList: false'],
  N6: ['renderer.js','new-plain-gap','patchParagraphRemoval: patchVisualParagraphRemoval,','patchParagraphRemoval: () => null,'],
};
const id = process.argv[2], spec = cases[id];
if (!spec) throw new Error(`Unknown revert ${id}; use ${Object.keys(cases).join(',')}`);
fs.mkdirSync(out, { recursive:true });
let [name, test, from, to] = spec;
const poc = fs.existsSync(path.join(root,'poc','wysiwyg')) ? path.join(root,'poc','wysiwyg') : path.join(root,'poc');
const source = path.join(name === 'renderer.js' || name === 'inline-formatting.js' ? path.join(root,'src') : poc, name);
const original = fs.readFileSync(source, 'utf8');
const standalone = {R7spacing:['mapped history preserves checkbox spacing','checkbox spacing'],
  R7shape:['Mermaid history refuses cylinder','Mermaid cylinder']}[id];
const testSource = id==='R7shape' ? path.join(path.dirname(root),'src','renderer.js') : source;
const testOriginal = standalone && fs.readFileSync(testSource,'utf8');
if(original.includes('\r\n')) { from=from.replace(/\r?\n/g,'\r\n'); to=to.replace(/\r?\n/g,'\r\n'); }
if (!original.includes(from)) throw new Error(`Missing revert anchor ${id}`);
const mutated = path.join(out, `${id}-${name}`);
fs.writeFileSync(mutated, original.replaceAll(from,to));
const backup = path.join(out, `${id}-original.asar`);
fs.copyFileSync(archive,backup);
const run = (file,args,env={}) => spawnSync(process.execPath,[file,...args],{cwd:root,env:{...process.env,...env},encoding:'utf8'});
const repack = overrides => {
  const target = path.join(out, `${id}-candidate.asar`);
  const result = run(path.join(poc,'native-report.cjs'),['--repack',backup,target],{
    NATIVE_REPORT_RENDERER:path.join(root,'src','renderer.js'), NATIVE_REPORT_INLINE:path.join(root,'src','inline-formatting.js'), NATIVE_REPORT_SURFACE:path.join(poc,'markaloo.mjs'),
    NATIVE_REPORT_SOURCE:path.join(poc,'source.mjs'), ...overrides,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  fs.copyFileSync(target,archive);
};
try {
  if(standalone) {
    fs.copyFileSync(mutated,testSource);
    const failed=spawnSync(process.execPath,['--test',`--test-name-pattern=${standalone[0]}`,
      path.join(root,'poc','editor-regressions.test.mjs')],{cwd:root,env:process.env,encoding:'utf8'});
    const output=failed.stdout+'\n'+failed.stderr;
    fs.writeFileSync(path.join(out,`${id}.log`),output);
    if(failed.status===0||!output.includes(standalone[0])||!output.includes(id==='R7shape'?'shape syntax must be refused':'AssertionError'))
      throw new Error(`${id} did not fail its standalone oracle: ${output}`);
    console.log(`${id} expected standalone failure: ${standalone[1]}`);
    return;
  }
  repack({[name === 'renderer.js' ? 'NATIVE_REPORT_RENDERER' : name === 'inline-formatting.js' ? 'NATIVE_REPORT_INLINE' : name === 'source.mjs' ? 'NATIVE_REPORT_SOURCE' : 'NATIVE_REPORT_SURFACE']:mutated});
  const failed = run(path.join(poc,'editor-eight.cjs'),[],{EIGHT_CASE:test,EIGHT_OUT:path.join(out,id)});
  fs.writeFileSync(path.join(out,`${id}.log`),failed.stdout+'\n'+failed.stderr);
  const report = JSON.parse(fs.readFileSync(path.join(out,id,`${test}.json`),'utf8'));
  const assertion = report.error?.includes('AssertionError');
  const evidence = {
    R1middle: () => report.warning === 'This edit cannot be applied safely in the rendered table. Use Edit Table or Advanced.' &&
      report.steps?.some(step=>step.label==='type in empty former bullet'&&step.state.warning),
    R1sole: () => report.caret?.html === '<br> after' && report.caret?.caret === 0 && report.source?.includes('<br>! after') === false,
    R2: () => report.result?.roots > 0 && report.result?.source?.includes('pending - D'),
    R3: () => report.items?.some(item => item.label === 'Confirm the document opened in Reading.' &&
      item.roots > 0 && item.exact && item.target === false),
    R4: () => report.toolbarAttempt && report.before?.li === 'LI' && report.before?.text === '' &&
      report.sourceBefore?.includes('-\n') && report.after?.warning === 'This list change would alter protected Markdown. Use Advanced.' &&
      report.afterSource === report.beforeSource && report.afterSource !== report.baseline,
    R5: () => report.initial?.undoDisabled === false && report.initial?.redoDisabled === false,
    R6: () => report.steps?.some(step => step.label === 'enter-3' && step.roots > 0),
    R7: () => report.steps?.some(step => step.label === 'undo-2' && step.roots > 0),
    R7redo: () => report.steps?.some(step => step.label === 'redo-1' && step.roots > 0),
    R7image: () => report.steps?.some(step => step.label === 'undo' && step.roots > 0 && step.outer > 1000),
    R7mermaid: () => report.steps?.some(step => step.label === 'undo' && step.roots > 0 && step.outer > 1000),
    R7list: () => report.steps?.some(step => step.label === 'undo' && step.outer >= 900),
    R7spacing: () => report.state?.box === 'INPUT' && report.state?.spacing !== ' ',
    R7src: () => report.after === './markaloo-logo.png' &&
      (report.undo !== 'markaloo-logo.png' || report.redo !== './markaloo-logo.png'),
    R8: () => report.selected && report.delta?.some(delta => delta.before?.includes('Undo.\n\n') && delta.after?.includes('Undo.\n\n\n')),
    N1: () => report.steps?.some(step=>step.roots>0),
    N2: () => report.steps?.some(step=>step.roots>0),
    N4: () => report.warning==='This Markdown change is ambiguous. Use Advanced in Markaloo.',
    N5: () => report.steps?.some(step=>step.label==='toolbar'&&step.roots>0),
    N6: () => report.steps?.some(step=>step.label==='last'&&step.roots>0),
  }[id]();
  if (failed.status === 0 || !failed.stdout.includes(`FAIL ${test}`) || !assertion || !evidence)
    throw new Error(`${id} did not fail its product oracle: ${failed.stdout}\n${failed.stderr}`);
  console.log(`${id} expected native failure: ${test}`);
} finally {
  fs.copyFileSync(backup,archive);
  if(standalone) fs.writeFileSync(testSource,testOriginal);
}
