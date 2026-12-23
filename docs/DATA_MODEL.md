# Data model

## The idea

An element is **what** something is. A placement is **where** it is. A board and each print frame are surfaces, and each surface keeps its own placements.

```mermaid
erDiagram
  PROJECT ||--o{ ELEMENT : has
  PROJECT ||--|{ SURFACE : "one board, many print frames"
  SURFACE ||--o{ PLACEMENT : keeps
  ELEMENT ||--o{ PLACEMENT : "appears as"
  ELEMENT }o--o| ASSET : shows
```

So the sea photo can be small on the board, large on the A3 poster and absent from the postcard, and no position ever conflicts. Correct a word once and it is right everywhere.

## Types

The exact types, with comments, are in [types.ts](../src/features/document/types.ts). In short:

- **Project**: name, dates, style, `elements` by id, one `board` surface, a list of `frames`.
- **Surface**: a background and its placements. Their order is the stacking order.
- **Print frame**: a surface with a name, paper size, margin and bleed in millimetres.
- **Placement**: which element, position, size, turn, text scale, lock and group. On paper one unit is a quarter of a millimetre.
- **Element**: image, text, note, shape, line, sticker, tape, paper, palette, link, connector, or the live card of a print frame.
- **Photo**: stored beside the boards, named by a hash of its contents.

## Rules

| Case | Rule |
|---|---|
| Edit words, photo, crop or style | Changes the element, so every surface shows it |
| Move, resize, rotate, restack, lock, group | Changes that placement only |
| Remove from a frame | Deletes the placement. The element stays on the board |
| Delete from the board, while a frame uses it | The frame keeps it. The message says so and offers "Remove there too" |
| Element with no placements left | Dropped at the next save, and still in the undo history |
| Delete a frame | Deletes its placements and its card. Elements only used there go too, after confirmation |
| Connector whose end is not in a frame | Not drawn in that frame |
| Groups | A group is a mark shared by placements of one surface, so ungrouping on the poster leaves the board alone |
| Board size | No limit in the model. The viewport stops at ± 100,000 units to keep numbers precise |

## Storage tables

| Table | Key | Holds |
|---|---|---|
| `boards` | `id` | Name, dates, pin, deletion date, photos used: what the boards page needs |
| `documents` | `id` | The project above, plus the save before it for recovery |
| `assets` | `id` (hash) | The photo's Blob and facts about it |
| `thumbs` | `id` | 320 and 1280 px versions; can always be made again |
| `previews` | `id` | The small picture on the boards page |

Deleted boards stay for 30 days with a deletion date.

## Project file

```
my-board.vboard        (ZIP)
├── manifest.json      format, version, hash of every file
├── workspace.json     the project
├── assets/<hash>.<ext>
├── thumbnails/
└── preview.png
```

Migrations run step by step (`1 → 2 → 3`) on open and on import. The old copy stays until the new one is saved. A file with a newer version is refused with a clear message.
