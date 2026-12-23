# User flows

The same map is drawn on the "Overview" page in Doop, and the wireframes are wired up as a clickable prototype.

## Main journey

```mermaid
flowchart LR
  L[Landing] -->|Create your vision board| N[New board]
  L -->|Your boards| B[Boards]
  B -->|New board| N
  B -->|Open a board| E[Board editor]
  N -->|Browse all| T[Templates] --> N
  N -->|Create board| E
  E -->|New print frame| F[Print frame editor]
  F -->|Board tab| E
  E -->|Export| X[Export and preview]
  F -->|Export| X
  X --> D[(PDF, PNG, JPEG or .vboard)]
  B --> S[Settings and storage]
```

On the first visit "Your boards" shows the empty state. When boards already exist, the landing page's main action still works, and "Your boards" is the way back to them.

## Add a photo

1. Drop it on the board, paste it, or open **Photos** and choose files.
2. It appears where it was dropped (or in the middle of the view), at a comfortable size, already selected.
3. The original is stored and a thumbnail is made in the background. If storage refuses, the photo stays on the board, marked "not saved", and the storage message (D15) opens.

## Make a print

1. **New print frame** at the bottom of the editor, or **Print this** on a selection.
2. Pick a size, and what to start with: empty, the selection, or the whole board.
3. The frame opens as its own page. Its **From the board** tray lists everything on the board, and marks what is already placed.
4. Moving things here changes only this frame. Editing words or swapping a photo changes it everywhere, and the panel says so.

## Export

1. **Export** opens a full-page preview made by the export renderer.
2. Choose what (a frame, or an area of the board), format, and settings for paper.
3. Problems are listed by name with a fix next to each. They never block the export.
4. Save the file. The success state offers the next step: another frame, or a backup.

## When things go wrong

| Situation | What the user sees | What is protected |
|---|---|---|
| Storage full | A message in the editor; editing continues in memory; free space or save a `.vboard` file now | Unsaved changes |
| Same board open in two tabs | The second tab is read-only, with "Edit here instead" | One writer at a time |
| File cannot be opened | What is wrong in plain words; nothing is imported by halves | Existing boards |
| File from a newer version | "Made with a newer Clarity. Update to open it." | The file |
| Photo missing or damaged | The element keeps its place and size, with "Replace photo" | Layout |
| Export fails or runs out of memory | Reason, and an offer to retry at lower resolution | The board |
| Browser cleared its data | Empty boards page that mentions opening a backup file | – |
