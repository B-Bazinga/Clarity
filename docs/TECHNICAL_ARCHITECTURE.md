# Technical architecture

How version 1 is built, as of 2026-12-23.

## Shape

```mermaid
flowchart TB
  UI[Screens and panels: React] --> CMD[Commands]
  CMD --> DOC[(Document model: plain TypeScript)]
  DOC --> HIST[History]
  DOC --> SCENE[Scene: a list of drawing steps]
  SCENE --> CANVAS[Live canvas: Konva]
  SCENE --> EXP[Export: PDF, PNG, JPEG]
  DOC --> SAVE[Autosave] --> REPO[Repository interface] --> DB[(IndexedDB via Dexie)]
  ASSETS[Asset store] --> REPO
  CANVAS --> ASSETS
  EXP --> ASSETS
```

Rules that keep it honest:

- `document/` imports nothing from React, Konva or Dexie. 
- Components never touch the database. They dispatch commands and read state.
- The canvas draws the document. It holds no truth of its own.
- The export renderer reads the document and original photos. It never reads the screen.

## Stack

| Part | Choice | Version | Licence | Note |
|---|---|---|---|---|
| App | Next.js, static export | 16.5 | MIT | `output: 'export'`: plain files, so there is no server to depend on |
| UI | React, TypeScript | 19.3 | MIT | |
| Styling | Tailwind CSS, Radix primitives | 4.3, 1.9 | MIT | Radix gives menus and dialogs their keyboard behaviour; the look is our own |
| Canvas | Konva, react-konva | 10.14, 19.3 | MIT | react-konva's major version must match React's |
| State | Zustand, Immer | 5.1, 11.2 | MIT | Immer makes the undo patches |
| Storage | Dexie | 4.4 | Apache-2.0 | |
| ZIP | fflate | 0.8 | MIT | |
| Checking files | Zod | 4.6 | MIT | Checks every imported or stored board |
| Tests | Vitest, Playwright | 5.1, 1.66 | MIT, Apache-2.0 | |

### Changed from the proposal

- **No jsPDF or svg2pdf.** Clarity writes its PDFs itself (`export/pdf.ts`, `pdfPaint.ts`, `sfnt.ts`). It needs trim and bleed boxes, small embedded fonts, transparent photos and the exact letter positions of the screen, and it already has the drawing steps. The cost is that this code is ours to look after.
- **No Serwist.** The offline worker is one short script (`scripts/sw.template.js`), filled in after each build.

## Commands and history

Every change is a command: `ELEMENT_ADD`, `ELEMENT_DELETE`, `ELEMENT_MOVE`, `ELEMENT_RESIZE`, `ELEMENT_ROTATE`, `ELEMENT_DUPLICATE`, `ELEMENT_GROUP`, `ELEMENT_UNGROUP`, `ELEMENT_REORDER`, `ELEMENT_LOCK`, `TEXT_UPDATE`, `STYLE_UPDATE`, `IMAGE_REPLACE`, `CROP_UPDATE`, `FRAME_CREATE`, `FRAME_UPDATE`, `FRAME_DELETE`, `SURFACE_UPDATE`.

- A command returns the forward and backward patch. History stores patches, never copies of the document or photos.
- Drags, resizing, typing and sliders open a transaction and close it as one history step.
- During a drag only the canvas moves. The document changes once, on release.

## Storage

- IndexedDB holds projects, assets and thumbnails. Photos are stored as Blobs, never Base64.
- Assets are identified by a hash of their contents, so adding the same photo twice stores it once.
- LocalStorage holds only preferences.
- Autosave waits 800 ms after the last change and writes one transaction. When the page is hidden or closed it hands the board to the database in one step that needs no waiting (`saveLate`).
- One tab writes a board at a time (Web Locks). Others open it read-only.
- `navigator.storage.persist()` is requested after the first real edit, not on arrival.

Browsers may delete stored data when space is short, and people clear their history. Persistence lowers that risk and does not remove it. This is why backups are part of the main interface.

## Export

1. `scene/compose.ts` turns the page into drawing steps, in quarter millimetres. The screen, the previews and every export use the same steps.
2. **PDF:** text and shapes as vectors, fonts embedded and cut down to the letters used, photos at up to 300 DPI. Soft shadows, grain, and letters the fonts lack (emoji, for example) become images, only where needed.
3. **PNG and JPEG:** PNG is drawn and written in strips, so page size does not depend on the largest canvas a browser allows. The resolution is written into the file.

Known risk: a JPEG has to be made from one canvas. A3 at 300 DPI is about 17.4 million pixels, and some phone browsers allow roughly 16.7 million. The app then uses a lower resolution and says so. Not yet tried on a real iPhone.

Second risk: most desktop browsers cannot decode HEIC, the iPhone's default photo format. Version 1 detects it and explains.

Colour is RGB. Browsers cannot produce reliable CMYK, so print shops convert. The app does not mention this yet.

## Security of imported files

A `.vboard` file is untrusted: cap the total and per-file unpacked size, refuse paths that leave the archive, check `workspace.json` against the schema, decode every image before accepting it, draw SVGs only as images, and import in one transaction or not at all. Links open only `http` and `https`.

## Hosting

`next build` writes plain files to `out/`; `scripts/build-sw.mjs` adds `sw.js`, and copies some page data files to the names Next.js asks for when moving between pages. `vercel.json` sets a content security policy that lets the page connect only to its own address, so even a mistake in the code could not send a board elsewhere. Board addresses hold a random id, never a name.

The worker keeps the app shell at once and fonts and drawings afterwards. Pages come from the network when it answers within three seconds, else from the device.

## Performance

Photos are drawn from 320 or 1280 px versions, chosen by zoom; originals load only when zoomed in close, cropped or exported. Things outside the view are not drawn. `tests/e2e/heavy.spec.ts` measures 400 things and 120 photos and fails above 34 ms a frame.

## Testing

- `tests/unit`: the document, undo, the scene, board files (damaged, unsafe, too new).
- `tests/e2e`: runs against the finished build. Every test also fails on a console error, a request to another address, or anything sent out.
