# Markaloo User Guide

Markaloo opens Markdown files (`.md`) and Mermaid diagrams (`.mmd` or
`.mermaid`). You can read and edit local files without an internet connection.

## Open and navigate

- Choose **Open File**, press **Ctrl+O** (**Command+O** on macOS), or drop a
  local file onto the window. Open multiple files to switch between their tabs.
- Use the **Table of Contents** button in the toolbar to jump to headings.
  Press **Ctrl+F** (**Command+F** on macOS) to search the current document.
- The menu also contains themes, zoom controls and PDF export. Close the final
  tab to return to Welcome.

## Edit with a live preview

Click the **Edit** pencil. Raw Markdown opens on the left and Preview on the
right. Drag the divider to resize the panes; double-click it to reset the
editor to 40% of the available width.

Try changing an ordinary sentence near a Mermaid diagram. The preview updates
after a short pause and keeps the diagram in place when its source is
unchanged. Changes inside a diagram are drawn again. Use **Undo** or **Redo**
to step through edits, and **Save** to write them to disk.

## Work with tables

In the split editor, select a table cell and use its context menu to open the
table editor. Update applies the changes to your Markdown; Save writes them to
the file. In Preview, drag a column divider to give a column more room.

| Item | Status |
| --- | --- |
| Learn to open a file | Done |
| Try the editing tools | Next |

## Work with diagrams

Use a `mermaid` fenced block to put a diagram alongside text and tables.
Markaloo renders the diagram locally. Copy this example into one of your
documents, then try changing one of the labels:

```mermaid
flowchart LR
    Read[Open a file] --> Edit[Edit the source]
    Edit --> Review[Check the preview]
    Review --> Save[Save the file]
```

## Keep a copy

**Save** updates an edited file. Use **Export to PDF** in the menu to create a
separate copy of the rendered document for sharing or printing.
