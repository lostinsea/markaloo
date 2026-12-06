# Markaloo 0.15.0

## Editing and preview

- Live Preview updates eligible edits without a loading overlay and keeps
  unchanged Mermaid diagrams in place. The full render still runs when a
  diagram changes.
- Split view now starts at 40% Raw Markdown and 60% Preview. Drag the divider
  to change the width or double-click to reset it. Saved widths are preserved.
- Switching between View and Edit better preserves your reading position near
  text, code blocks, tables and diagrams.

## Fixes

- Updating table cells no longer redraws unrelated Mermaid diagrams when they
  can be safely reused.
- Fixed a delay when closing the app with large edited documents open.
- Welcome returns when you close the last tab, and its User Guide opens offline.
