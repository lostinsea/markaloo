'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const q = JSON.stringify;

const title = 'Markaloo Visual Stress Document';
const fixtureHash = 'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300';
const assets = {
  'markaloo-file.png': [109363, '7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d'],
  'markaloo-icon.png': [238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
  'markaloo-logo.png': [238151, 'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989'],
};
const cases = new Set(['R1', 'R2-delete', 'R2-backspace', 'R3-key', 'R4-entry', 'R4-raw',
  'R5-enter', 'R5-final-backspace', 'R5-first-key', 'R5-forward-delete', 'R6-end-enter',
  'R6-end-key', 'R6-mid-enter', 'R6-mid-key', 'R7-bullet', 'R7-numbered', 'R7-enter', 'R7-key']);
const bullet = 'Bullet 050: inspect this entry before moving to the next block.';
const cellText = 'Duplicate row 001, field 01, review state pending';
const row2 = 'Duplicate row 002, field 01, review state pending';
const hash = value => createHash('sha256').update(value).digest('hex');
const occurrence = (source, text, index) => {
  let at = -1;
  for (let i = 0; i <= index; i++) {
    at = source.indexOf(text, at + 1);
    if (at < 0) throw new Error(`Missing fixture occurrence ${index}: ${text}`);
  }
  return at;
};

module.exports = async ({ win, evidence, fixture, action, open, page, frame, waitPage, pointer, click, shortcut, exact, screenshot }) => {
  const id = process.env.MARKALOO_TIMING_CASE;
  if (!cases.has(id)) throw new Error(`Missing or unknown MARKALOO_TIMING_CASE: ${String(id)}`);
  assert.ok(typeof evidence === 'string' && path.isAbsolute(evidence), 'timing evidence must be an absolute path');
  const checkout = path.resolve(__dirname, '../..');
  const relative = path.relative(checkout, path.resolve(evidence));
  assert.ok(relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative),
    'timing evidence must be outside the checkout');
  assert.ok(typeof fixture === 'string' && path.isAbsolute(fixture), 'canonical fixture must be an absolute path');
  fs.mkdirSync(evidence, { recursive: true });
  const zoom = process.env.MARKALOO_INSTALLED_140_CONTROL === '100' ? 100 : 140;
  const receipt = { case: id, zoom, fixture, fixtureHash, compositor: 'UNVERIFIED: DOM, RAF and screenshot capture are separate',
    phases: [], status: 'UNVERIFIED' };
  receipt.samples = receipt.phases;
  const stamp = () => fs.writeFileSync(path.join(evidence, 'timing-case.json'), JSON.stringify(receipt, null, 2));
  const capture = async (row, phase) => {
    const name = `timing-${id}-${zoom}-${phase}.png`;
    const start = Date.now();
    try {
      await screenshot(name);
      row.screenshot = name;
      row.screenshotMs = Date.now() - start;
      row.screenshotBytes = fs.statSync(path.join(evidence, name)).size;
      assert.ok(row.screenshotBytes > 0, `empty screenshot: ${name}`);
    } catch (error) {
      row.screenshotError = error.stack;
      throw error;
    } finally { stamp(); }
  };
  const ready = `!readingRenderCompletion && !loadingScreen.classList.contains('active') &&
    visualRendered?.source===window.CustomTabs.snapshotExactEditorContent()`;
  const wait = (label, predicate, timeout = 12000) => waitPage(`${id}: ${label}`, `(${ready}) && (${predicate})`, timeout);
  const data = () => page(`({generation:typeof renderGeneration==='number'?renderGeneration:null,
    visualGeneration:typeof visualRendered?.generation==='number'?visualRendered.generation:null,
    owner:visualSurface?.owner??null,sequence:typeof fileOpenSequence==='number'?fileOpenSequence:null,
    validation:document.querySelector('#wysiwyg-surface [role=status]')?.dataset.validation??null,
    warning:document.querySelector('#wysiwyg-surface [role=status]')?.textContent??null,
    focus:document.activeElement?.tagName??null,focusText:document.activeElement?.textContent?.slice(0,150)??null,
    selection:getSelection().toString().slice(0,150),advanced:!!document.querySelector('#editorPanel')?.getClientRects().length,
    r7:window.CustomTabs.snapshotExactEditorContent().includes('QA140')?
      window.CustomTabs.snapshotExactEditorContent().slice(window.CustomTabs.snapshotExactEditorContent().indexOf('QA140')-30,
        window.CustomTabs.snapshotExactEditorContent().indexOf('QA140')+100):null})`);
  const sourceState = async () => {
    const source = await exact();
    return { sourceHash: hash(source), sourceBytes: Buffer.byteLength(source),
      sourceMatchesFixture: source === fixtureSource };
  };
  const select = async (host, offset, end = offset) => {
    await page(`(() => {
      const host=${host};
      if (!host?.isContentEditable || !viewer.contains(host)) throw new Error('Missing editable host: '+${q(host)});
      host.scrollIntoView({block:'center',behavior:'instant'}); host.focus({preventScroll:true});
      const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT), text=walker.nextNode();
      if (text ? Math.max(${offset},${end})>text.length : ${offset}!==0 || ${end}!==0)
        throw new Error('Missing text point: '+${q(host)});
      const node=text??host, selection=getSelection(); selection.setBaseAndExtent(node,${offset},node,${end});
      if (document.activeElement!==host || selection.anchorNode!==node || selection.focusNode!==node ||
          selection.anchorOffset!==${offset} || selection.focusOffset!==${end}) throw new Error('Selection did not take');
    })()`);
    await frame();
  };
  const find = (selector, text) => `([...viewer.querySelectorAll(${q(selector)})].find(n=>n.textContent===${q(text)}))`;
  const listHost = text => `(() => { const row=${find('li', text)};
    return row?.isContentEditable?row:row?.querySelector(':scope > span[contenteditable=true]'); })()`;
  const prose = `visualRendered.blocks.find(b=>b.type==='paragraph' && b.from===${q('PASSAGE')})?.body`;
  const table = `viewer.querySelectorAll('table')[1]`;
  const cell = `(${table})?.querySelector('td')`;
  const second = `(${table})?.querySelectorAll('td')[3]`;
  const visible = `!!document.querySelector('#editorPanel')?.getClientRects().length`;
  const advancedFocus = `document.activeElement===markdownEditor`;
  const focusText = text => `document.activeElement?.isContentEditable && document.activeElement.textContent===${q(text)}`;
  const focusList = text => `document.activeElement?.closest('li') &&
    document.activeElement.textContent===${q(text)}`;
  const focusGap = `document.activeElement?.classList.contains('wysiwyg-gap')`;
  const ordered = text => `(() => { const host=${listHost(text)}; return host?.closest('li')?.parentElement.tagName==='OL' &&
    host===document.activeElement; })()`;
  const bulletP = text => `document.activeElement?.tagName==='P' && document.activeElement.textContent===${q(text)}`;
  let fixtureSource, passage, passageAt;
  const native = async (target, count = 1) => {
    await win.webContents.sendInputEvent({ type: 'mouseMoved', ...target });
    await win.webContents.sendInputEvent({ type: 'mouseDown', ...target, button: 'left', clickCount: count });
    await win.webContents.sendInputEvent({ type: 'mouseUp', ...target, button: 'left', clickCount: count });
  };
  const key = async (keyCode) => shortcut(keyCode);
  const insert = async text => win.webContents.insertText(text);
  const setupCell = async (expression, text, all = false) => {
    if (!await page(`(${expression})?.isContentEditable`)) {
      const point = await page(`(() => { const c=${expression}; if(!c) throw new Error('Missing table cell');
        c.scrollIntoView({block:'center',behavior:'instant'});const r=document.createRange();r.setStart(c.firstChild,2);
        r.collapse(true);const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2}; })()`);
      await native(point);
      await wait('native table cell owner', `(${expression})?.isContentEditable`);
    }
    await page(`(() => { const c=${expression}; if(!c || c.textContent!==${q(text)})
      throw new Error('Missing exact table cell'); c.scrollIntoView({block:'center',behavior:'instant'});
      c.focus({preventScroll:true}); if(!c.isContentEditable) throw new Error('Table cell did not become editable');
      if(${all}) getSelection().selectAllChildren(c);
      else {const n=c.firstChild;getSelection().setBaseAndExtent(n,0,n,${text.length});}
      if(document.activeElement!==c || getSelection().toString()!==${q(text)}) throw new Error('Whole cell not selected'); })()`);
    await frame();
  };
  const setupBullet = async () => {
    await select(listHost(bullet), bullet.length);
    assert.equal(await page(`(${listHost(bullet)})?.closest('li')?.parentElement.tagName`), 'UL');
  };
  const setupEnterBullet = async () => {
    await setupBullet();
    await key('Enter');
    await wait('new editable empty bullet', focusList(''));
  };
  const setupBulletChar = async text => {
    await setupEnterBullet();
    await insert(text);
    await wait('seeded new bullet character', focusList(text));
  };
  const setupMappedChar = async text => {
    await setupAdvanced();
    const source = await exact(), at = occurrence(source, bullet, 0);
    await page(`markdownEditor.setSelectionRange(${at},${at + bullet.length});markdownEditor.focus()`);
    await insert(text);
    await wait('seeded mapped bullet character', `!!${find('li', text)}`);
    await pointer('#exitEditBtn', { scroll: false });
    await wait('mapped bullet returns to Visual', `!${visible} && !!(${listHost(text)})`);
  };
  const setupProse = async (mid) => {
    const host = prose.replace(q('PASSAGE'), String(passageAt));
    assert.ok(passage.indexOf('checkpoint 03') > 0, 'middle paragraph split exists');
    const offset = mid ? passage.indexOf('checkpoint 03') + 5 : passage.length;
    assert.ok(offset > 0 && offset < passage.length || !mid && offset === passage.length, 'passage caret exists');
    await select(host, offset);
    assert.equal(await page(`(${host})?.textContent`), passage);
    return { host, offset, suffix: passage.slice(offset) };
  };
  const setupProseKey = async mid => {
    const setup = await setupProse(mid);
    await key('Enter');
    await wait('paragraph split owner', mid ? `document.activeElement?.tagName==='P' &&
      document.activeElement.textContent===${q(setup.suffix)} && getSelection().isCollapsed &&
      getSelection().focusOffset===0` : focusGap);
    return setup;
  };
  const setupR3 = async () => {
    const target = await page(`(() => { const c=${second}; if(!c || c.textContent!==${q(row2)})
      throw new Error('Missing R3 table cell'); c.scrollIntoView({block:'center',behavior:'instant'});
      const r=document.createRange();r.setStart(c.firstChild,2);r.collapse(true);const b=r.getBoundingClientRect();
      return {x:b.left,y:b.top+b.height/2}; })()`);
    await native(target);
    await wait('R3 native cell owner', `(${second})?.isContentEditable`);
    await setupCell(second, row2);
    await pointer(action('bullet'), { scroll: false });
    await wait('R3 list selection', `(${second})?.querySelector('li')`);
    await page(`(() => { const c=${second}, n=c.querySelector('li'); if(!n) throw new Error('Missing R3 item');
      const h=n.closest('[contenteditable=true]')??n; h.focus({preventScroll:true});
      const t=n.firstChild; getSelection().collapse(t,t.length); })()`);
    await frame();
    await key('Enter');
    await wait('R3 Enter leaves a line', `(${second})?.querySelectorAll('li').length>=2`);
    await pointer(action('bullet'), { scroll: false });
    await wait('R3 immediate line owner', `(${second})?.isContentEditable &&
      !getSelection().focusNode?.parentElement?.closest('li')`);
  };
  const setupAdvanced = async () => {
    if (!await page(visible)) {
      if (id === 'R4-raw') {
        await page(`(()=>{const c=${cell};if(!c)throw new Error('Missing R4 raw table');
          c.scrollIntoView({block:'center',behavior:'instant'});})()`);
        await frame();
      }
      await pointer(action('advanced'), { scroll: false });
    }
    if (id === 'R4-raw' && !await page(advancedFocus)) await page('markdownEditor.focus()');
    await wait('Advanced native input', `${visible} && ${advancedFocus}`, 24000);
    if (id === 'R4-raw' && !await page('editorScroll.readySource(window.CustomTabs.snapshotExactEditorContent())')) {
      const point = await page(`(()=>{const r=markdownEditor.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
      await win.webContents.sendInputEvent({ type: 'mouseWheel', ...point, deltaY: 1 });
      await wait('R4 ready raw map', 'editorScroll.readySource(window.CustomTabs.snapshotExactEditorContent())', 24000);
    }
  };
  const setupR7 = async level => {
    const host = prose.replace(q('PASSAGE'), String(passageAt));
    await select(host, passage.length);
    await key('Enter');
    await wait('R7 new paragraph gap', focusGap);
    await insert('QA140 left');
    await wait('R7 left text', focusText('QA140 left'));
    await pointer(action('bullet'), { scroll: false });
    await wait('R7 left list', `!!(${listHost('QA140 left')})?.closest('li')`);
    await select(listHost('QA140 left'), 'QA140 left'.length);
    await key('Enter');
    await wait('R7 middle empty item', focusList(''));
    await insert('QA140 middle');
    await wait('R7 middle text', focusList('QA140 middle'));
    await select(listHost('QA140 middle'), 'QA140 middle'.length);
    await key('Enter');
    await wait('R7 right empty item', focusList(''));
    await insert('QA140 right');
    await wait('R7 right text', focusList('QA140 right'));
    await select(listHost('QA140 middle'), 5);
    if (level >= 1) {
      await pointer(action('bullet'), { scroll: false });
      await wait('R7 bullet removed', `!!${find('p[contenteditable=true]', 'QA140 middle')}`);
    }
    if (level >= 2) {
      await pointer(action('ordered'), { scroll: false });
      await wait('R7 ordered owner', `(${listHost('QA140 middle')})?.closest('li')?.parentElement.tagName==='OL'`);
    }
    if (level >= 3) {
      await select(listHost('QA140 middle'), 'QA140 middle'.length);
      await key('Enter');
      await wait('R7 ordered empty continuation', focusList(''));
    }
  };
  const arm = async (row, predicate, milestones = {}) => {
    await page(`(async () => {
      const module=await import('marked');
      const lexers=[...new Set([typeof marked==='undefined'?null:marked.Lexer,module.Lexer])].filter(Boolean);
      const state={start:performance.now(),dom:null,raf:null,settled:null,events:[],lex:[],milestones:{},eventStart:null,
        generation:typeof renderGeneration==='number'?renderGeneration:null};
      const restore=lexers.map(Lexer=>{const lex=Lexer.prototype.lex;
        Lexer.prototype.lex=function(text,...args){state.lex.push(typeof text==='string'?text.length:null);
          return lex.call(this,text,...args);}; return ()=>{Lexer.prototype.lex=lex;};});
      const predicate=()=>{try{return !!(${predicate});}catch{return false;}};
      const settled=()=>{try{return !!(${ready}) && predicate();}catch{return false;}};
      const checks={${Object.entries(milestones).map(([key, expression]) =>
        `${q(key)}:()=>!!(${expression})`).join(',')}};
      if(predicate()) throw new Error('Timing predicate was already true before native input');
      let framePending=false, stopped=false;
      const tick=()=>{if(stopped)return; const now=performance.now();
        for(const [key,check] of Object.entries(checks)) if(state.milestones[key]==null) {
          try{if(check())state.milestones[key]=now-state.start;}catch{}
        }
        if(state.dom==null && predicate()) {
          state.dom=now-state.start;
          requestAnimationFrame(()=>{if(!stopped)state.raf=performance.now()-state.start;});
        }
        if(state.settled==null && settled()) state.settled=now-state.start;
        if(!framePending && (state.raf==null || state.settled==null)) {
          framePending=true; requestAnimationFrame(()=>{framePending=false;tick();});
        }
      };
      const observer=new MutationObserver(tick);
      observer.observe(document,{subtree:true,childList:true,characterData:true,attributes:true});
      const listen=event=>{
        const row={type:event.type,trusted:event.isTrusted,at:performance.now()-state.start,target:event.target?.id??event.target?.tagName??null,
          key:event.key??null,inputType:event.inputType??null,data:event.data??null};
        state.events.push(row);
        if(event.isTrusted && state.eventStart==null &&
            ['mousedown','keydown','beforeinput'].includes(event.type)) state.eventStart=performance.now()-state.start;
        if(row.type==='beforeinput') queueMicrotask(()=>{row.prevented=event.defaultPrevented;});
        if(row.type!=='mousemove' && row.type!=='mouseover' && row.type!=='mouseout') queueMicrotask(tick);
      };
      const eventNames=['mousedown','mouseup','click','keydown','keyup','beforeinput','input','focusin'];
      for(const name of eventNames) document.addEventListener(name,listen,true);
      state.result=()=>({domMs:state.dom,rafMs:state.raf,settledMs:state.settled,milestones:state.milestones,
        eventStartMs:state.eventStart,domFromEventMs:state.dom!=null&&state.eventStart!=null?state.dom-state.eventStart:null,
        rafFromEventMs:state.raf!=null&&state.eventStart!=null?state.raf-state.eventStart:null,
        events:state.events.slice(),lex:state.lex.slice(),
        renderGeneration:typeof renderGeneration==='number'?renderGeneration:null,
        generationDelta:typeof renderGeneration==='number'&&state.generation!=null?renderGeneration-state.generation:null});
      state.done=()=>state.dom!=null && state.raf!=null && state.settled!=null;
      state.stop=()=>{stopped=true;observer.disconnect();for(const name of eventNames)document.removeEventListener(name,listen,true);
        restore.forEach(fn=>fn());};
      window.timingMatrix=state; tick();
    })()`);
    row.armed = true;
  };
  const timed = async (row, operation, predicate, milestones) => {
    if (id === 'R4-entry') await page(`(()=>{if(window.r4Wrapped)return;window.r4Wrapped=true;window.r4Timings=[];
      const timer=window.setTimeout;window.setTimeout=function(callback,delay,...args){const start=performance.now();
        if(![80,100,700].includes(delay))return timer.call(this,callback,delay,...args);
        return timer.call(this,(...values)=>{window.r4Timings.push({name:'timer',delay,ms:performance.now()-start});return callback(...values);},delay,...args);};
      for(const name of ['switchVisualPresentation','startAdvancedPlacement','renderAdvancedPlacement','positionPresentationViewport']){
        const fn=window[name];if(typeof fn!=='function')continue;window[name]=function(...args){const start=performance.now();
          try{return fn.apply(this,args);}finally{window.r4Timings.push({name,ms:performance.now()-start});}};
      }
      for(const [object,name] of [[visualSurface,'hide'],[editorScroll,'enter']]){
        const fn=object[name];object[name]=function(...args){const start=performance.now();
          try{return fn.apply(this,args);}finally{window.r4Timings.push({name,ms:performance.now()-start});}};
      }})()`);
    await arm(row, predicate, milestones);
    row.wall = { start: Date.now() };
    try {
      await operation();
      row.wall.dispatchMs = Date.now() - row.wall.start;
      await waitPage(`${id}: DOM and RAF`, 'window.timingMatrix?.done()===true', 12000);
      row.wall.completionMs = Date.now() - row.wall.start;
      const timing = await page('window.timingMatrix.result()');
      assert.ok(Number.isFinite(timing.domMs) && timing.domMs >= 0, 'missing DOM timing');
      assert.ok(Number.isFinite(timing.rafMs) && timing.rafMs >= timing.domMs, 'missing independent RAF timing');
      assert.ok(Number.isFinite(timing.settledMs) && timing.settledMs >= timing.domMs, 'missing exact projection timing');
      assert.ok(timing.events.some(event => event.trusted), 'trusted native action did not reach the renderer');
      Object.assign(row, timing, { dom: timing.domMs, raf: timing.rafMs, observed: row.wall.completionMs,
        generation: timing.generationDelta });
      if (id === 'R4-entry') row.r4 = await page('window.r4Timings');
      const state = await data();
      row.state = state;
      assert.equal(await page(predicate), true, 'action predicate did not hold');
      if (id === 'R4-entry') {
        assert.ok(timing.events.some(event => event.type === 'click' && event.trusted), 'Advanced native click absent');
        assert.ok(timing.milestones.visible >= 0 && timing.milestones.focus >= 0, 'Advanced milestones absent');
      } else if (id === 'R7-bullet' || id === 'R7-numbered') {
        assert.ok(timing.events.some(event => event.type === 'click' && event.trusted), 'toolbar native click absent');
      } else if (id === 'R5-enter' || id === 'R6-end-enter' || id === 'R6-mid-enter' || id === 'R7-enter') {
        assert.ok(timing.events.some(event => event.type === 'keydown' && event.trusted && event.key === 'Enter'),
          'missing trusted Enter keydown');
      } else {
        const type = id === 'R2-delete' || id === 'R5-forward-delete' ? 'deleteContentForward' :
          id === 'R2-backspace' || id === 'R5-final-backspace' ? 'deleteContentBackward' :
          'insertText';
        assert.ok(timing.events.some(event => event.type === 'beforeinput' && event.trusted && event.inputType === type),
          `missing trusted ${type}`);
      }
    } catch (error) {
      try { row.diagnostics = await page('window.timingMatrix?.result?.()'); } catch {}
      throw error;
    } finally {
      try { await page('window.timingMatrix?.stop?.()'); } catch {}
    }
  };
  const reset = async () => {
    for (let i = 0; i < 30; i++) {
      if (await exact() === fixtureSource) break;
      const before = await exact();
      if (await page(visible)) {
        await shortcut('Z', ['ctrl']);
      } else {
        const available = await page(`!document.querySelector(${q(action('undo'))})?.disabled &&
          !!document.querySelector(${q(action('undo'))})`);
        assert.ok(available, `reset cannot undo action ${id} (${i})`);
        await pointer(action('undo'), { scroll: false });
      }
      await waitPage(`${id}: reset Undo ${i}`, `window.CustomTabs.snapshotExactEditorContent()!==${q(before)}`, 8000);
      await wait('reset Visual owner', 'true', 24000);
    }
    assert.equal(await exact(), fixtureSource, 'reset did not restore exact fixture');
    if (await page(visible) && id !== 'R4-raw') {
      if (id === 'R4-entry') await wait('Advanced split settled before reset', 'contentWrapper.classList.contains("split-view")', 24000);
      await pointer('#exitEditBtn', { scroll: false });
    }
    if (id !== 'R4-raw') await wait('reset Visual presentation', `!${visible}`, 24000);
    await page(`getSelection().removeAllRanges(); if(document.activeElement instanceof HTMLElement) document.activeElement.blur(); void 0`);
    await frame();
    assert.equal(await page('hasUnsavedChanges'), false, 'reset must leave the canonical fixture clean');
  };
  const prepare = async () => {
    if (id === 'R2-delete' || id === 'R2-backspace') {
      await setupCell(cell, cellText, true);
      return `(${cell})?.textContent===''`;
    }
    if (id === 'R3-key') {
      await setupR3();
      return `(${second})?.textContent.includes('Q') && !getSelection().focusNode?.parentElement?.closest('li')`;
    }
    if (id === 'R4-entry') {
      await page(`(() => { const c=${cell}; if(!c || c.textContent!==${q(cellText)}) throw new Error('Missing R4 table');
        c.scrollIntoView({block:'center',behavior:'instant'}); })()`);
      await frame();
      return `${visible} && ${advancedFocus}`;
    }
    if (id === 'R4-raw') {
      await setupAdvanced();
      const raw = await exact(), at = occurrence(raw, cellText, 1);
      await page(`(() => { const c=${cell}; if(!c || c.textContent!==${q(cellText)}) throw new Error('Missing raw table');
        window.timingMatrixTable=c.closest('table'); markdownEditor.setSelectionRange(${at},${at+'Duplicate'.length});
        markdownEditor.focus(); if(markdownEditor.selectionStart!==${at}) throw new Error('Raw table selection did not take'); })()`);
      await frame();
      return `(${cell})?.textContent===${q(cellText.replace('Duplicate', 'Changed'))} &&
        (${cell})?.closest('table')===window.timingMatrixTable`;
    }
    if (id === 'R5-enter') {
      await setupBullet();
      return focusList('');
    }
    if (id === 'R5-first-key') {
      await setupMappedChar('Q');
      await select(listHost('Q'), 1);
      await key('Backspace');
      await wait('mapped empty bullet setup', focusList(''));
      return focusList('Q');
    }
    if (id === 'R5-final-backspace') {
      await setupMappedChar('Q');
      await select(listHost('Q'), 1);
      return focusList('');
    }
    if (id === 'R5-forward-delete') {
      await setupMappedChar('QX');
      await select(listHost('QX'), 1);
      return focusList('Q');
    }
    if (id.startsWith('R6-')) {
      const mid = id.startsWith('R6-mid');
      if (id.endsWith('key')) {
        const setup = await setupProseKey(mid);
        return mid ? `document.activeElement?.tagName==='P' && document.activeElement.textContent===${q('Q' + setup.suffix)}` :
          focusText('Q');
      }
      const setup = await setupProse(mid);
      return mid ? `document.activeElement?.tagName==='P' && document.activeElement.textContent===${q(setup.suffix)} &&
        getSelection().isCollapsed && getSelection().focusOffset===0` : focusGap;
    }
    if (id.startsWith('R7-')) {
      const level = id === 'R7-bullet' ? 0 : id === 'R7-numbered' ? 1 : id === 'R7-enter' ? 2 : 3;
      await setupR7(level);
      if (id === 'R7-enter') await select(listHost('QA140 middle'), 'QA140 middle'.length);
      return id === 'R7-bullet' ? bulletP('QA140 middle') : id === 'R7-numbered' ? ordered('QA140 middle') :
        id === 'R7-enter' ? focusList('') : focusList('Q');
    }
    throw new Error(`Action not implemented: ${id}`);
  };
  const operation = () => {
    if (id === 'R2-delete') return key('Delete');
    if (id === 'R2-backspace' || id === 'R5-final-backspace') return key('Backspace');
    if (id === 'R5-forward-delete') return key('Delete');
    if (id === 'R4-entry') return pointer(action('advanced'), { scroll: false });
    if (id === 'R4-raw') return insert('Changed');
    if (id === 'R7-bullet') return pointer(action('bullet'), { scroll: false });
    if (id === 'R7-numbered') return pointer(action('ordered'), { scroll: false });
    if (id === 'R5-enter' || id === 'R6-end-enter' || id === 'R6-mid-enter' || id === 'R7-enter') return key('Enter');
    if (id === 'R3-key' || id === 'R5-first-key' || id === 'R6-end-key' || id === 'R6-mid-key' || id === 'R7-key') return insert('Q');
    throw new Error(`Action missing: ${id}`);
  };
  const functional = async row => {
    const target = await page(`(() => { const c=${cell}; if(!c || c.textContent!==${q(cellText)}) throw new Error('Missing R1 table');
      c.scrollIntoView({block:'center',behavior:'instant'});const r=document.createRange();r.setStart(c.firstChild,2);
      r.collapse(true);const b=r.getBoundingClientRect();return {x:b.left,y:b.top+b.height/2}; })()`);
    await native(target);
    await native(target, 2);
    await frame();
    const selected = await page(`({selection:getSelection().toString(),dialog:tableCellDialog.open,text:(${cell})?.textContent})`);
    assert.deepEqual(selected, { selection: 'Duplicate', dialog: false, text: cellText });
    assert.equal(await exact(), fixtureSource);
    row.functional = selected;
  };
  try {
    assert.ok(win?.webContents && typeof pointer === 'function' && typeof shortcut === 'function' &&
      typeof win.webContents.insertText === 'function' && typeof screenshot === 'function', 'missing native action interface');
    const bytes = fs.readFileSync(fixture);
    assert.equal(bytes.length, 526366);
    assert.equal(hash(bytes), fixtureHash);
    fixtureSource = bytes.toString('utf8');
    receipt.sourceHash = hash(fixtureSource);
    receipt.fixtureInfo = { bytes: bytes.length, sha256: hash(bytes), assets: {} };
    for (const [name, [size, digest]] of Object.entries(assets)) {
      const file = path.join(path.dirname(fixture), name), data = fs.readFileSync(file);
      assert.equal(data.length, size);
      assert.equal(hash(data), digest);
      receipt.fixtureInfo.assets[name] = { bytes: size, sha256: digest };
    }
    passageAt = fixtureSource.indexOf('Passage 054, checkpoint 01');
    assert.ok(passageAt > 0);
    passage = fixtureSource.slice(passageAt).split('\n', 1)[0];
    assert.ok(passage.length > 500);
    await open(fixture, title);
    await page(`zoomLevel=${zoom}; updateZoom()`);
    await frame();
    const scale = await page(`({zoom:zoomLevel,css:getComputedStyle(viewer).zoom,dpr:devicePixelRatio,
      viewport:visualViewport.scale,width:innerWidth,height:innerHeight,screen:[screen.width,screen.height]})`);
    assert.equal(scale.zoom, zoom);
    assert.equal(scale.css, String(zoom / 100));
    assert.ok(Math.abs(scale.dpr - zoom / 100) < 0.02);
    receipt.scale = scale;
    await wait('initial exact Visual owner', 'true', 24000);
    assert.equal(await exact(), fixtureSource, 'opened editor must own exact canonical source');
    if (id === 'R1') {
      const row = { phase: 'functional', status: 'UNVERIFIED' };
      receipt.phases.push(row);
      await functional(row);
      await capture(row, 'functional');
      row.status = 'PASS';
    } else {
      for (const phase of ['cold', 'warm']) {
        if (phase === 'warm') await reset();
        const row = { phase, status: 'UNVERIFIED' };
        receipt.phases.push(row);
        stamp();
        await wait('phase exact Visual owner', 'true', 24000);
        const predicate = await prepare();
        row.setup = await data();
        Object.assign(row.setup, await sourceState());
        const before = await exact();
        await timed(row, operation, predicate, id === 'R4-entry' ? { visible, focus: advancedFocus } : {});
        row.after = await data();
        Object.assign(row.after, await sourceState());
        if (id === 'R4-raw') {
          assert.equal(await page('editorScroll.readySource(window.CustomTabs.snapshotExactEditorContent())'), true,
            'Raw edit must rebase the current scroll map');
        }
        if (id === 'R4-entry' || id === 'R6-end-enter') {
          assert.equal(await exact(), before, 'entry or empty paragraph gap must preserve exact source');
        }
        else assert.notEqual(await exact(), before, 'timed action must change exact source');
        if (id === 'R2-delete' || id === 'R2-backspace') {
          const at = occurrence(fixtureSource, cellText, 1);
          assert.equal(await exact(), fixtureSource.slice(0, at) + fixtureSource.slice(at + cellText.length));
        }
        if (id === 'R4-raw') {
          const at = occurrence(fixtureSource, cellText, 1);
          assert.equal(await exact(), fixtureSource.slice(0, at) + 'Changed' + fixtureSource.slice(at + 'Duplicate'.length));
        }
        await capture(row, phase);
        row.status = 'PASS';
        stamp();
      }
    }
    receipt.status = 'PASS';
    stamp();
    return [true];
  } catch (error) {
    receipt.status = 'FAIL';
    receipt.error = error.stack;
    const row = receipt.phases.at(-1);
    if (row) {
      row.status = 'FAIL';
      row.error = error.stack;
      try { await capture(row, `${row.phase}-failure`); } catch {}
    }
    stamp();
    console.error(`${id}: ${error.stack}`);
    return [false];
  }
};
