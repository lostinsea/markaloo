'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const all = ['R2-delete', 'R2-backspace', 'R3-key', 'R4-entry', 'R4-raw', 'R5-enter',
  'R5-final-backspace', 'R5-first-key', 'R5-forward-delete', 'R6-end-enter', 'R6-end-key',
  'R6-mid-enter', 'R6-mid-key', 'R7-bullet', 'R7-numbered', 'R7-enter', 'R7-key'];
const selected = process.env.MARKALOO_TIMING_CASES?.split(',') || all;
if (selected.some(id => !all.includes(id))) throw new Error('Unknown timing case');
const canonical = process.env.MARKALOO_TIMING_CANONICAL;
const evidence = process.env.MARKALOO_TIMING_EVIDENCE;
const executable = process.env.MARKALOO_PREVIEW_EXE;
if (![canonical, evidence, executable].every(value => value && path.isAbsolute(value))) {
  throw new Error('Set MARKALOO_TIMING_CANONICAL, MARKALOO_TIMING_EVIDENCE and MARKALOO_PREVIEW_EXE');
}
const names = ['wysiwyg-stress.md', 'markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png'];
const hashes = [
  'ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300',
  '7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d',
  'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989',
  'dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989',
];
fs.mkdirSync(evidence, { recursive: true });
const receipt = { cases: selected, rounds: 5, runs: [] };
const write = () => fs.writeFileSync(path.join(evidence, 'timing-rounds.json'), JSON.stringify(receipt, null, 2));
const aggregate = path.join(evidence, 'timing-rounds.json');
if (fs.existsSync(aggregate)) fs.renameSync(aggregate, path.join(evidence, `timing-rounds-prior-${Date.now()}.json`));
write();
for (const id of selected) {
  for (let round = 1; round <= 5; round++) {
    for (const zoom of round % 2 ? [100, 140] : [140, 100]) {
      const label = `${id}-${zoom}-${round}`, directory = path.join(evidence, label);
      if (fs.existsSync(directory)) fs.renameSync(directory, `${directory}-prior-${Date.now()}`);
      fs.mkdirSync(directory, { recursive: true });
      const trial = path.join(directory, 'trial');
      fs.mkdirSync(trial, { recursive: true });
      for (let i = 0; i < names.length; i++) {
        const name = names[i], target = path.join(trial, name);
        fs.copyFileSync(path.join(canonical, name), target);
        const digest = createHash('sha256').update(fs.readFileSync(target)).digest('hex');
        if (digest !== hashes[i]) throw new Error(`Fresh fixture mismatch: ${target}`);
      }
      const env = { ...process.env, MARKALOO_PREVIEW_EXE: executable, MARKALOO_INSTALLED_140_CONTROL: String(zoom),
        MARKALOO_INSTALLED_140_EVIDENCE: directory, MARKALOO_INSTALLED_140_FIXTURE: path.join(trial, names[0]),
        MARKALOO_TIMING_CASE: id };
      delete env.MARKALOO_INSTALLED_140_MANUAL;
      const result = spawnSync(process.execPath, [path.join(__dirname, 'installed-140.cjs')], {
        cwd: path.resolve(__dirname, '../..'), env, encoding: 'utf8', timeout: 120000,
      });
      fs.writeFileSync(path.join(directory, 'stdout.log'), result.stdout || '');
      fs.writeFileSync(path.join(directory, 'stderr.log'), result.stderr || '');
      let detail;
      try { detail = JSON.parse(fs.readFileSync(path.join(directory, 'timing-case.json'), 'utf8')); } catch {}
      const row = { id, zoom, round, exit: result.status, signal: result.signal,
        status: result.status === 0 && detail?.status === 'PASS' ? 'PASS' : detail?.status === 'FAIL' ? 'FAIL' : 'UNVERIFIED',
        phases: detail?.phases?.map(phase => ({
          phase: phase.phase, status: phase.status, domMs: phase.domMs, rafMs: phase.rafMs,
          generation: phase.generation, lex: phase.lex,
        })) || [], error: result.error?.message || detail?.error };
      receipt.runs.push(row);
      write();
      console.log(JSON.stringify(row));
    }
  }
}
if (receipt.runs.some(row => row.status !== 'PASS')) process.exitCode = 1;
