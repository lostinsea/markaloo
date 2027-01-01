'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const registry = require('./editor-matrix.json');

const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
const inside = (parent, child) => {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
};

function options(args) {
  const ci = process.env.CI === 'true' && process.env.GITHUB_ACTIONS === 'true';
  const localId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  const viewport = process.env.EIGHT_VIEWPORT || null;
  if (viewport) {
    const match = /^(\d+)x(\d+)$/.exec(viewport);
    if (!match || Number(match[1]) < 900 || Number(match[2]) < 600) throw Error('EIGHT_VIEWPORT must be WIDTHxHEIGHT (at least 900x600)');
  }
  const result = { mode: 'run', zooms: registry.zooms, repeats: 3, viewport,
    out: ci ? path.join('ci-test-results', 'editor-matrix') : path.join('tmp', 'editor-matrix', localId) };
  const seen = new Set();
  for (const arg of args) {
    const match = /^--(list|run|zoom|repeats|family|case|out)(?:=(.*))?$/.exec(arg);
    if (!match) throw Error(`Unknown option: ${arg}`);
    const [, key, value] = match;
    if (seen.has(key)) throw Error(`Duplicate option: --${key}`);
    seen.add(key);
    if (key === 'list' || key === 'run') {
      if (value !== undefined || seen.has(key === 'list' ? 'run' : 'list')) throw Error('Choose --list or --run');
      result.mode = key;
      continue;
    }
    if (!value) throw Error(`Missing value: --${key}`);
    if (key === 'zoom') {
      result.zooms = value.split(',').map(Number);
      if (!result.zooms.length || new Set(result.zooms).size !== result.zooms.length ||
          result.zooms.some(zoom => !registry.zooms.includes(zoom))) throw Error('Zooms must be distinct and supported: 140,100');
    } else if (key === 'repeats') {
      if (!/^[1-9]\d*$/.test(value) || Number(value) > 100) throw Error('Repeats must be an integer from 1 to 100');
      result.repeats = Number(value);
    } else if (key === 'family' || key === 'case') {
      result[key] = value.split(',');
      if (result[key].some(item => !item) || new Set(result[key]).size !== result[key].length) throw Error(`Invalid --${key}`);
    } else result.out = value;
  }
  return result;
}

function select(config) {
  const scenarios = registry.scenarios;
  for (const [field, values] of [['family', config.family], ['name', config.case]]) {
    for (const value of values || []) {
      if (!scenarios.some(item => item[field] === value)) throw Error(`Unknown ${field}: ${value}`);
    }
  }
  const selected = scenarios.filter(item => (!config.family || config.family.includes(item.family)) &&
    (!config.case || config.case.includes(item.name)));
  if (!selected.length) throw Error('Filters select no scenarios');
  return selected;
}

function requiredOperations(name) {
  const declared = registry.scenarioOperations[name];
  if (!Array.isArray(declared) || !declared.length) throw Error(`Missing operations for ${name}`);
  const expanded = declared.flatMap(label => label === 'grid:12x16' ?
    Array.from({ length: 12 }, (_, r) => Array.from({ length: 16 }, (_, c) => `${r + 1}-${c + 1}`)).flat() : [label]);
  if (expanded.some(label => typeof label !== 'string' || !label) || new Set(expanded).size !== expanded.length) {
    throw Error(`Invalid operations for ${name}`);
  }
  return expanded;
}

function validateRegistry() {
  const names = new Set();
  for (const item of registry.scenarios) {
    const policy = registry.performancePolicies[item.performance];
    if (!/^[a-z0-9-]+$/.test(item.name) || names.has(item.name) || !item.family ||
        !item.location || !item.oracle || !policy ||
        (item.maxRoots !== undefined && (!Number.isInteger(item.maxRoots) || item.maxRoots < 0)) ||
        (item.performance === 'observed' && (!Number.isFinite(policy.outerLtMs) || !Number.isFinite(policy.rafLtMs) ||
          !Number.isInteger(policy.maxRoots) || policy.maxRoots < 0)) ||
        (item.nonMutatingOperations !== undefined && (!Array.isArray(item.nonMutatingOperations) ||
          item.nonMutatingOperations.some(label => typeof label !== 'string' || !label))) ||
        (item.inputSequence !== undefined && (typeof item.inputSequence !== 'string' || !item.inputSequence.length)) ||
        (item.diagnosticOperations !== undefined && (!Array.isArray(item.diagnosticOperations) ||
          !item.diagnosticOperations.length || item.diagnosticOperations.some(label => typeof label !== 'string' || !label) ||
          new Set(item.diagnosticOperations).size !== item.diagnosticOperations.length)) ||
        (item.performance === 'planned' && !item.blocker)) throw Error(`Invalid scenario: ${item.name}`);
    const operations = requiredOperations(item.name);
    if ((item.nonMutatingOperations || []).some(label => !operations.includes(label))) throw Error(`Unknown nonmutating operation: ${item.name}`);
    if ((item.diagnosticOperations || []).some(label => operations.includes(label))) throw Error(`Diagnostic operation also gated: ${item.name}`);
    names.add(item.name);
  }
  if (Object.keys(registry.scenarioOperations).some(name => !names.has(name))) throw Error('Orphan operation registry entry');
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(p * sorted.length) - 1];
}

function extract(row) {
  const measurements = [];
  let incomplete = 0;
  for (const collection of ['steps', 'cells', 'rows', 'items', 'result']) {
    const value = row[collection];
    for (const [index, item] of (Array.isArray(value) ? value : value ? [value] : []).entries()) {
      if (!item || item.noHistory) continue;
      const outer = item.outer ?? item.ms;
      if (outer === undefined) continue;
      const values = [outer, item.raf, item.roots];
      if (values.some(n => !Number.isFinite(n) || n < 0) ||
          (item.mutation === null ? item.mutationRequired !== false : !Number.isFinite(item.mutation) || item.mutation < 0)) { incomplete++; continue; }
      measurements.push({
        label: String(item.label ?? (item.row !== undefined && item.column !== undefined ?
          `${item.row}-${item.column}` : item.text ?? item.row ?? item.column ?? index)),
        outer, mutation: item.mutation, raf: item.raf, roots: item.roots,
        actionOuter: item.actionOuter ?? null,
        rootLimit: item.rootLimit ?? null,
        mutationRequired: item.mutationRequired !== false,
        mutationTimeout: item.mutationTimeout ?? item.timeout ?? null,
        anyMutation: item.anyMutation ?? null, targetMutation: item.targetMutation ?? null,
        targetMounted: item.targetMounted ?? null, mountedTarget: item.target ?? null, targetHit: item.hit ?? null,
        expectText: item.expectText === true, expectedText: item.expectedText ?? null, text: item.text ?? null,
        replacement: item.replacement ?? null,
        fallback: item.fallback ?? null
      });
    }
  }
  return { measurements, incomplete };
}

function validPostMutationTarget(scenario, item) {
  if (item.mountedTarget === true) return true;
  if (item.mountedTarget !== false) return false;
  const proof = item.replacement;
  if (scenario.name === 'new-advanced-roundtrip-task' && item.label === 'enter') {
    return proof?.kind === 'task-enter' && proof.count === 1 && proof.mounted === true &&
      proof.text === 'Confirm the document opened in Reading.' && proof.checked === true &&
      proof.distinct === true && proof.originalDetached === true &&
      proof.sourceExact === true && proof.caretExact === true;
  }
  if ((scenario.name === 'new-gap-bullet' || scenario.name === 'new-gap-plain') && item.label === 'Backspace') {
    return proof?.kind === 'selection-deletion' && proof.sourceExact === true &&
      Array.isArray(proof.selection) && proof.selection.length === 3 &&
      proof.selection.every((value, i) => value === ['This is a test', 'This is a tes', 'tere'][i]) &&
      proof.markerMounted === true && typeof proof.markerText === 'string' &&
      proof.markerText.startsWith('Passage 065, checkpoint 01:') &&
      proof.caretCollapsed === true && proof.caretBoundary === true;
  }
  const common = proof?.originalDetached === true && proof.distinct === true &&
    proof.mounted === true && proof.sourceExact === true;
  const rawLists = {
    'new-advanced-enter': ['Bullet 008: inspect this entry before moving to the next block.','UL','prefix'],
    'new-advanced-roundtrip-bullet': ['Bullet 008: inspect this entry before moving to the next block.','UL','prefix'],
    'new-advanced-roundtrip-numbered': ['Step 008: record the editing result and check Undo.','OL','prefix'],
    'new-advanced-rich': ['alpha','UL','exact'],
    'new-advanced-structure': ['alpha','UL','exact']
  };
  const listSpec = rawLists[scenario.name];
  if (listSpec && item.label === 'enter') {
    return common && proof.kind === 'anchored-list-edit' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.marker === listSpec[0] && proof.mode === listSpec[2] &&
      proof.originalTag === listSpec[1] && proof.replacementTag === listSpec[1] && proof.count === 1 &&
      typeof proof.itemText === 'string' && (listSpec[2] === 'prefix' ? proof.itemText.startsWith(listSpec[0]) : proof.itemText === listSpec[0]) &&
      proof.rawCaretExact === true && (scenario.name !== 'new-advanced-rich' || proof.link === '/path' && proof.emoji === true);
  }
  if (scenario.name === 'new-first-paragraph' && ['enter','first','last','undo','redo'].includes(item.label)) {
    const next = item.label === 'first' || item.label === 'undo' ? 'Q' : '';
    return common && proof.kind === 'anchored-list-edit' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.marker === 'This is a tes' && proof.mode === 'exact' &&
      proof.originalTag === 'UL' && proof.replacementTag === 'UL' && proof.count === 1 &&
      proof.itemText === 'This is a tes' && proof.nextText === next && proof.followingText === 'tere';
  }
  const visualLists = {
    'new-numbered-unicode': ['unicode','é','OL',1,null,null,null,1],
    'new-numbered-special': ['special','-','OL',1,null,null,null,1],
    'new-advanced-eof': ['type','betaQ','UL',2,'alpha',null,null,5],
    'contextual-plain-list': ['type','AlQpha','UL',3,null,'Beta','Gamma',3]
  };
  const visualSpec = visualLists[scenario.name];
  if (visualSpec && item.label === visualSpec[0]) {
    return common && proof.kind === 'anchored-list-edit' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.marker === visualSpec[1] && proof.mode === 'exact' &&
      proof.originalTag === visualSpec[2] && proof.replacementTag === visualSpec[2] && proof.count === 1 &&
      proof.itemText === visualSpec[1] && proof.childCount === visualSpec[3] &&
      (visualSpec[4] === null || proof.previousText === visualSpec[4]) &&
      (visualSpec[5] === null || proof.nextText === visualSpec[5]) &&
      (visualSpec[6] === null || proof.followingText === visualSpec[6]) &&
      proof.caretCollapsed === true && proof.caretOffset === visualSpec[7];
  }
  if (scenario.name === 'advanced-list-sections' && item.label === 'Follow the [middle link][middle].') {
    return common && proof.kind === 'anchored-list-edit' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.marker === 'Follow the middle link.Q' &&
      proof.originalTag === 'UL' && proof.replacementTag === 'UL' && proof.count === 1 &&
      proof.itemText === 'Follow the middle link.Q' && proof.rawCaretExact === true;
  }
  const paragraphMatch = /^contextual-paragraph-(2|90)$/.exec(scenario.name);
  if (paragraphMatch && ['undo','redo'].includes(item.label)) {
    const number = paragraphMatch[1].padStart(3,'0'), marker = `Passage ${item.label === 'redo' ? 'Q' : ''}${number}, checkpoint 01:`;
    return common && proof.kind === 'paragraph-history' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.marker === marker && proof.originalTag === 'P' &&
      proof.replacementTag === 'P' && proof.count === 1 && typeof proof.text === 'string' &&
      proof.text.startsWith(marker) && proof.text === proof.expectedText;
  }
  if (scenario.name === 'rendered-table-mixed' && item.label === 'type') {
    return common && proof.kind === 'mixed-table-type' && proof.caseName === scenario.name &&
      proof.operation === item.label && proof.table === 1 && proof.row === 1 && proof.column === 2 &&
      proof.originalTag === 'TD' && proof.replacementTag === 'TD' && proof.firstItem === 'sdfsfddsQ' &&
      proof.text === 'Duplicate row 001, field 03, review state pendingsdfsfddsQ!iew state pending';
  }
  const codeMatch = /^contextual-code-(2|90)$/.exec(scenario.name);
  if (codeMatch && ['code','undo','redo'].includes(item.label)) {
    const oldTag = item.label === 'undo' ? 'PRE' : 'P', newTag = item.label === 'undo' ? 'P' : 'PRE';
    return common && proof.kind === 'contextual-code' && proof.operation === item.label &&
      proof.marker === `Passage ${codeMatch[1].padStart(3, '0')}, checkpoint 01:` &&
      proof.originalTag === oldTag && proof.replacementTag === newTag && proof.count === 1 && proof.contentExact === true;
  }
  const emptyNeighbors = {
    'empty-bullet': 'Bullet 008: inspect this entry before moving to the next block.',
    'empty-numbered': 'Step 008: record the editing result and check Undo.',
    'empty-second-child': 'Second', 'empty-first-link': 'Link'
  };
  if (Object.hasOwn(emptyNeighbors, scenario.name) && item.label === 'toolbar') {
    return proof?.kind === 'empty-list-toolbar' && proof.caseName === scenario.name &&
      proof.originalTag === 'LI' && proof.originalDetached === true && proof.distinct === true &&
      proof.neighborText === emptyNeighbors[scenario.name] && proof.neighborMounted === true &&
      (scenario.name !== 'empty-first-link' || proof.neighborTag === 'A') &&
      proof.activeMounted === true && proof.caretCollapsed === true && proof.caretInActive === true && proof.sourceExact === true;
  }
  if ((scenario.name === 'new-first-bullet' || scenario.name === 'new-first-numbered') && item.label === 'toolbar') {
    return proof?.kind === 'new-first-list' && proof.caseName === scenario.name && ['LI','P'].includes(proof.originalTag) &&
      proof.originalDetached === true && proof.distinct === true && proof.mounted === true &&
      proof.replacementTag === (scenario.name === 'new-first-bullet' ? 'P' : 'OL') &&
      proof.emptyItem === true && proof.caretCollapsed === true && proof.caretInItem === true &&
      proof.caretOffset === 0 && proof.sourceBoundaryExact === true;
  }
  if ((scenario.name === 'numbered-eight' || scenario.name === 'numbered-eight-visual') && item.label === 'delete') {
    const labels = ['sdfdsaf','sadfasdf','sdfsadf','dasfasdf','sdfsdaf','sdfsdaf','sdfasdf','sadfasdfds'];
    const marker = scenario.name === 'numbered-eight' ? 'Passage 039, checkpoint 01:' : 'Passage 038, checkpoint 01';
    return proof?.kind === 'numbered-deletion' && proof.caseName === scenario.name && proof.originalTag === 'OL' &&
      proof.originalDetached === true && proof.distinct === true && proof.marker === marker &&
      proof.markerMounted === true && proof.caretCollapsed === true && proof.caretInside === true &&
      proof.caretBoundary === true && proof.sourceExact === true && Array.isArray(proof.selection) &&
      proof.selection.length === labels.length && proof.selection.every((value, i) => value === labels[i]);
  }
  if (scenario.name === 'loose-list-eof' && item.label === 'enter') {
    return common && proof.kind === 'loose-eof-enter' && proof.originalTag === 'UL' && proof.replacementTag === 'UL' &&
      proof.count === 1 && proof.emptyCaret === true;
  }
  const mediaCases = {
    'contextual-image-first': ['image',0,'title','Local logo','Local logoQ'],
    'contextual-image-last': ['image',3,'title','Local logo','Local logoQ'],
    'contextual-image-path': ['image',0,'data-original-src','markaloo-logo.png','./markaloo-logo.png'],
    'contextual-mermaid-duplicate': ['mermaid',1,'text','Reading','ReadingQ'],
    'contextual-mermaid-large': ['mermaid',2,'text','Intake check 00','Intake check 00Q'],
    'contextual-mermaid-cylinder': ['mermaid',1,'text','Reading','Database replica']
  };
  const media = mediaCases[scenario.name];
  if (media && (item.label === (media[0] === 'image' ? 'image' : 'mermaid') ||
      (['undo','redo'].includes(item.label) && !['contextual-image-path','contextual-mermaid-cylinder'].includes(scenario.name)))) {
    const value = item.label === 'undo' ? media[3] : media[4], forbidden = item.label === 'undo' && media[0] === 'mermaid' ? media[4] : null;
    return common && proof.kind === 'contextual-media' && proof.media === media[0] && proof.index === media[1] &&
      proof.attribute === media[2] && proof.expected === value && proof.forbidden === forbidden &&
      proof.originalTag === (media[0] === 'image' ? 'IMG' : 'DIV') && proof.replacementTag === proof.originalTag &&
      typeof proof.value === 'string' && (media[0] === 'image' ? proof.value === value :
        proof.value.includes(value) && (!forbidden || !proof.value.includes(forbidden)));
  }
  if (scenario.name === 'contextual-mermaid-parentheses' && item.label === 'type') {
    return common && proof.kind === 'mermaid-error' && proof.index === 1 &&
      proof.originalTag === 'DIV' && proof.replacementTag === 'DIV' && proof.error === true;
  }
  return false;
}

function inputSequenceEvidence(row, scenario) {
  const expected = scenario.inputSequence;
  if (!expected) return { valid: true, failures: [] };
  const samples = row.inputTiming;
  const valid = Array.isArray(samples) && samples.length === [...expected].length &&
    samples.every((item, index) => item?.data === [...expected][index] &&
      item.key?.toLowerCase() === item.data.toLowerCase() &&
      item.trusted === true && item.beforeTrusted === true &&
      (item.boundary === 'beforeinput' && item.prevented === true || item.boundary === 'input' && item.inputTrusted === true) &&
      [item.start, item.before, item.end, item.raf].every(Number.isFinite) &&
      item.start <= item.before && item.before <= item.end && item.end <= item.raf);
  if (!valid) return { valid: false, failures: [] };
  const gate = registry.performancePolicies[scenario.performance];
  return { valid: true, failures: samples.filter(item =>
    item.end - item.start >= gate.outerLtMs || item.raf - item.start >= gate.rafLtMs) };
}

function diagnosticEvidence(row, scenario) {
  const expected = scenario.diagnosticOperations || [];
  const samples = row.diagnostics || [];
  if (!expected.length && !samples.length) return { valid: true, measurements: [] };
  if (!Array.isArray(samples) || samples.length !== expected.length) return { valid: false, measurements: [] };
  const labels = samples.map(item => item.label);
  if (expected.some(label => !labels.includes(label)) || new Set(labels).size !== labels.length) return { valid: false, measurements: [] };
  const maxRoots = scenario.maxRoots ?? registry.performancePolicies[scenario.performance].maxRoots;
  if (samples.some(item => [item.outer, item.mutation, item.raf, item.roots].some(value => !Number.isFinite(value) || value < 0) ||
    item.roots > maxRoots || item.mutationTimeout === true || item.timeout === true ||
    item.targetMounted !== true || item.target !== true || item.hit !== true ||
    !Number.isFinite(item.targetMutation) || item.targetMutation < 0)) return { valid: false, measurements: [] };
  return { valid: true, measurements: samples };
}

function assess(row, processCode, scenario) {
  const result = { functional: 'FAIL', performance: 'BLOCKED', status: 'FAIL', reasons: [] };
  if (row?.name === scenario.name && row.status === 'FAIL' && row.functionalVerified === true &&
      row.failureKind === 'performance' && Number.isInteger(processCode) && processCode !== 0) {
    const evaluated = assess({ ...row, status: 'PASS' }, 0, scenario);
    evaluated.functional = 'PASS';
    evaluated.performance = evaluated.status = 'FAIL';
    evaluated.reasons.unshift(row.error || 'Harness reported a performance failure');
    return evaluated;
  }
  if (!row || row.name !== scenario.name || row.status !== 'PASS' || processCode !== 0) {
    result.reasons.push(row?.error || `Harness did not report PASS (exit ${processCode})`);
    return result;
  }
  result.functional = 'PASS';
  const { measurements, incomplete } = extract(row);
  if (scenario.performance === 'unmeasured' || !measurements.length || incomplete) {
    result.status = 'BLOCKED';
    result.reasons.push(`Performance unmeasured: ${measurements.length} complete samples, ${incomplete} incomplete timed records; policy ${scenario.performance}`);
    return result;
  }
  const gate = registry.performancePolicies[scenario.performance];
  const maxRoots = scenario.maxRoots ?? gate.maxRoots;
  const input = inputSequenceEvidence(row, scenario), diagnostics = diagnosticEvidence(row, scenario);
  if (!input.valid || !diagnostics.valid) {
    result.status = 'BLOCKED';
    result.reasons.push(!input.valid ? 'Trusted per-input timing evidence incomplete or mismatched' : 'Diagnostic operation evidence incomplete or mismatched');
    return result;
  }
  if (measurements.some(item => item.rootLimit !== null &&
      (!Number.isInteger(item.rootLimit) || item.rootLimit < 0 || item.rootLimit > maxRoots))) {
    result.status = 'BLOCKED';
    result.reasons.push('Invalid per-operation root limit');
    return result;
  }
  const failures = measurements.filter(item => item.outer >= gate.outerLtMs || item.raf >= gate.rafLtMs ||
    item.roots > (item.rootLimit ?? maxRoots) || item.mutationTimeout === true ||
    (item.mutationRequired && Number.isFinite(item.targetMutation) && item.targetMutation >= gate.outerLtMs));
  if (failures.length || input.failures.length) {
    result.performance = result.status = 'FAIL';
    result.reasons.push(`${failures.length} timing/mutation gate failure(s); ${input.failures.length} trusted input timing gate failure(s)`);
    return result;
  }
  const expected = requiredOperations(scenario.name);
  const actual = measurements.map(item => item.label);
  const missing = expected.filter(label => !actual.includes(label));
  const unexpected = actual.filter(label => !expected.includes(label));
  if (missing.length || unexpected.length || new Set(actual).size !== actual.length) {
    result.status = 'BLOCKED';
    result.reasons.push(`Operation inventory mismatch; missing=${missing.join(',')}; unexpected=${unexpected.join(',')}; duplicates=${actual.length - new Set(actual).size}`);
    return result;
  }
  if (measurements.some(item => !item.mutationRequired && !(scenario.nonMutatingOperations || []).includes(item.label))) {
    result.status = 'BLOCKED';
    result.reasons.push('Unapproved nonmutating timing operation');
    return result;
  }
  const missingTarget = measurements.filter(item => item.mutationRequired &&
    (item.targetMounted !== true || item.targetHit !== true || !Number.isFinite(item.targetMutation) ||
      item.targetMutation < 0 || !validPostMutationTarget(scenario, item) ||
      (item.expectText && item.mountedTarget === true && item.text !== item.expectedText)));
  if (missingTarget.length) {
    result.status = 'BLOCKED';
    result.reasons.push(`Mounted target mutation not proven: ${missingTarget.map(item => item.label).join(',')}`);
    return result;
  }
  result.performance = result.status = 'PASS';
  return result;
}

function validPriming(row, phase) {
  if (!row || !Number.isInteger(row.appPid) || row.appPid <= 0) return false;
  if (phase === 'cold') return !row.prime;
  return phase === 'warm' && row.prime?.verified === true &&
    row.prime.fixtureHash === registry.fixture.sha256 && row.prime.appPid === row.appPid;
}

function summaries(runs) {
  const groups = new Map();
  for (const run of runs) {
    for (const measurement of run.measurements || []) {
      const key = JSON.stringify([run.phase, measurement.label]);
      if (!groups.has(key)) groups.set(key, { phase: run.phase, label: measurement.label, samples: [] });
      groups.get(key).samples.push({ repeat: run.repeat, ...measurement });
    }
  }
  return [...groups.values()].map(group => {
    const stats = {};
    for (const metric of ['outer', 'mutation', 'anyMutation', 'targetMutation', 'raf', 'roots']) {
      const values = group.samples.map(sample => sample[metric]).filter(Number.isFinite);
      stats[metric] = { n: values.length, p50: percentile(values, 0.50), p95: percentile(values, 0.95), max: values.length ? Math.max(...values) : null };
    }
    return { ...group, stats };
  });
}

function markdown(report) {
  const lines = [
    '# Native editor matrix', '',
    `Status: **${report.status}**. Fixture SHA-256: \`${registry.fixture.sha256}\`.`,
    `Zooms: ${report.config.zooms.join(', ')}. Repeats per phase: ${report.config.repeats}.`,
    `Viewport override: ${report.config.viewport || 'default guest/host viewport'}.`,
    'Cold trials use independent app processes and profiles. Warm trials prime and verify an edit/undo in that same process and profile before measurement. OS cache state is not controlled. Percentiles use nearest rank and are descriptive for small sample sizes.',
    'Outer is wall-clock including harness readiness/source reads. Observer timing, first observed mutation and first observed target mutation are separate; null means not observed. RAF is the double-RAF boundary, not a visual-content proof. Root counts are separate. All samples, including outliers, remain in JSON.',
    'Functional PASS means the existing case assertions passed, not that unlisted behavior or screenshot content was verified.', '',
    '| Scenario | Family | Location | Zoom | Functional | Performance | Status |',
    '| --- | --- | --- | ---: | --- | --- | --- |'
  ];
  if (report.stopped) lines.splice(3, 0, `Stopped: ${report.stopped}`, '');
  const safe = value => String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  for (const item of report.entries) {
    lines.push(`| ${safe(item.name)} | ${safe(item.family)} | ${safe(item.location)} | ${item.zoom} | ${item.functional} | ${item.performance} | ${item.status} |`);
  }
  lines.push('', '## Coverage and gates', '');
  for (const item of report.entries) {
    lines.push(`### ${item.name} @ ${item.zoom}%`, '', `Oracle: ${item.oracle}`, '',
      `Gate: ${registry.performancePolicies[item.policy].description} Root limit: ${item.maxRoots}.`, '');
    lines.push(`Required operations: ${item.operations.join(', ')}.`, '');
    if (item.diagnosticOperations?.length) lines.push(`Diagnostic only (not a gated operation): ${item.diagnosticOperations.join(', ')}. The sequence contains separate trusted inputs; aggregate driver and RAF wall time includes the sequence, while each keydown-to-handled-beforeinput (or emitted input) and double-RAF interval remains gated independently.`, '');
    if (item.inputSequence) lines.push(`Trusted input sequence: ${item.inputSequence} (including spaces).`, '');
    if (item.nonMutatingOperations?.length) lines.push(`No viewer mutation required for: ${item.nonMutatingOperations.join(', ')}.`, '');
    if (item.reasons.length) lines.push(`Reason: ${item.reasons.map(safe).join('; ')}`, '');
    const methods = [...new Set(item.runs.map(run => run.inputMethod).filter(Boolean))];
    if (methods.length) lines.push(`Input evidence: ${methods.join('; ')}.`, '');
    if (item.stats.length) {
      lines.push('| Phase | Operation | n | Outer p50/p95/max ms | Observer p50/p95/max ms | Any mutation p50/p95/max ms | Target mutation p50/p95/max ms | RAF p50/p95/max ms | Roots p50/p95/max |',
        '| --- | --- | ---: | --- | --- | --- | --- | --- | --- |');
      for (const group of item.stats) {
        const format = metric => `${metric.p50}/${metric.p95}/${metric.max}`;
        lines.push(`| ${group.phase} | ${safe(group.label)} | ${group.stats.outer.n} | ${format(group.stats.outer)} | ${format(group.stats.mutation)} | ${format(group.stats.anyMutation)} | ${format(group.stats.targetMutation)} | ${format(group.stats.raf)} | ${format(group.stats.roots)} |`);
      }
      lines.push('');
    }
    if (item.diagnosticOperations?.length) {
      lines.push('| Phase | Diagnostic aggregate | n | Outer p50/p95/max ms | RAF p50/p95/max ms | Roots p50/p95/max |',
        '| --- | --- | ---: | --- | --- | --- |');
      for (const group of summaries(item.runs.map(run => ({ ...run, measurements: run.diagnostics || [] })))) {
        const format = metric => `${metric.p50}/${metric.p95}/${metric.max}`;
        lines.push(`| ${group.phase} | ${safe(group.label)} | ${group.stats.outer.n} | ${format(group.stats.outer)} | ${format(group.stats.raf)} | ${format(group.stats.roots)} |`);
      }
      lines.push('');
    }
  }
  return lines.join('\n') + '\n';
}

function updateStatus(report) {
  for (const entry of report.entries) {
    entry.stats = summaries(entry.runs);
    const statuses = entry.runs.map(run => run.status);
    const expectedTrials = report.config.repeats * 2;
    const trialIds = new Set(entry.runs.map(run => `${run.phase}:${run.repeat}`));
    const complete = statuses.length === expectedTrials && trialIds.size === expectedTrials &&
      ['cold', 'warm'].every(phase => Array.from({ length: report.config.repeats }, (_, i) => trialIds.has(`${phase}:${i + 1}`)).every(Boolean));
    if (entry.policy === 'planned') {
      entry.functional = entry.performance = 'BLOCKED';
      entry.status = 'BLOCKED';
    } else {
      entry.functional = entry.runs.some(run => run.functional === 'FAIL') ? 'FAIL' :
        complete && entry.runs.every(run => run.functional === 'PASS') ? 'PASS' : 'BLOCKED';
      entry.performance = statuses.length && entry.runs.every(run => run.performance === 'PASS') &&
        complete ? 'PASS' :
        entry.runs.some(run => run.performance === 'FAIL') ? 'FAIL' : 'BLOCKED';
      entry.status = entry.functional === 'FAIL' || entry.performance === 'FAIL' ? 'FAIL' :
        entry.functional === 'PASS' && entry.performance === 'PASS' ? 'PASS' : 'BLOCKED';
      entry.reasons = [...new Set(entry.runs.flatMap(run => run.reasons))];
      if (!complete) entry.reasons.push(`Incomplete cold/warm trials: ${statuses.length}/${expectedTrials}`);
    }
  }
  report.status = report.entries.some(entry => entry.status === 'FAIL') ? 'FAIL' :
    report.entries.every(entry => entry.status === 'PASS') ? 'PASS' : 'BLOCKED';
  report.counts = Object.fromEntries(['PASS', 'FAIL', 'BLOCKED'].map(status => [status, report.entries.filter(entry => entry.status === status).length]));
}

function refresh(report, out) {
  updateStatus(report);
  for (const [name, contents] of [['matrix.json', JSON.stringify(report, null, 2) + '\n'], ['matrix.md', markdown(report)]]) {
    const destination = path.join(out, name), temporary = path.join(out, `.${name}.${process.pid}.tmp`);
    fs.writeFileSync(temporary, contents);
    fs.renameSync(temporary, destination);
  }
}

function environmentMode(platform, env, username) {
  if (platform !== 'win32') return null;
  if (env.CI === 'true' && env.GITHUB_ACTIONS === 'true') return 'github-actions';
  if (env.MATRIX_WINDOWS_SANDBOX === '1' && username.toLowerCase() === 'wdagutilityaccount') return 'windows-sandbox';
  return null;
}

function sandboxCheck() {
  const mode = environmentMode(process.platform, process.env, os.userInfo().username);
  if (!mode) throw Error('Native execution requires Windows Sandbox or Windows GitHub Actions');
  if (mode === 'github-actions') return { mode };
  const vm = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'Get-CimInstance Win32_ComputerSystem | Select-Object Manufacturer,Model | ConvertTo-Json -Compress'], { encoding: 'utf8' }));
  if (!/microsoft/i.test(vm.Manufacturer) || !/virtual machine/i.test(vm.Model)) throw Error('Windows Sandbox Hyper-V guest identity not established');
  return { mode, ...vm };
}

function fixtureCheck(root) {
  const files = { [registry.fixture.file]: [registry.fixture.bytes, registry.fixture.sha256], ...registry.fixture.assets };
  const observed = {};
  for (const [name, [bytes, hash]] of Object.entries(files)) {
    const file = path.join(root, name);
    const size = fs.statSync(file).size;
    const sha256 = digest(file);
    if (size !== bytes || sha256 !== hash) throw Error(`Canonical input mismatch: ${file} (${size}, ${sha256})`);
    observed[name] = { bytes: size, sha256 };
  }
  return observed;
}

function checkPort(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', () => reject(Error(`Port ${port} is occupied; refusing to attach to another process`)));
    server.listen(port, '127.0.0.1', () => server.close(resolve));
  });
}

const childPidPrefix = '@@EIGHT_CHILD_PID@@';
const sameExecutable = (a, b) => typeof a === 'string' && typeof b === 'string' &&
  path.win32.normalize(a).replace(/^\\\\\?\\/, '').toLowerCase() === path.win32.normalize(b).replace(/^\\\\\?\\/, '').toLowerCase();

function parseChildReceipt(line, identity) {
  if (!line.startsWith(childPidPrefix)) return null;
  try {
    const receipt = JSON.parse(line.slice(childPidPrefix.length));
    if (!Number.isInteger(receipt.pid) || receipt.pid <= 0 || receipt.parentPid !== identity.harnessPid ||
        receipt.token !== identity.token || !sameExecutable(receipt.executable, identity.appExe)) return null;
    return receipt;
  } catch { return null; }
}

function cleanupPlan(snapshot, identity, receipt) {
  if (!Array.isArray(snapshot)) throw Error('Process snapshot unavailable');
  const byPid = new Map(snapshot.map(process => [process.pid, process]));
  const harness = byPid.get(identity.harnessPid);
  if (!harness || harness.parentPid !== identity.runnerPid || !harness.created ||
      !sameExecutable(harness.executable, identity.nodeExe)) throw Error('Harness process ownership could not be verified');
  const roots = snapshot.filter(process => process.parentPid === harness.pid &&
    process.created && sameExecutable(process.executable, identity.appExe));
  const descendants = [], seen = new Set([harness.pid, ...roots.map(process => process.pid)]);
  const visit = parent => {
    for (const process of snapshot.filter(candidate => candidate.parentPid === parent.pid)) {
      if (seen.has(process.pid)) continue;
      seen.add(process.pid);
      if (!process.created) throw Error(`Cannot verify creation time for owned process ${process.pid}`);
      visit(process);
      descendants.push(process);
    }
  };
  for (const root of roots) visit(root);
  const reported = receipt && byPid.get(receipt.pid);
  const receiptMismatch = !!reported && !roots.some(process => process.pid === receipt.pid);
  return { processes: [...roots, ...descendants, harness], appPids: roots.map(process => process.pid),
    receiptPid: receipt?.pid ?? null, receiptMismatch, appUnobserved: !receipt && !roots.length };
}

function cleanupOwnedProcesses(snapshot, identity, receipt, stop) {
  const plan = cleanupPlan(snapshot, identity, receipt), outcomes = [], errors = [];
  for (const process of plan.processes) {
    try {
      const result = stop(process);
      if (result !== 'stopped' && result !== 'already-exited') throw Error(`Unconfirmed stop result: ${String(result)}`);
      outcomes.push({ pid: process.pid, result });
    }
    catch (error) { errors.push({ pid: process.pid, error: error.message }); }
  }
  return { ...plan, processes: undefined, outcomes, errors,
    confirmed: errors.length === 0 && !plan.receiptMismatch && !plan.appUnobserved };
}

function runPowerShell(script) {
  const encoded = Buffer.from(`$ProgressPreference='SilentlyContinue'\n${script}`, 'utf16le').toString('base64');
  const shell = process.env.EIGHT_POWERSHELL || (process.env.CI === 'true' && process.env.GITHUB_ACTIONS === 'true' ?
    'pwsh.exe' : 'powershell.exe');
  return execFileSync(shell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024 }).trim();
}

function processSnapshot() {
  const output = runPowerShell(`$ErrorActionPreference='Stop'
$rows=@(Get-CimInstance Win32_Process | ForEach-Object {
  [pscustomobject]@{pid=[int]$_.ProcessId;parentPid=[int]$_.ParentProcessId;executable=[string]$_.ExecutablePath;
    created=$(if($_.CreationDate){$_.CreationDate.ToUniversalTime().Ticks.ToString()}else{''})}
})
ConvertTo-Json -InputObject $rows -Compress`);
  const rows = JSON.parse(output);
  if (!Array.isArray(rows)) throw Error('Invalid process snapshot');
  return rows;
}

function stopVerifiedProcess(process) {
  const encoded = Buffer.from(JSON.stringify(process), 'utf8').toString('base64');
  return runPowerShell(`$ErrorActionPreference='Stop'
$want=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}')) | ConvertFrom-Json
$pidValue=[int]$want.pid
$current=Get-CimInstance Win32_Process -Filter ("ProcessId = "+$pidValue) -ErrorAction SilentlyContinue
if(!$current){[Console]::Write('already-exited');exit 0}
$created=if($current.CreationDate){$current.CreationDate.ToUniversalTime().Ticks.ToString()}else{''}
if([int]$current.ParentProcessId -ne [int]$want.parentPid -or $created -ne [string]$want.created -or
  ![String]::Equals([string]$current.ExecutablePath,[string]$want.executable,[StringComparison]::OrdinalIgnoreCase)){
  throw "Process identity changed for PID $pidValue"
}
Stop-Process -Id $pidValue -Force -ErrorAction Stop
for($i=0;$i -lt 30;$i++){if(!(Get-Process -Id $pidValue -ErrorAction SilentlyContinue)){[Console]::Write('stopped');exit 0};Start-Sleep -Milliseconds 100}
throw "PID $pidValue did not stop"`);
}

function launch(env, timeout, services = {}) {
  return new Promise(resolve => {
    const token = services.token ? services.token() : crypto.randomBytes(16).toString('hex');
    const child = (services.spawn || spawn)(process.execPath, [path.join(__dirname, 'editor-eight.cjs')],
      { env: { ...env, EIGHT_PID_TOKEN: token }, windowsHide: true });
    const identity = { runnerPid: process.pid, harnessPid: child.pid, nodeExe: process.execPath, appExe: env.EIGHT_EXE, token };
    let stdout = '', stderr = '', pending = '', timedOut = false, cleanup = null, receipt = null, settled = false, fallback;
    const limit = 4 * 1024 * 1024;
    const finish = code => {
      if (settled) return;
      settled = true; clearTimeout(timer); if (fallback) clearTimeout(fallback);
      resolve({ code, timedOut, stdout, stderr, cleanup });
    };
    child.stdout.on('data', data => {
      stdout = (stdout + data).slice(-limit); pending += data.toString();
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, end).replace(/\r$/, ''); pending = pending.slice(end + 1);
        const parsed = parseChildReceipt(line, identity);
        if (parsed) receipt = parsed;
      }
      if (pending.length > limit) pending = pending.slice(-limit);
    });
    child.stderr.on('data', data => { stderr = (stderr + data).slice(-limit); });
    const timer = setTimeout(() => {
      timedOut = true;
      try { cleanup = cleanupOwnedProcesses((services.snapshot || processSnapshot)(), identity, receipt, services.stop || stopVerifiedProcess); }
      catch (error) { cleanup = { confirmed: false, error: error.stack, receiptPid: receipt?.pid ?? null }; }
      fallback = setTimeout(() => {
        child.unref(); child.stdout.destroy(); child.stderr.destroy(); finish(null);
      }, 2000);
    }, timeout);
    child.once('error', error => { stderr += `\n${error.stack}`; finish(null); });
    child.once('close', code => finish(code));
  });
}

async function run(config, selected) {
  const vm = sandboxCheck();
  const out = path.resolve(config.out);
  const appRoot = path.resolve(__dirname, '..', '..');
  const root = path.resolve(process.env.EIGHT_FIXTURE || path.join(appRoot, 'test', 'fixtures', 'editor-matrix'));
  let exe = process.env.EIGHT_EXE ? path.resolve(process.env.EIGHT_EXE) : null;
  const app = process.env.EIGHT_APP ? path.resolve(process.env.EIGHT_APP) : exe ? null : appRoot;
  const port = Number(process.env.EIGHT_PORT || 9255);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('EIGHT_PORT must be a valid TCP port');
  const human = path.resolve(process.env.EIGHT_OS_EXE || 'C:\\qa\\human-input.exe');
  if (inside(root, out) || inside(out, root)) throw Error('Output and canonical fixture directories must be separate');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  try { fs.mkdirSync(out); } catch (error) {
    if (error.code === 'EEXIST') throw Error(`Refusing existing output directory: ${out}`);
    throw error;
  }
  const lock = fs.openSync(path.join(out, '.matrix-run.lock'), 'wx');
  const report = {
    version: 1, started: new Date().toISOString(), status: 'BLOCKED', config, vm,
    inputs: null, fixtureRoot: root, executable: { path: exe, sha256: null }, app, port,
    helper: { path: human, sha256: null },
    harness: { path: path.join(__dirname, 'editor-eight.cjs'), sha256: digest(path.join(__dirname, 'editor-eight.cjs')) },
    entries: selected.flatMap(scenario => config.zooms.map(zoom => ({
      name: scenario.name, family: scenario.family, location: scenario.location, oracle: scenario.oracle,
      zoom, policy: scenario.performance, maxRoots: scenario.maxRoots ?? registry.performancePolicies[scenario.performance].maxRoots,
      operations: requiredOperations(scenario.name),
      nonMutatingOperations: scenario.nonMutatingOperations || [],
      diagnosticOperations: scenario.diagnosticOperations || [],
      inputSequence: scenario.inputSequence || null,
      status: 'BLOCKED', functional: 'BLOCKED', performance: 'BLOCKED',
      reasons: scenario.blocker ? [scenario.blocker] : [], runs: [], stats: []
    })))
  };
  let stopped = '';
  try {
    fs.mkdirSync(path.join(out, 'runs'));
    refresh(report, out);
    try {
      report.inputs = fixtureCheck(root);
      if (!exe) exe = require('electron');
      if (typeof exe !== 'string' || !path.isAbsolute(exe)) throw Error('Electron executable path unavailable');
      report.executable.path = exe;
      if (!fs.statSync(exe).isFile()) throw Error('Executable missing');
      report.executable.sha256 = digest(exe);
      if (fs.existsSync(human) && fs.statSync(human).isFile()) {
        report.helper.sha256 = digest(human);
      }
    } catch (error) {
      report.stopped = `Preflight blocked: ${error.message}`;
      report.completed = new Date().toISOString();
      refresh(report, out);
      return 1;
    }
    for (const entry of report.entries) {
      if (entry.policy === 'planned' || stopped) continue;
      const scenario = selected.find(item => item.name === entry.name);
      for (const phase of ['cold', 'warm']) {
       for (let repeat = 1; repeat <= config.repeats; repeat++) {
        const runDir = path.join(out, 'runs', `${entry.name}-${entry.zoom}-${phase}-${repeat}`);
        const record = { repeat, phase, status: 'BLOCKED', functional: 'BLOCKED', performance: 'BLOCKED', reasons: [], measurements: [], evidence: path.relative(out, runDir) };
        try {
          fixtureCheck(root);
          await checkPort(port);
          fs.mkdirSync(runDir);
          const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('EIGHT_')));
          Object.assign(env, { EIGHT_OUT: runDir, EIGHT_FIXTURE: root, EIGHT_EXE: exe, EIGHT_OS_EXE: human,
            EIGHT_PORT: String(port), EIGHT_ZOOM: String(entry.zoom), EIGHT_CASE: entry.name });
          if (phase === 'warm') env.EIGHT_WARM = '1';
          if (process.env.EIGHT_VIEWPORT) env.EIGHT_VIEWPORT = process.env.EIGHT_VIEWPORT;
          if (!report.helper.sha256) env.EIGHT_NO_OS = '1';
          if (app) {
            env.EIGHT_APP = app;
            env.MARKALOO_WYSIWYG_POC = '1';
          }
          const result = await launch(env, 30 * 60 * 1000);
          fs.writeFileSync(path.join(runDir, 'runner.log'), `exit=${result.code} timeout=${result.timedOut}\ncleanup=${JSON.stringify(result.cleanup)}\n${result.stdout}\n${result.stderr}`);
          if (result.timedOut) {
            record.cleanup = result.cleanup;
            stopped = result.cleanup?.confirmed ?
              'Harness timeout: verified owned processes stopped; remaining cases not run' :
              'Harness timeout: process cleanup unconfirmed; app state may be unsafe; remaining cases not run';
            record.reasons.push(stopped);
          } else {
            await checkPort(port);
            const file = path.join(runDir, `${entry.name}.json`);
            const row = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
            if (row && row.zoom !== entry.zoom) throw Error(`Incorrect reported zoom: ${row.zoom}`);
            Object.assign(record, assess(row, result.code, scenario));
            if ((row?.status === 'PASS' || row?.functionalVerified === true) && !validPriming(row, phase)) {
              record.functional = 'BLOCKED';
              if (record.status !== 'FAIL') record.status = record.performance = 'BLOCKED';
              record.reasons.push('Cold/warm priming evidence invalid');
            }
            if (row) {
              record.measurements = extract(row).measurements;
              if (row.viewport) record.viewport = row.viewport;
              if (row.inputTiming) record.inputTiming = row.inputTiming;
              if (row.diagnostics) record.diagnostics = row.diagnostics;
              if (row.inputMethod) record.inputMethod = row.inputMethod;
              if (row.prime) record.prime = row.prime;
            }
            fixtureCheck(root);
            for (const name of Object.keys(registry.fixture.assets)) {
              const copied = path.join(runDir, entry.name, name);
              const [bytes, hash] = registry.fixture.assets[name];
              if (fs.statSync(copied).size !== bytes || digest(copied) !== hash) throw Error(`Copied image changed: ${copied}`);
            }
          }
        } catch (error) {
          stopped = `Unsafe or unavailable setup: ${error.message}`;
          record.status = record.functional = record.performance = 'BLOCKED';
          record.reasons.push(stopped);
        }
        entry.runs.push(record);
        refresh(report, out);
        if (stopped) break;
       }
       if (stopped) break;
      }
    }
    if (stopped) report.stopped = stopped;
    report.completed = new Date().toISOString();
    refresh(report, out);
    return report.status === 'PASS' ? 0 : 1;
  } finally {
    fs.closeSync(lock);
    fs.unlinkSync(path.join(out, '.matrix-run.lock'));
  }
}

async function main() {
  validateRegistry();
  const config = options(process.argv.slice(2));
  const selected = select(config);
  if (config.mode === 'list') {
    for (const item of selected) console.log(`${item.name}\t${item.family}\t${item.location}\t${item.performance}\t${item.blocker || item.oracle}\t${requiredOperations(item.name).join(',')}`);
    return 0;
  }
  return run(config, selected);
}

if (require.main === module) main().then(code => { process.exitCode = code; }).catch(error => { console.error(error.stack); process.exitCode = 1; });
module.exports = { options, select, validateRegistry, percentile, extract, assess, summaries, markdown, updateStatus, refresh,
  inside, environmentMode, validPriming, requiredOperations, validPostMutationTarget, parseChildReceipt, cleanupPlan,
  cleanupOwnedProcesses, processSnapshot, stopVerifiedProcess, launch };
