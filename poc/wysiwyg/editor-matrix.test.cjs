'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const registry = require('./editor-matrix.json');
const matrix = require('./editor-matrix.cjs');

const scenario = registry.scenarios.find(item => item.name === 'new-table-start');
const sample = { label: 'start', outer: 10, mutation: 3, anyMutation: 2, targetMutation: 4,
  targetMounted: true, target: true, hit: true, raf: 8, roots: 0, mutationTimeout: false };
const passing = () => ({ name: scenario.name, status: 'PASS', steps: [sample] });

test('matrix artifacts replace atomically and remain parseable across refreshes', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'markaloo-matrix-'));
  try {
    const report = { version: 1, config: { zooms: [140], repeats: 1 }, entries: [] };
    matrix.refresh(report, out);
    report.status = 'BLOCKED';
    matrix.refresh(report, out);
    assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'matrix.json'), 'utf8')).status, 'PASS');
    assert.match(fs.readFileSync(path.join(out, 'matrix.md'), 'utf8'), /Native editor matrix/);
    assert.deepEqual(fs.readdirSync(out).sort(), ['matrix.json', 'matrix.md']);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('registry and filters reject missing and contradictory selections', () => {
  matrix.validateRegistry();
  assert.equal(matrix.select(matrix.options(['--case=new-table-start']))[0].name, scenario.name);
  assert.throws(() => matrix.select(matrix.options(['--case=does-not-exist'])), /Unknown name/);
  assert.throws(() => matrix.select(matrix.options(['--family=history', '--case=new-table-start'])), /no scenarios/);
  assert.throws(() => matrix.options(['--zoom=140,140']), /distinct/);
  assert.throws(() => matrix.options(['--repeats=0']), /Repeats/);
  assert.throws(() => matrix.options(['--list', '--run']), /Choose/);
  const grid = matrix.requiredOperations('advanced-table-all');
  assert.equal(grid.length, 192);
  assert.equal(grid[0], '1-1');
  assert.equal(grid.at(-1), '12-16');
});

test('static list works without fixture, native executable, or sandbox', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'editor-matrix.cjs'), '--list', '--case=new-table-start'],
    { encoding: 'utf8', env: { ...process.env, MATRIX_WINDOWS_SANDBOX: '0' } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /new-table-start\s+table-raw/);
});

test('registry cases and timing helpers resolve at harness top level', () => {
  const file = path.join(__dirname, 'editor-eight.cjs');
  const original = fs.readFileSync(file, 'utf8');
  const code = original.replace('main().catch(e=>{console.error(e);process.exitCode=1;});',
    'globalThis.inventory={names:[...cases.keys()],timed:typeof timed,noMutation:typeof timedWithoutMutation};');
  assert.notEqual(code, original, 'harness entrypoint must be isolated without running native code');
  const context = { require, __dirname, process, console, setTimeout, clearTimeout, Buffer };
  vm.runInNewContext(code, context, { filename: file });
  assert.equal(context.inventory.timed, 'function');
  assert.equal(context.inventory.noMutation, 'function');
  for (const item of registry.scenarios.filter(item => item.performance !== 'planned')) {
    assert.ok(context.inventory.names.includes(item.name), item.name);
  }
});

test('native harness verifies visible click hits, Visual host readiness and list endpoint geometry', () => {
  const source = fs.readFileSync(path.join(__dirname, 'editor-eight.cjs'), 'utf8');
  assert.match(source, /document\.elementFromPoint\(x,y\)/);
  assert.match(source, /p\.visible&&!p\.disabled&&p\.hit/);
  assert.match(source, /browserCommand\('Browser\.setWindowBounds'/);
  assert.match(source, /measured\.width>=900&&measured\.height>=600/);
  assert.match(source, /\/json\/version/);
  assert.match(source, /row\.error=diagnostic\(e\)/);
  assert.match(source, /Visual bindings/);
  assert.match(source, /viewer\.querySelector\("\[contenteditable=true\]"\)/);
  assert.match(source, /s\.currentCSSZoom\|\|1/);
  assert.match(source, /b\.y<b\.inner\.height/);
  assert.match(source, /if\(!await page\('isEditMode'\)\) await click\('#openEditorBtn'\)/);
  assert.doesNotMatch(source, /await click\('#toggleEdit'\)/);
  assert.match(source, /row\.endpoint\.corrected=await witness\(\)/);
  assert.match(source, /point\.logical,label\.length/);
  assert.match(source, /Emulation\.setDeviceMetricsOverride/);
  assert.match(source, /let frames=8/);
  assert.match(source, /wait\('Advanced layout settled','!editorPanel\.classList\.contains\("visual-advanced-opening-panel"\)'\)/);
  assert.match(source, /actionOuter:actionEnd-actionStart/);
  assert.match(source, /assert\.equal\(wrappedEmptyListEnd\(row\.endpoint\.end,label\),true/);
});

test('empty list End correction requires mounted, collapsed, wrapped glyph geometry', () => {
  const file=path.join(__dirname,'editor-eight.cjs'),original=fs.readFileSync(file,'utf8');
  const code=original.replace('main().catch(e=>{console.error(e);process.exitCode=1;});','globalThis.probe=wrappedEmptyListEnd;');
  const context={require,__dirname,process,console,setTimeout,clearTimeout,Buffer};
  vm.runInNewContext(code,context,{filename:file});
  const point={inside:true,active:true,collapsed:true,logical:52,previous:{top:100,height:20},next:{top:120,height:20},caret:{top:100,height:20}};
  const label='x'.repeat(63);
  assert.equal(context.probe(point,label),true);
  for(const change of [{inside:false},{active:false},{collapsed:false},{logical:1},{logical:63},
    {previous:null},{next:{top:100,height:20}},{caret:{top:120,height:20}},{caret:{top:100,height:0}}]) {
    assert.equal(!!context.probe({...point,...change},label),false,JSON.stringify(change));
  }
});

test('matrix reports requested viewport and each native trial viewport', () => {
  const previous=process.env.EIGHT_VIEWPORT;
  try {
    delete process.env.EIGHT_VIEWPORT;
    assert.equal(matrix.options([]).viewport,null);
    process.env.EIGHT_VIEWPORT='1008x681';
    assert.equal(matrix.options([]).viewport,'1008x681');
    process.env.EIGHT_VIEWPORT='899x681';
    assert.throws(()=>matrix.options([]),/EIGHT_VIEWPORT/);
  } finally {
    if(previous===undefined)delete process.env.EIGHT_VIEWPORT;else process.env.EIGHT_VIEWPORT=previous;
  }
  const report={status:'PASS',config:{zooms:[140],repeats:1,viewport:'1008x681'},entries:[]};
  assert.match(matrix.markdown(report),/Viewport override: 1008x681/);
  assert.match(matrix.markdown({...report,config:{...report.config,viewport:null}}),/Viewport override: default guest\/host viewport/);
  const source=fs.readFileSync(path.join(__dirname,'editor-matrix.cjs'),'utf8');
  assert.match(source,/if \(row\.viewport\) record\.viewport = row\.viewport/);
});

test('first duplicate table R1 is a permanent native matrix case', () => {
  const item = registry.scenarios.find(entry => entry.name === 'table-middle-empty-r1');
  assert.equal(item.family, 'table-visual');
  assert.equal(item.maxRoots, 0);
  assert.deepEqual(registry.scenarioOperations[item.name], ['type']);
  assert.deepEqual(registry.scenarioOperations['table-middle-empty-r1-second'], ['type']);
  assert.deepEqual(item.diagnosticOperations, ['remaining']);
  assert.equal(item.inputSequence, 'Trying to type here');
  const source = fs.readFileSync(path.join(__dirname, 'editor-eight.cjs'), 'utf8');
  assert.match(source, /table-middle-empty-r1/);
  assert.match(source, /for\(const index of \[0,1\]\)/);
  assert.match(source, /querySelectorAll\("table"\)\[\$\{index\}\]\.rows\[1\]\.cells\[2\]/);
  assert.match(source, /Trying to type here/);
  assert.match(source, /button:'left',buttons:1/);
  assert.match(source, /row\.press=attempt\.press/);
  assert.match(source, /row\.diagnostics=\[compact\(rest\)\]/);
  assert.match(source, /requestAnimationFrame\(\(\)=>requestAnimationFrame\(\(\)=>item\.raf=performance\.now\(\)\)\)/);
  assert.match(source, /type==='beforeinput'&&!e\.defaultPrevented/);
  assert.match(source, /start:e\.timeStamp/);
  assert.doesNotMatch(source, /start:performance\.now\(\)/);
});

test('R1 calibrates trusted glyph endpoints without relaxing exact selection', () => {
  const file=path.join(__dirname,'editor-eight.cjs'),original=fs.readFileSync(file,'utf8');
  const from=original.indexOf('const page = async expression => {'),end=original.indexOf('\n};',from)+3;
  assert.ok(from>=0&&end>from);
  const code=(original.slice(0,from)+'const page = expression => globalThis.fakePage(expression);'+original.slice(end))
    .replace('main().catch(e=>{console.error(e);process.exitCode=1;});','globalThis.probe=r1DragPoint;');
  let expression;
  const context={require,__dirname,process,console,setTimeout,clearTimeout,Buffer,fakePage:async value=>{expression=value;return 'probe';}};
  vm.runInNewContext(code,context,{filename:file});
  const run=async (end=false, affinity=false)=>{
    await context.probe('cell',end?24:19,end);
    const text={nodeType:3,data:'Duplicate row 001, field 03, review state pending',length:49};
    const cell={contains:target=>target===cell,scrollIntoView(){}};
    const range=()=>{let from=0,to=0;return {setStart(n,o){from=o;},setEnd(n,o){to=o;},collapse(){to=from;},
      getBoundingClientRect(){return from===to?{left:800,right:800,top:100,bottom:120,height:20}:{left:800,right:812,top:100,bottom:120,height:20};}};};
    const document={createTreeWalker:()=>{let done=false;return {nextNode:()=>done?null:(done=true,text)};},createRange:range,
      elementFromPoint:()=>cell,caretPositionFromPoint:(x)=>({offsetNode:text,offset:affinity&&x===798?20:affinity&&x===799?19:affinity&&x===812?25:end?(x===810?24:25):(x===798?19:20)})};
    const native={cell,document,NodeFilter:{SHOW_TEXT:4},Node:{TEXT_NODE:3},Math};
    return vm.runInNewContext(expression,native);
  };
  return (async()=>{
    const a=await run(),b=await run(true);
    assert.equal(a.chosen.offset,19);assert.equal(b.chosen.offset,24);
    assert.equal(a.chosen.delta,-2);assert.equal(b.chosen.delta,-2);
    const hostedStart=await run(false,true),hostedEnd=await run(true,true);
    assert.equal(hostedStart.chosen.offset,19);assert.equal(hostedEnd.chosen.offset,24);
    assert.ok(hostedStart.chosen.delta>=-2);assert.ok(hostedEnd.chosen.delta<=0);
    assert.match(original,/row\.selection\?\.selection,'field'/);
    assert.doesNotMatch(original.slice(original.indexOf("for(const index of [0,1]) cases.set")),/getSelection\(\)\.removeAllRanges\(\)/);
    assert.match(original,/whiteSpace:'break-spaces'/);
    assert.match(original,/button:'none',buttons:1/);
    assert.match(original,/y=Math\.round\(g\.top\+g\.height\/2\)/);
  })();
});

test('R1 gates every trusted key and retains its aggregate as diagnostic only', () => {
  const item = registry.scenarios.find(entry => entry.name === 'table-middle-empty-r1');
  const second = registry.scenarios.find(entry => entry.name === 'table-middle-empty-r1-second');
  const sequence = [...item.inputSequence];
  const inputs = sequence.map((data, index) => ({ key: data.toLowerCase(), data, trusted: true, beforeTrusted: true, boundary: 'beforeinput', prevented: true,
    start: index * 100, before: index * 100 + 1, end: index * 100 + 2, raf: index * 100 + 18 }));
  const row = { name: item.name, status: 'PASS', steps: [{ ...sample, label: 'type' }], inputTiming: inputs,
    diagnostics: [{ ...sample, label: 'remaining', outer: 1900, raf: 1800 }] };
  assert.equal(matrix.assess(row, 0, item).status, 'PASS');
  assert.equal(matrix.assess({ ...row, name: second.name }, 0, second).status, 'PASS');
  assert.equal(matrix.assess({ ...row, steps: [{ ...sample, label: 'type', outer: 1000 }] }, 0, item).performance, 'FAIL');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 18 ? { ...input, end: input.start + 1000, raf: input.start + 1001 } : input) }, 0, item).performance, 'FAIL');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 18 ? { ...input, raf: input.start + 1000 } : input) }, 0, item).performance, 'FAIL');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 4 ? { ...input, trusted: false } : input) }, 0, item).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 4 ? { ...input, prevented: false } : input) }, 0, item).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 4 ? { ...input, boundary: 'input', inputTrusted: true } : input) }, 0, item).status, 'PASS');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.slice(1) }, 0, item).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, inputTiming: inputs.map((input, i) => i === 6 ? { ...input, data: 'x' } : input) }, 0, item).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, diagnostics: [] }, 0, item).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, diagnostics: [{ ...row.diagnostics[0], roots: 1 }] }, 0, item).status, 'BLOCKED');
  const entry = { name: item.name, zoom: 140, family: item.family, location: item.location, oracle: item.oracle,
    policy: item.performance, maxRoots: 0, operations: ['type'], diagnosticOperations: item.diagnosticOperations, inputSequence: item.inputSequence,
    reasons: [], stats: [], runs: [{ phase: 'cold', repeat: 1, inputTiming: inputs, diagnostics: row.diagnostics }] };
  const report = { status: 'PASS', config: { zooms: [140], repeats: 1 }, entries: [entry] };
  assert.match(matrix.markdown(report), /Diagnostic only \(not a gated operation\): remaining/);
  assert.match(matrix.markdown(report), /1900\/1900\/1900/);
  assert.match(matrix.markdown(report), /1800\/1800\/1800/);
});

test('explicit target waits past unrelated mutation', async () => {
  const file = path.join(__dirname, 'editor-eight.cjs');
  let code = fs.readFileSync(file, 'utf8');
  const from = code.indexOf('const page = async expression => {'), end = code.indexOf('\n};', from) + 3;
  assert.ok(from >= 0 && end > from);
  code = code.slice(0, from) + 'const page = expression => globalThis.fakePage(expression);' + code.slice(end);
  code = code.replace('main().catch(e=>{console.error(e);process.exitCode=1;});', 'globalThis.testStep=step;');
  const state = { qaEight: [] };
  let targetObserved = false;
  let rootCount = 0, connected = true;
  class FakeObserver {
    constructor(callback) { this.callback = callback; }
    observe() {
      setTimeout(() => {
        targetObserved = true;
        state.qaEight.push({ targetHit: true, t: 12 });
        this.callback();
      }, 15);
    }
    disconnect() {}
  }
  const fakePage = async expression => {
    if (expression === 'performance.now()') return 0;
    if (expression.startsWith('window.qaEight=[];')) { state.qaEight = []; return; }
    if (expression.includes('const explicit=true')) return true;
    if (expression.startsWith('new Promise(resolve=>{let done=false')) {
      return vm.runInNewContext(expression, {
        window: state, viewer: {}, MutationObserver: FakeObserver, setTimeout, clearTimeout,
        performance: { now: () => targetObserved ? 12 : 1 }
      });
    }
    if (expression.startsWith('new Promise(resolve=>requestAnimationFrame')) return 20;
    if (expression === 'window.CustomTabs.snapshotExactEditorContent()') return 'after';
    if (expression.includes('visualRendered?.source')) return true;
    if (expression.startsWith('({roots:window.qaEight.filter')) {
      return { roots: rootCount, target: connected, hit: targetObserved, text: 'after', anyAt: 1, targetAt: targetObserved ? 12 : null };
    }
    throw Error(`Unexpected expression: ${expression}`);
  };
  const context = { require, __dirname, process, console, setTimeout, clearTimeout, Buffer, fakePage };
  vm.runInNewContext(code, context, { filename: file });
  const result = await context.testStep('target', async () => {
    state.qaEight.push({ targetHit: false, t: 1 });
  }, null, { expression: 'viewer.querySelector("td")', expected: 'after' });
  assert.equal(targetObserved, true);
  assert.equal(result.anyMutation, 1);
  assert.equal(result.targetMutation, 12);
  rootCount = 210; connected = false; targetObserved = false;
  const observation = await context.testStep('target', async () => {
    state.qaEight.push({ targetHit: false, t: 1 });
  }, null, { expression: 'viewer.querySelector("td")', observationOnly: true });
  assert.equal(observation.roots, 210);
  assert.equal(observation.target, false);
  assert.equal(observation.hit, true);
  targetObserved = false;
  const slow = await context.testStep('target', async () => {
    state.qaEight.push({ targetHit: false, t: 1 });
  }, null, { expression: 'viewer.querySelector("td")', expected: 'after' });
  assert.equal(slow.roots, 210);
  assert.equal(slow.source, 'after');
  assert.equal(slow.expectText, true);
});

test('structural witness expressions compile and retain their evidence', async () => {
  const file = path.join(__dirname, 'editor-eight.cjs');
  let code = fs.readFileSync(file, 'utf8');
  const from = code.indexOf('const page = async expression => {'), end = code.indexOf('\n};', from) + 3;
  assert.ok(from >= 0 && end > from);
  code = code.slice(0, from) + 'const page = expression => globalThis.fakePage(expression);' + code.slice(end);
  code = code.replace('main().catch(e=>{console.error(e);process.exitCode=1;});',
    'globalThis.probes={codeWitness,mediaWitness,emptyListWitness,newFirstListWitness,listReplacement,paragraphWitness};');
  let currentSource = 'expected-source';
  const fakePage = async expression => {
    new vm.Script(expression);
    if (expression === 'window.CustomTabs.snapshotExactEditorContent()') return currentSource;
    if (expression.includes("kind:'contextual-code'")) return {
      kind:'contextual-code', operation:'code', marker:'Passage 002, checkpoint 01:', originalTag:'P',
      originalDetached:true,replacementTag:'PRE',mounted:true,distinct:true,count:1,contentExact:true
    };
    if (expression.includes("kind:'contextual-media'")) return {
      kind:'contextual-media',media:'image',index:0,attribute:'title',expected:'Local logoQ',forbidden:null,
      value:'Local logoQ',originalDetached:true,mounted:true,distinct:true,originalTag:'IMG',replacementTag:'IMG'
    };
    if (expression.includes("kind:'empty-list-toolbar'")) return {
      kind:'empty-list-toolbar',caseName:'empty-bullet',originalTag:'LI',originalDetached:true,distinct:true,
      neighborText:'Bullet 008: inspect this entry before moving to the next block.',neighborMounted:true,
      activeMounted:true,caretCollapsed:true,caretInActive:true
    };
    if (expression.includes("kind:'new-first-list'")) return {
      kind:'new-first-list',caseName:'new-first-bullet',originalTag:'P',originalDetached:true,
      replacementTag:'P',mounted:true,distinct:true,emptyItem:true,caretCollapsed:true,caretInItem:true,caretOffset:0
    };
    if (expression.includes("kind:'anchored-list-edit'")) return {
      kind:'anchored-list-edit',caseName:'contextual-plain-list',operation:'type',marker:'AlQpha',mode:'exact',
      count:1,originalTag:'UL',originalDetached:true,replacementTag:'UL',mounted:true,distinct:true,
      itemText:'AlQpha',nextText:'Beta',followingText:'Gamma',childCount:3,caretCollapsed:true,caretOffset:3
    };
    if (expression.includes("kind:'paragraph-history'")) return {
      kind:'paragraph-history',caseName:'contextual-paragraph-2',operation:'undo',marker:'Passage 002, checkpoint 01:',
      count:1,originalTag:'P',originalDetached:true,replacementTag:'P',mounted:true,distinct:true,
      text:'Passage 002, checkpoint 01: text',expectedText:'Passage 002, checkpoint 01: text'
    };
    throw Error(`Unexpected expression: ${expression}`);
  };
  const context = { require, __dirname, process, console, setTimeout, clearTimeout, Buffer, fakePage };
  vm.runInNewContext(code, context, { filename: file });
  const item = { marker:'Passage 002, checkpoint 01:', text:'Passage 002, checkpoint 01: text' };
  assert.equal((await context.probes.codeWitness(item,'code',true)).sourceExact,true);
  assert.equal((await context.probes.mediaWitness('image',0,'Local logoQ',true,'title')).sourceExact,true);
  const sampleReceipt={receipt:{}};
  await context.probes.emptyListWitness({name:'empty-bullet'},sampleReceipt,'expected-source',
    'Bullet 008: inspect this entry before moving to the next block.');
  assert.equal(sampleReceipt.receipt.replacement.sourceExact,true);
  const before='This is a test\n\nThis is a tes\ntere';
  currentSource='This is a test\n-\nThis is a tes\ntere';
  const listReceipt={};
  await context.probes.newFirstListWitness({name:'new-first-bullet'},listReceipt,before,'bullet');
  assert.equal(listReceipt.replacement.sourceBoundaryExact,true);
  currentSource='expected-source';
  const edit={label:'type',source:'expected-source',receipt:{}};
  await context.probes.listReplacement({name:'contextual-plain-list'},edit,'expected-source','AlQpha','UL',
    {children:3,next:'Beta',following:'Gamma',caret:3});
  assert.equal(edit.receipt.replacement.sourceExact,true);
  assert.equal((await context.probes.paragraphWitness('contextual-paragraph-2','undo',item.marker,item.text,true)).sourceExact,true);
});

test('padding probe selects a hit-tested bottom cell edge with an end caret', () => {
  const file=path.join(__dirname,'editor-eight.cjs'),original=fs.readFileSync(file,'utf8');
  const code=original.replace('main().catch(e=>{console.error(e);process.exitCode=1;});','globalThis.probe=probeCellPadding;');
  assert.notEqual(code,original);
  const text={nodeName:'#text',length:5},cell={tagName:'TD',id:'',className:'',cellIndex:2,textContent:'hello',
    getBoundingClientRect:()=>({left:595,right:873,top:362,bottom:495,width:278,height:133}),
    contains:node=>node===text};
  cell.closest=()=>cell;
  const overlay={tagName:'DIV',id:'',className:'table-column-handle',closest:()=>null};
  let blocked=false,caretOffset=5,popup=false;
  const document={
    createTreeWalker:()=>{let used=false;return {nextNode:()=>used?null:(used=true,text)};},
    createRange:()=>{let offset=0;return {setStart(){},collapse(){},getBoundingClientRect:()=>({left:740,right:740,top:450,bottom:470,height:20}),
      selectNodeContents(){},setEnd(_node,value){offset=value;},toString:()=>cell.textContent.slice(0,offset)};},
    elementFromPoint:(x)=>blocked||x>860?overlay:cell,
    elementsFromPoint:(x)=>[blocked||x>860?overlay:cell],
    caretPositionFromPoint:()=>({offsetNode:text,offset:caretOffset}),
    querySelector:()=>({open:popup})
  };
  const context={require,__dirname,process,console,setTimeout,clearTimeout,Buffer,document,NodeFilter:{SHOW_TEXT:4},
    innerWidth:1200,innerHeight:900,getComputedStyle:()=>({paddingBottom:'12',paddingLeft:'12',
      borderBottomWidth:'0',borderLeftWidth:'0',borderRightWidth:'0'})};
  vm.runInNewContext(code,context,{filename:file});
  const result=context.probe(cell,5);
  assert.equal(result.chosen.kind,'bottom');
  assert.equal(result.chosen.x,734);
  assert.equal(result.chosen.y,489);
  assert.equal(result.chosen.hit.tag,'TD');
  assert.equal(result.chosen.caret.textOffset,5);
  blocked=true;
  const covered=context.probe(cell,5);
  assert.equal(covered.chosen,null);
  assert.equal(covered.candidates[0].hit.className,'table-column-handle');
  blocked=false;caretOffset=3;
  const differentPrediction=context.probe(cell,5);
  assert.equal(differentPrediction.chosen.kind,'bottom');
  assert.equal(differentPrediction.chosen.caret.textOffset,3);
  caretOffset=5;popup=true;
  assert.equal(context.probe(cell,5).popup,true);
});

test('functional result and performance gate require real complete samples', () => {
  assert.equal(matrix.assess(passing(), 0, scenario).status, 'PASS');
  assert.equal(matrix.assess(null, 0, scenario).status, 'FAIL');
  assert.equal(matrix.assess(passing(), 1, scenario).status, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), name: 'other' }, 0, scenario).status, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, raf: undefined }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, outer: 1000 }] }, 0, scenario).performance, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, roots: 1 }] }, 0, scenario).performance, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, roots: 2 }] }, 0, { ...scenario, maxRoots: 2 }).performance, 'PASS');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, roots: 3 }] }, 0, { ...scenario, maxRoots: 2 }).performance, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, mutationTimeout: true }] }, 0, scenario).performance, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, targetMutation: 1000 }] }, 0, scenario).performance, 'FAIL');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, targetMutation: null }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, hit: false }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, targetMounted: false }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, target: false }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, expectText: true, expectedText: 'expected', text: 'wrong' }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, label: 'other' }] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [sample, sample] }, 0, scenario).status, 'BLOCKED');
  assert.equal(matrix.assess(passing(), 0, { ...scenario, performance: 'unmeasured' }).status, 'BLOCKED');
  const perfOnly = { ...passing(), status: 'FAIL', functionalVerified: true, failureKind: 'performance',
    error: 'enter roots=210', steps: [{ ...sample, roots: 210 }] };
  const classified = matrix.assess(perfOnly, 1, scenario);
  assert.equal(classified.functional, 'PASS');
  assert.equal(classified.performance, 'FAIL');
  assert.match(classified.reasons[0], /roots=210/);
  assert.equal(matrix.assess({ ...perfOnly, functionalVerified: false }, 1, scenario).functional, 'FAIL');
});

test('removed targets require case-specific structural evidence', () => {
  const task = registry.scenarios.find(item => item.name === 'new-advanced-roundtrip-task');
  const proof = { kind: 'task-enter', count: 1, mounted: true, text: 'Confirm the document opened in Reading.',
    checked: true, distinct: true, originalDetached: true, sourceExact: true, caretExact: true };
  const enter = { ...sample, label: 'enter', target: false, replacement: proof };
  const row = { name: task.name, status: 'PASS', steps: [enter, { ...sample, label: 'visual' }] };
  assert.equal(matrix.assess(row, 0, task).status, 'PASS');
  for (const change of [{ mounted: false }, { text: 'other' }, { checked: false },
    { distinct: false }, { sourceExact: false }, { caretExact: false }]) {
    assert.equal(matrix.assess({ ...row, steps: [{ ...enter, replacement: { ...proof, ...change } }, row.steps[1]] }, 0, task).status, 'BLOCKED');
  }
  const gap = registry.scenarios.find(item => item.name === 'new-gap-bullet');
  const deletion = { kind: 'selection-deletion', sourceExact: true, selection: ['This is a test', 'This is a tes', 'tere'],
    markerMounted: true, markerText: 'Passage 065, checkpoint 01: review', caretCollapsed: true, caretBoundary: true };
  const deletedRow = { name: gap.name, status: 'PASS', steps: [{ ...sample, label: 'Backspace', target: false, replacement: deletion }] };
  assert.equal(matrix.assess(deletedRow, 0, gap).status, 'PASS');
  assert.equal(matrix.assess({ ...deletedRow, steps: [{ ...deletedRow.steps[0], replacement: { ...deletion, caretBoundary: false } }] }, 0, gap).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...passing(), steps: [{ ...sample, target: false, replacement: deletion }] }, 0, scenario).status, 'BLOCKED');
});

test('structural replacements require the exact case, operation and mounted witness', () => {
  const common = { originalDetached: true, distinct: true, mounted: true, sourceExact: true };
  const labels = ['sdfdsaf','sadfasdf','sdfsadf','dasfasdf','sdfsdaf','sdfsdaf','sdfasdf','sadfasdfds'];
  const examples = [
    ['contextual-code-2','code',{...common,kind:'contextual-code',operation:'code',marker:'Passage 002, checkpoint 01:',originalTag:'P',replacementTag:'PRE',count:1,contentExact:true}],
    ['contextual-code-90','undo',{...common,kind:'contextual-code',operation:'undo',marker:'Passage 090, checkpoint 01:',originalTag:'PRE',replacementTag:'P',count:1,contentExact:true}],
    ['contextual-code-2','redo',{...common,kind:'contextual-code',operation:'redo',marker:'Passage 002, checkpoint 01:',originalTag:'P',replacementTag:'PRE',count:1,contentExact:true}],
    ['empty-bullet','toolbar',{kind:'empty-list-toolbar',caseName:'empty-bullet',originalTag:'LI',originalDetached:true,distinct:true,neighborText:'Bullet 008: inspect this entry before moving to the next block.',neighborMounted:true,activeMounted:true,caretCollapsed:true,caretInActive:true,sourceExact:true}],
    ['empty-numbered','toolbar',{kind:'empty-list-toolbar',caseName:'empty-numbered',originalTag:'LI',originalDetached:true,distinct:true,neighborText:'Step 008: record the editing result and check Undo.',neighborMounted:true,activeMounted:true,caretCollapsed:true,caretInActive:true,sourceExact:true}],
    ['empty-second-child','toolbar',{kind:'empty-list-toolbar',caseName:'empty-second-child',originalTag:'LI',originalDetached:true,distinct:true,neighborText:'Second',neighborMounted:true,activeMounted:true,caretCollapsed:true,caretInActive:true,sourceExact:true}],
    ['empty-first-link','toolbar',{kind:'empty-list-toolbar',caseName:'empty-first-link',originalTag:'LI',originalDetached:true,distinct:true,neighborTag:'A',neighborText:'Link',neighborMounted:true,activeMounted:true,caretCollapsed:true,caretInActive:true,sourceExact:true}],
    ['new-first-bullet','toolbar',{kind:'new-first-list',caseName:'new-first-bullet',originalTag:'LI',originalDetached:true,distinct:true,mounted:true,replacementTag:'P',emptyItem:true,caretCollapsed:true,caretInItem:true,caretOffset:0,sourceBoundaryExact:true}],
    ['new-first-numbered','toolbar',{kind:'new-first-list',caseName:'new-first-numbered',originalTag:'P',originalDetached:true,distinct:true,mounted:true,replacementTag:'OL',emptyItem:true,caretCollapsed:true,caretInItem:true,caretOffset:0,sourceBoundaryExact:true}],
    ['numbered-eight','delete',{kind:'numbered-deletion',caseName:'numbered-eight',originalTag:'OL',originalDetached:true,distinct:true,marker:'Passage 039, checkpoint 01:',markerMounted:true,caretCollapsed:true,caretInside:true,caretBoundary:true,sourceExact:true,selection:labels}],
    ['numbered-eight-visual','delete',{kind:'numbered-deletion',caseName:'numbered-eight-visual',originalTag:'OL',originalDetached:true,distinct:true,marker:'Passage 038, checkpoint 01',markerMounted:true,caretCollapsed:true,caretInside:true,caretBoundary:true,sourceExact:true,selection:labels}],
    ['loose-list-eof','enter',{...common,kind:'loose-eof-enter',originalTag:'UL',replacementTag:'UL',count:1,emptyCaret:true}],
    ['contextual-image-first','image',{...common,kind:'contextual-media',media:'image',index:0,attribute:'title',expected:'Local logoQ',forbidden:null,value:'Local logoQ',originalTag:'IMG',replacementTag:'IMG'}],
    ['contextual-image-last','undo',{...common,kind:'contextual-media',media:'image',index:3,attribute:'title',expected:'Local logo',forbidden:null,value:'Local logo',originalTag:'IMG',replacementTag:'IMG'}],
    ['contextual-image-path','image',{...common,kind:'contextual-media',media:'image',index:0,attribute:'data-original-src',expected:'./markaloo-logo.png',forbidden:null,value:'./markaloo-logo.png',originalTag:'IMG',replacementTag:'IMG'}],
    ['contextual-mermaid-duplicate','undo',{...common,kind:'contextual-media',media:'mermaid',index:1,attribute:'text',expected:'Reading',forbidden:'ReadingQ',value:'Reading',originalTag:'DIV',replacementTag:'DIV'}],
    ['contextual-mermaid-large','mermaid',{...common,kind:'contextual-media',media:'mermaid',index:2,attribute:'text',expected:'Intake check 00Q',forbidden:null,value:'Intake check 00Q',originalTag:'DIV',replacementTag:'DIV'}],
    ['contextual-mermaid-cylinder','mermaid',{...common,kind:'contextual-media',media:'mermaid',index:1,attribute:'text',expected:'Database replica',forbidden:null,value:'Database replica',originalTag:'DIV',replacementTag:'DIV'}],
    ['contextual-mermaid-parentheses','type',{...common,kind:'mermaid-error',index:1,originalTag:'DIV',replacementTag:'DIV',error:true}]
  ];
  for (const [name, label, proof] of examples) {
    const selected = registry.scenarios.find(item => item.name === name);
    const sampleItem = { label, mountedTarget: false, replacement: proof };
    assert.equal(matrix.validPostMutationTarget(selected, sampleItem), true, `${name}/${label}`);
    assert.equal(matrix.validPostMutationTarget(selected, { ...sampleItem, replacement: { ...proof, originalDetached: false } }), false, `${name}/${label} attached`);
    const sourceChange = proof.kind === 'new-first-list' ? { sourceBoundaryExact: false } : { sourceExact: false };
    assert.equal(matrix.validPostMutationTarget(selected, { ...sampleItem, replacement: { ...proof, ...sourceChange } }), false, `${name}/${label} source`);
    assert.equal(matrix.validPostMutationTarget({ name: 'new-table-start' }, sampleItem), false, `${name}/${label} wrong case`);
    assert.equal(matrix.validPostMutationTarget(selected, { ...sampleItem, label: 'unrelated' }), false, `${name}/${label} wrong operation`);
  }
});

test('anchored list, paragraph and table replacements reject unrelated detachments', () => {
  const common={originalDetached:true,distinct:true,mounted:true,sourceExact:true,count:1};
  const list=(name,operation,marker,tag,extra={})=>({...common,kind:'anchored-list-edit',caseName:name,operation,marker,
    mode:'exact',originalTag:tag,replacementTag:tag,itemText:marker,...extra});
  const bullet='Bullet 008: inspect this entry before moving to the next block.';
  const numbered='Step 008: record the editing result and check Undo.';
  const examples=[
    ['new-advanced-enter','enter',list('new-advanced-enter','enter',bullet,'UL',{mode:'prefix',rawCaretExact:true})],
    ['new-advanced-roundtrip-bullet','enter',list('new-advanced-roundtrip-bullet','enter',bullet,'UL',{mode:'prefix',rawCaretExact:true})],
    ['new-advanced-roundtrip-numbered','enter',list('new-advanced-roundtrip-numbered','enter',numbered,'OL',{mode:'prefix',rawCaretExact:true})],
    ['new-advanced-rich','enter',list('new-advanced-rich','enter','alpha','UL',{rawCaretExact:true,link:'/path',emoji:true})],
    ...['enter','first','last','undo','redo'].map(label=>['new-first-paragraph',label,
      list('new-first-paragraph',label,'This is a tes','UL',{nextText:['first','undo'].includes(label)?'Q':'',followingText:'tere'})]),
    ['new-numbered-unicode','unicode',list('new-numbered-unicode','unicode','é','OL',{childCount:1,caretCollapsed:true,caretOffset:1})],
    ['new-advanced-eof','type',list('new-advanced-eof','type','betaQ','UL',{childCount:2,previousText:'alpha',caretCollapsed:true,caretOffset:5})],
    ['contextual-plain-list','type',list('contextual-plain-list','type','AlQpha','UL',{childCount:3,nextText:'Beta',followingText:'Gamma',caretCollapsed:true,caretOffset:3})],
    ...[2,90].flatMap(number=>['undo','redo'].map(operation=>{
      const marker=`Passage ${operation==='redo'?'Q':''}${String(number).padStart(3,'0')}, checkpoint 01:`,text=marker+' text';
      return [`contextual-paragraph-${number}`,operation,{...common,kind:'paragraph-history',caseName:`contextual-paragraph-${number}`,
        operation,marker,originalTag:'P',replacementTag:'P',text,expectedText:text}];
    })),
    ['rendered-table-mixed','type',{...common,kind:'mixed-table-type',caseName:'rendered-table-mixed',operation:'type',
      table:1,row:1,column:2,originalTag:'TD',replacementTag:'TD',firstItem:'sdfsfddsQ',
      text:'Duplicate row 001, field 03, review state pendingsdfsfddsQ!iew state pending'}]
  ];
  for(const [name,label,proof] of examples){
    const scenario=registry.scenarios.find(item=>item.name===name),sampleItem={label,mountedTarget:false,replacement:proof};
    assert.equal(matrix.validPostMutationTarget(scenario,sampleItem),true,`${name}/${label}`);
    for(const change of [{originalDetached:false},{distinct:false},{mounted:false},{sourceExact:false},{caseName:'other'},{operation:'other'}])
      assert.equal(matrix.validPostMutationTarget(scenario,{...sampleItem,replacement:{...proof,...change}}),false,`${name}/${label}: ${JSON.stringify(change)}`);
    assert.equal(matrix.validPostMutationTarget({name:'new-table-start'},sampleItem),false,`${name}/${label}: wrong case`);
  }
  const [name,label,proof]=examples[0],selected=registry.scenarios.find(item=>item.name===name);
  const row={name,status:'PASS',steps:[{...sample,label,target:false,replacement:proof}]};
  assert.equal(matrix.assess(row,0,selected).status,'PASS');
  assert.equal(matrix.assess({...row,steps:[{...row.steps[0],replacement:{...proof,rawCaretExact:false}}]},0,selected).status,'BLOCKED');
});

test('timeout cleanup targets only the verified Electron tree and harness', () => {
  const identity = { runnerPid: 10, harnessPid: 20, nodeExe: 'C:\\qa\\node\\node.exe',
    appExe: 'C:\\qa\\app\\electron.exe', token: 'run-nonce' };
  const receipt = matrix.parseChildReceipt('@@EIGHT_CHILD_PID@@' +
    JSON.stringify({ pid: 30, parentPid: 20, executable: identity.appExe, token: identity.token }), identity);
  assert.equal(receipt.pid, 30);
  assert.equal(matrix.parseChildReceipt('@@EIGHT_CHILD_PID@@' +
    JSON.stringify({ ...receipt, token: 'wrong' }), identity), null);
  const item = (pid, parentPid, executable) => ({ pid, parentPid, executable, created: String(pid) });
  const snapshot = [
    item(20, 10, identity.nodeExe), item(30, 20, identity.appExe),
    item(31, 30, identity.appExe), item(32, 31, identity.appExe),
    item(40, 11, identity.appExe), item(41, 40, identity.appExe)
  ];
  const stopped = [];
  const result = matrix.cleanupOwnedProcesses(snapshot, identity, receipt, process => {
    stopped.push(process.pid); return 'stopped';
  });
  assert.deepEqual(stopped, [30, 32, 31, 20]);
  assert.equal(result.confirmed, true);
  assert.deepEqual(result.appPids, [30]);
  const failures = matrix.cleanupOwnedProcesses(snapshot, identity, receipt, process => {
    if (process.pid === 32) throw Error('identity changed');
    return 'stopped';
  });
  assert.equal(failures.confirmed, false);
  assert.deepEqual(failures.errors.map(error => error.pid), [32]);
  assert.ok(failures.outcomes.some(outcome => outcome.pid === 20));
  assert.equal(matrix.cleanupOwnedProcesses(snapshot, identity, receipt, () => 'unknown').confirmed, false);
  const reused = snapshot.map(process => process.pid === 30 ? { ...process, parentPid: 11 } : process);
  const safe = matrix.cleanupOwnedProcesses(reused, identity, receipt, () => 'stopped');
  assert.equal(safe.confirmed, false);
  assert.equal(safe.receiptMismatch, true);
  assert.deepEqual(safe.outcomes.map(outcome => outcome.pid), [20]);
  assert.throws(() => matrix.cleanupPlan(snapshot, { ...identity, runnerPid: 99 }, receipt), /ownership/);
});

test('timeout launch collects PID receipt and stops both processes', async () => {
  const child = new EventEmitter();
  child.pid = 22222;
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.unref = () => {};
  const app = 'C:\\qa\\app\\electron.exe', nonce = 'test-nonce', stopped = [];
  const snapshot = [
    { pid: child.pid, parentPid: process.pid, executable: process.execPath, created: 'one' },
    { pid: 33333, parentPid: child.pid, executable: app, created: 'two' }
  ];
  const run = matrix.launch({ EIGHT_EXE: app }, 20, {
    token: () => nonce, spawn: () => child, snapshot: () => snapshot,
    stop: process => {
      stopped.push(process.pid);
      if (process.pid === child.pid) setImmediate(() => child.emit('close', 1));
      return 'stopped';
    }
  });
  child.stdout.write('@@EIGHT_CHILD_PID@@' + JSON.stringify({
    pid: 33333, parentPid: child.pid, executable: app, token: nonce
  }) + '\n');
  const result = await run;
  assert.equal(result.timedOut, true);
  assert.equal(result.cleanup.confirmed, true);
  assert.equal(result.cleanup.receiptPid, 33333);
  assert.deepEqual(stopped, [33333, child.pid]);
});

test('timeout tracks the latest Electron process after a reopen', async () => {
  const child = new EventEmitter();
  child.pid = 22223;
  child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.unref = () => {};
  const app = 'C:\\qa\\app\\electron.exe', nonce = 'reopen-nonce', stopped = [];
  const snapshot = [
    { pid: child.pid, parentPid: process.pid, executable: process.execPath, created: 'one' },
    { pid: 44444, parentPid: child.pid, executable: app, created: 'two' }
  ];
  const run = matrix.launch({ EIGHT_EXE: app }, 20, {
    token: () => nonce, spawn: () => child, snapshot: () => snapshot,
    stop: process => {
      stopped.push(process.pid);
      if (process.pid === child.pid) setImmediate(() => child.emit('close', 1));
      return 'stopped';
    }
  });
  const line = pid => '@@EIGHT_CHILD_PID@@' + JSON.stringify({
    pid, parentPid: child.pid, executable: app, token: nonce
  }) + '\n';
  const receipts = line(33333) + line(44444);
  child.stdout.write(receipts.slice(0, 13));
  child.stdout.write(receipts.slice(13));
  const result = await run;
  assert.equal(result.cleanup.receiptPid, 44444);
  assert.equal(result.cleanup.confirmed, true);
  assert.deepEqual(stopped, [44444, child.pid]);
});

test('Windows cleanup stops an owned real process tree', { skip: process.platform !== 'win32', timeout: 90000 }, async () => {
  const bounded = (promise, ms) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('owned process did not respond')), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
  const script = `const {spawn}=require('node:child_process');
const app=spawn(process.execPath,['-e','setTimeout(()=>process.exit(0),15000)'],{stdio:'ignore'});
console.log(app.pid);setTimeout(()=>process.exit(0),15000);`;
  const child = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const closed = once(child, 'close');
  const [data] = await bounded(once(child.stdout, 'data'), 5000);
  const appPid = Number(String(data).trim());
  assert.ok(Number.isInteger(appPid) && appPid > 0);
  const identity = { runnerPid: process.pid, harnessPid: child.pid, nodeExe: process.execPath, appExe: process.execPath };
  const receipt = { pid: appPid };
  const result = matrix.cleanupOwnedProcesses(matrix.processSnapshot(), identity, receipt, matrix.stopVerifiedProcess);
  assert.equal(result.confirmed, true, JSON.stringify(result));
  assert.ok(result.outcomes.some(entry => entry.pid === appPid));
  assert.ok(result.outcomes.some(entry => entry.pid === child.pid));
  await bounded(closed, 5000);
});

test('hosted cleanup prefers pwsh and bounded PowerShell startup', () => {
  const source = fs.readFileSync(path.join(__dirname, 'editor-matrix.cjs'), 'utf8');
  assert.match(source, /process\.env\.EIGHT_POWERSHELL/);
  assert.match(source, /'pwsh\.exe' : 'powershell\.exe'/);
  assert.match(source, /timeout: 30000/);
});

test('only Windows Sandbox or Windows Actions are accepted', () => {
  const ci = { CI: 'true', GITHUB_ACTIONS: 'true' };
  assert.equal(matrix.environmentMode('win32', ci, 'runneradmin'), 'github-actions');
  assert.equal(matrix.environmentMode('linux', ci, 'runneradmin'), null);
  assert.equal(matrix.environmentMode('win32', { CI: 'true' }, 'runneradmin'), null);
  assert.equal(matrix.environmentMode('win32', {}, 'someone'), null);
  assert.equal(matrix.environmentMode('win32', { MATRIX_WINDOWS_SANDBOX: '1' }, 'WDAGUtilityAccount'), 'windows-sandbox');
});

test('cold and warm distributions remain separate and retain outliers and roots', () => {
  const entry = matrix.summaries([
    { phase: 'cold', repeat: 1, measurements: [sample] },
    { phase: 'warm', repeat: 2, measurements: [{ ...sample, outer: 5, roots: 1 }] },
    { phase: 'warm', repeat: 3, measurements: [{ ...sample, outer: 900, roots: 4 }] }
  ]);
  assert.equal(entry.length, 2);
  const warm = entry.find(item => item.phase === 'warm');
  assert.deepEqual(warm.stats.outer, { n: 2, p50: 5, p95: 900, max: 900 });
  assert.equal(warm.stats.roots.max, 4);
  assert.deepEqual(warm.samples.map(item => item.outer), [5, 900]);
  assert.equal(matrix.percentile([], 0.95), null);
});

test('warm priming has exact fixture and same app ownership; cold has no prime', () => {
  const warm = { appPid: 12, prime: { verified: true, fixtureHash: registry.fixture.sha256, appPid: 12 } };
  assert.equal(matrix.validPriming(warm, 'warm'), true);
  assert.equal(matrix.validPriming({ ...warm, prime: { ...warm.prime, appPid: 13 } }, 'warm'), false);
  assert.equal(matrix.validPriming({ ...warm, prime: { ...warm.prime, fixtureHash: 'wrong' } }, 'warm'), false);
  assert.equal(matrix.validPriming({ appPid: 12 }, 'warm'), false);
  assert.equal(matrix.validPriming({ appPid: 12 }, 'cold'), true);
  assert.equal(matrix.validPriming(warm, 'cold'), false);
});

test('only actual timing fields are sampled; missing fields block rather than disappear', () => {
  const result = matrix.extract({ steps: [
    { label: 'setup', state: {} },
    { label: 'history-noop', outer: 1, roots: 0, noHistory: true },
    sample,
    { label: 'bad', outer: 30, raf: 4, roots: 0 }
  ] });
  assert.equal(result.measurements.length, 1);
  assert.equal(result.incomplete, 1);
  assert.equal(result.measurements[0].mutation, 3);
  assert.equal(result.measurements[0].mountedTarget, true);
  const grid=matrix.extract({cells:[{...sample,label:undefined,row:1,column:2,text:'mounted cell text'}]});
  assert.equal(grid.measurements[0].label,'1-2');
  assert.equal(grid.measurements[0].text,'mounted cell text');
  const save = matrix.extract({ steps: [{ ...sample, mutation: null, mutationRequired: false }] });
  assert.equal(save.incomplete, 0);
  assert.equal(save.measurements[0].mutation, null);
  assert.equal(matrix.extract({ steps: [{ ...sample, mutation: null }] }).incomplete, 1);
  const saveScenario = registry.scenarios.find(item => item.name === 'save-roundtrip');
  const row = { name: saveScenario.name, status: 'PASS', steps: [
    { ...sample, label: 'edit' },
    { ...sample, label: 'save', mutation: null, targetMutation: null, mutationRequired: false }
  ] };
  assert.equal(matrix.assess(row, 0, saveScenario).status, 'PASS');
  assert.equal(matrix.assess({ ...row, steps: [row.steps[0]] }, 0, saveScenario).status, 'BLOCKED');
  assert.equal(matrix.assess({ ...row, steps: [row.steps[0], { ...row.steps[1], label: 'unknown' }] }, 0, saveScenario).status, 'BLOCKED');
});

test('aggregate distinguishes failure, missing repeats and planned coverage', () => {
  const entry = (policy, runs) => ({ policy, runs, reasons: [], stats: [] });
  const pass = { functional: 'PASS', performance: 'PASS', status: 'PASS', reasons: [], measurements: [] };
  const failPerf = { ...pass, performance: 'FAIL', status: 'FAIL' };
  const report = { config: { repeats: 2 }, entries: [
    entry('observed', [{...pass,phase:'cold',repeat:1},{...pass,phase:'cold',repeat:2},{...pass,phase:'warm',repeat:1},{...pass,phase:'warm',repeat:2}]),
    entry('observed', [{...failPerf,phase:'cold',repeat:1}]), entry('planned', [])
  ] };
  matrix.updateStatus(report);
  assert.equal(report.status, 'FAIL');
  assert.deepEqual(report.counts, { PASS: 1, FAIL: 1, BLOCKED: 1 });
  assert.equal(report.entries[1].functional, 'BLOCKED');
  assert.equal(report.entries[1].performance, 'FAIL');
  assert.match(report.entries[1].reasons[0], /Incomplete/);
  assert.equal(report.entries[2].functional, 'BLOCKED');
});

test('a cold trial cannot stand in for a warm trial', () => {
  const pass = { functional: 'PASS', performance: 'PASS', status: 'PASS', reasons: [], measurements: [], repeat: 1 };
  const report = { config: { repeats: 1 }, entries: [{ policy: 'observed', runs: [{ ...pass, phase: 'cold' }], reasons: [], stats: [] }] };
  matrix.updateStatus(report);
  assert.equal(report.status, 'BLOCKED');
  report.entries[0].runs.push({ ...pass, phase: 'warm' });
  matrix.updateStatus(report);
  assert.equal(report.status, 'PASS');
  report.entries[0].runs[1].phase = 'cold';
  matrix.updateStatus(report);
  assert.equal(report.status, 'BLOCKED');
});
