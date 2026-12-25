# Growing Visual follow-up matrix

The executable matrix is `followup-140.cjs`, dispatched by `markaloo-check.cjs`.
Run in a disposable Windows Sandbox, never in the host desktop:

```powershell
$env:MARKALOO_VISUAL_MANUAL_STRESS='C:\qa\canonical\wysiwyg-stress.md'
$env:MARKALOO_USER_MODIFIED='C:\qa\canonical\user-modified-526386.md'
npm run test:visual-followup-140
npm run test:visual-followup-100
```

The canonical fixture is 526366 bytes, SHA-256
`ba45a0489faa969f040e7b33d0699add357f4680438586e255f0a81be2966300`.
Its adjacent pinned media are `markaloo-file.png` (109363,
`7d0f051cffe8442f9270826282426e0fb4e882a31f17cd4f10f147cee96bdd1d`),
`markaloo-icon.png` and `markaloo-logo.png` (238151 each,
`dc9000006510aa46fd5dddeb6eed1cf1103a6c188db780131493e0c76823f989`).
The separately preserved user-modified fixture is 526386 bytes, SHA-256
`94af357ab9fb0f5736fc4c52344160a48fe7cf7d8170a1cf864124f307d8164e`.
It contains a table edit and a nested `testing` item. The screenshot's ordered
items are reconstructed on a disposable copy of that exact file, never
substituted for the canonical performance fixture.

| User issue | Executable case | Current assertions |
| --- | --- | --- |
| 1 | `N1 Advanced list and N6 generic code history` | Bullet 006 Raw edit; mounted preview; generation +1; no whole lexer; generic picker Undo/Redo |
| 1 | `N1 Advanced image and Mermaid locality` | Second logo alt in place; unrelated image identity; second Mermaid label only; first diagram SVG retained |
| 2 | `N2 ordinary empty Bullet and ordered`; `N2 mapped empty tail` | Enter, active toolbar, plain immediate caret and typed Q; mapped nested tail removal |
| 3 / 4 | `N3 mixed mapped selection` | Native drag, selected Bullet 006 plus ordered 1–3, exact deletion, neighboring Bullet 007, local mounted projection |
| 5 | `N4 post-selection global stall on user-modified state` | 1/5/10/20 second reversible typing and Undo; exact modified fixture plus screenshot setup; dispatch/visible/settle separated |
| 6 | `N1 Advanced list and N6 generic code history` | Generic unlabeled fence; toolbar Undo/Redo; exact source; local history edge |
| 7 / 8 | `N5 empty main and popup list` | Native empty-cell double-click does not open popup; explicit Table opens; empty main/popup Bullet; typing and Undo |

The harness emits `followup-receipt.json` in its printed temporary evidence
directory. Each case records its own verdict and available timings. It preserves
the exact fixture copy and does not save the canonical original. Add new rows
here and a corresponding native assertion whenever a reported scenario expands.
DOM, next RAF and compositor paint remain separate; screenshot existence is not
compositor evidence. The current executable matrix is a feature/triage route;
the repeated timing matrix remains the separate `timing-rounds.cjs` runner.

## Advanced N1: exact boundary and performance matrix

Run the installed candidate from a disposable Windows Sandbox:

```powershell
$env:MARKALOO_PREVIEW_EXE='C:\apps\installed-final6\Markaloo Visual Preview.exe'
$env:MARKALOO_VISUAL_MANUAL_STRESS='C:\qa\canonical\wysiwyg-stress.md'
$env:MARKALOO_ADVANCED_EVIDENCE='C:\qa\advanced-matrix'
npm run test:visual-advanced-gaps
```

The default is five fresh cold app sessions and two edits per session at each
matched zoom (140% and 100% app zoom, fixed Electron scale 1). The receipt
reports cold and warm separately: five cold plus five warm samples per case and
zoom. Override `MARKALOO_ADVANCED_CASES` with comma-separated IDs,
`MARKALOO_ADVANCED_ZOOMS` with `140,100`, and `MARKALOO_ADVANCED_COLD_ROUNDS`
or `MARKALOO_ADVANCED_ROUNDS` only for bounded triage. Screenshots are originals
before edit, after edit, Undo and failure; exact source and disk hashes are
recorded. The `N1-H` coverage boundary is the generic Code toolbar/keyboard
history and table edit/Save/reopen; it is not a substitute for structural
fallback timing. Mermaid invalid/recovery and body edits are separate IDs.

| ID | Exact occurrence / control |
| --- | --- |
| `bullet006`, `step006`, `nested` | Bullet 006, Step 006, first `Nested observation` |
| `table-second`, `table-wide` | Second duplicate table row 001 field 01; Intake row 001 field 08 |
| `image-alt`, `image-path` | Second logo alt, then local path to `markaloo-file.png` and restore |
| `mermaid-label`, `mermaid-body`, `mermaid-invalid` | Second duplicate Mermaid label, body edge and invalid/recovery |
| `list-gap-blank`, `table-gap-blank`, `diagram-gap-blank`, `image-gap-blank` | Exact canonical blank separator; no setup |
| `list-gap-prose`, `table-gap-prose`, `diagram-gap-prose`, `image-gap-prose` | Disposable marked prose at the boundary, distinct fixture hashes |
| `history` | Generic unlabeled Code picker, exact toolbar and keyboard Undo/Redo |
