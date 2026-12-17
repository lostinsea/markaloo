# C07: replay the issue-7 heading timing pair

[`baseline.json`](baseline.json) pins three **unpackaged** source snapshots:
the direct pre-issue-7 parent, the exact issue-7 commit, and the composed
candidate at C07's starting tree. This is not an installer or release
qualification. Only the two test drivers are overlaid, identically on all
three snapshots. The runner vendors locked dependencies and launches Markaloo
only in an isolated offline guest. Do not run a benchmark or focus-sensitive
suite on the host concurrently.

The checked-in manifest is the trust root, not a manifest supplied with a
receipt. Its SHA-256 is
`8d335a6d3f734b01fdfc61d8ca2315c460e2ff60144e856c73497d989016e928`.
Staging checks that digest independently; use the same digest to identify
the copied manifest in the guest and when verifying any collected result.

On Windows, with Node 24.14.1, npm 11.11.0, the locked Windows npm cache already
populated and the official Electron 43.4.1 win32-x64 distribution zip at hand:

```powershell
.\bench\c07\stage.ps1 -Destination C:\scratch\c07 -ElectronZip C:\downloads\electron-v43.4.1-win32-x64.zip
```

Use a new staging directory. This step verifies Git ancestry, trees and archive
bytes; it does not build or start Markaloo. The npm step is offline and scripts
are disabled. Only `C:\scratch\c07` is transferred into a fresh Windows Sandbox
with networking **off**, vGPU enabled and one reported active display at
60 Hz or higher. The visible desktop must fit a 1280×900 DIP content viewport.
Copy the staged files to `C:\c07` (one at a time if the Sandbox transport
rejects the directory). In the guest run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\c07\replay.ps1 -SandboxId <id> -SandboxEpoch <epoch>
```

Substitute the ID and epoch from the Sandbox start receipt (recorded as labels,
not independent proof of guest configuration). The runner rejects a guest with
network adapters or another Electron/Markaloo process. Save the four JSON files
and per-arm logs from the printed `run-…\receipt` directory before
destroying the guest. The raw rows and gates can be checked without running
Markaloo:

```powershell
if ((Get-FileHash .\bench\c07\baseline.json).Hash -ine '8d335a6d3f734b01fdfc61d8ca2315c460e2ff60144e856c73497d989016e928') { throw 'Wrong C07 manifest' }
node .\bench\c07\verify.cjs verify .\bench\c07\baseline.json C:\scratch\c07-receipt
```

The fixture gzip preserves the original 526,366-byte input exactly. H1–H3 use
that input unchanged. The original does not contain H4–H6, so each uses a
same-byte-count derivative of the first H3 (longer marker, equally shorter
ASCII title). Per-level SHA-256s and selection offsets are pinned separately.
Bold uses a forward partial selection; Italic uses the reverse direction.
Every row is checked against the trusted click, exact draft, owned and focused
heading, formatted DOM, and directional selection. Undo restores the original
draft between trials. There is one recorded warm-up and five measured samples
per mark and level; the verifier recomputes both medians from those five.

The timer starts in the renderer's trusted click capture handler. The first
readiness check runs after the product's toolbar listener; asynchronous
readiness is checked at frame boundaries. The timestamps are the first
observed DOM/caret readiness and the first animation-frame callback requested
**after** that observation. Neither endpoint confirms display presentation.
The historical worst DOM/caret ratio was 3.3%; the C07 limit is 4% per matched
cell (at least 25× faster), independently for each candidate. The separate 6%
next-RAF limit allows roughly one 60 Hz frame beyond that budget at the
historical baseline; no historical RAF comparison exists. The baseline must
show whole-document source and Preview lexing plus a redraw; both candidates
must retain the mounted heading without either lexer or a redraw. These
structural checks apply to warm-ups too.

## Recorded replay

The [raw reports and receipt](recorded/) are from offline Sandbox run
`20261217-053300`, Windows build `26100.10253`, Ryzen 9 3900X (24 logical
processors), Electron 43.4.1 and Chromium 150.0.7871.224. All 24 candidate
comparisons passed. The worst candidate/control median was 2.53% for
DOM/caret and 2.75% for next RAF.

| Median across each of the 12 heading/mark cases | Before | Issue 7 | Composed |
|---|---:|---:|---:|
| DOM/caret (ms, range) | 824.3–968.4 | 16.7–18.6 | 20.0–21.5 |
| Next RAF (ms, range) | 850.0–994.0 | 20.5–23.0 | 22.6–23.6 |

For example, H6 Italic on the composed candidate took 20.4 ms to DOM/caret
and 23.3 ms to next RAF, versus 870.8 ms and 896.3 ms on the pinned parent.
The historical probe checked initial readiness from click capture; C07 checks
after the toolbar listener so a synchronous update is not charged an extra
frame. These are new measurements, not a reconstruction of the earlier sample
times.
