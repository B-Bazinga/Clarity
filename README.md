# Clarity

![A vision board in Clarity, with photos, notes and quotes around the year 2027](public/previews/editor.webp)

A private, local-first place to make vision boards: collect photos, notes and goals on an open board, arrange them freely, then print the result. No account, no server, no tracking.

## Run it

```powershell
npm install
```
```powershell
npm run dev
```

Then open <http://localhost:3000>. Offline support is only in the finished build: `npm run build`, then `npm start`, at <http://localhost:4300>.

| Command | What it does |
|---|---|
| `npm run build` | Makes the finished site in `out/`, with its offline worker |
| `npm start` | Serves `out/` the way Vercel does, with the same security headers |
| `npm test` | Tests of the document, drawing and board files |
| `npm run test:e2e` | Tests in a real browser, against `out/`. Build first |
| `npm run typecheck`, `npm run lint` | Checks of the code |
| `npm run previews` | Redraws the template pictures after a template changes |
| `npm run art` | Redraws the icons and the front page's editor picture. Needs `npm run dev` running |

## Put it on Vercel

Run `npx vercel deploy --prod` in this folder, or import the repository in Vercel. [vercel.json](vercel.json) already sets the build command, output folder and headers, so there is nothing to fill in, and no environment variables. Vercel only hands out files; boards never reach it.

Boards belong to one address in one browser. Moving to another domain later means moving boards with a backup file, so choose the final domain before people start using it.

## Where things are

| Where | What |
|---|---|
| [src/features/document/](src/features/document) | The board as plain data: commands, undo, checks |
| [src/features/scene/](src/features/scene) | Turns a board into drawing steps, for screen and paper alike |
| [src/features/export/](src/features/export) | PDF, PNG and JPEG at 300 DPI |
| [src/features/storage/](src/features/storage) | The database, photos and `.vboard` files |
| [src/components/](src/components) | Everything on the screen |
| [docs/](docs) | Requirements, architecture, data model, design guidelines, roadmap |

## What is tested

29 unit tests and 32 tests in a real browser cover making, saving and restoring boards, photos, undo, print frames, PDF, PNG and JPEG, backup files, touch gestures, a full disk and working offline. A board with 400 things and 120 photos moves at about 7 ms a frame.

Not tested yet: a real iPhone or Android phone, Safari, Firefox and screen readers.
