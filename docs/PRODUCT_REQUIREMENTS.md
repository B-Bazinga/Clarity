# Product requirements

Priority: **M** must be in version 1, **S** should be, **C** could be. "Screen" is the code of a wireframe.

Words used in the interface: a **board** is one project; a **print frame** is one page made from a board. The code and these documents call the same things *project* and *surface*.

**Status, 2026-12-23:** all of the requirements below are built in version 1. What was measured, and what has not been tested, is in the [README](../README.md#what-is-tested).

## Landing page

| ID | Requirement | P | Screen |
|---|---|---|---|
| LP-1 | Identity, navigation, headline and one main action, "Create your vision board" | M | D01, M01 |
| LP-2 | The main action opens board creation directly, with no sign-up | M | D01 → D03 |
| LP-3 | A real example board is visible without scrolling | M | D01, M01 |
| LP-4 | Explains the process, features, templates and printing | M | D01, M01 |
| LP-5 | Explains the privacy model, including that clearing browser data deletes boards | M | D01, M01 |
| LP-6 | Returning visitors can go straight to their boards | M | D01 |

## Boards (dashboard)

| ID | Requirement | P | Screen |
|---|---|---|---|
| DB-1 | Create, open, rename, duplicate; delete with confirmation | M | D02, D02b, D02c |
| DB-2 | Thumbnail, last-edited time, most recent first | M | D02 |
| DB-3 | Search by name, sort, pin | M | D02 |
| DB-4 | Empty state that is itself a way to start: drop photos onto it | M | D02a |
| DB-5 | Open a `.vboard` file | M | D02, D02a |
| DB-6 | Show storage used and the last backup | M | D02 |
| DB-7 | Recover a deleted board for 30 days | S | D02c |

## Creating a board

| ID | Requirement | P | Screen |
|---|---|---|---|
| NB-1 | Start blank or from one of nine templates | M | D03, D08 |
| NB-2 | Name, style and background can be set and all have defaults | M | D03, M03 |
| NB-3 | Templates: Annual Vision Board, Travel Dreams, Career and Growth, Financial Freedom, Fitness and Health, Dream Home, Personal Development, Lifestyle Goals, Bucket List | M | D08 |
| NB-4 | Everything placed by a template is an ordinary, editable element | M | D08a |

## The board

| ID | Requirement | P | Screen |
|---|---|---|---|
| WS-1 | Effectively endless area; pan and zoom by mouse, trackpad, keys and touch | M | D04, M04 |
| WS-2 | Add, move, resize, rotate, duplicate, delete, lock, reorder | M | D07 set |
| WS-3 | Select several by dragging a box or adding with Shift; group and ungroup | M | D07d, D07e |
| WS-4 | Smart alignment guides; optional grid | M | D05, D04m, D11 |
| WS-5 | Undo and redo for every change; one drag is one step | M | D04 |
| WS-6 | Controls for the selection only, near the selection and in the side panel | M | D07 set |
| WS-7 | Keyboard shortcuts with a visible list; right-click menu | M | D12, D12a |
| WS-8 | Every element type behaves the same when selected | M | D07 set |
| WS-9 | Connectors attach to elements and follow them | M | D10a |

Element types: image, text, sticky note, shape, sticker, decoration, link card, colour palette, group, connector, print frame card.

## Photos

| ID | Requirement | P | Screen |
|---|---|---|---|
| IM-1 | Add by file picker, drag and drop, and paste | M | D05 |
| IM-2 | Crop, flip, opacity, border, shadow, rounded corners, masks, replace | M | D07a, D07f |
| IM-3 | Frames: polaroid, circle, rounded, square, arch | M | D07a |
| IM-4 | Library of every photo added, across boards; reuse without copying | M | D05, M05 |
| IM-5 | The original file is kept untouched; crops and effects are settings | M | – |
| IM-6 | Search, filter and find unused photos | S | D05, D14a |

## Text and notes

| ID | Requirement | P | Screen |
|---|---|---|---|
| TX-1 | Presets: heading, subheading, paragraph, quote, affirmation, label, date, milestone | M | D06 |
| TX-2 | Font, size, weight, colour, alignment, letter and line spacing, italic, underline, background, vertical position | M | D07b |
| TX-3 | About ten bundled fonts in four groups: serif, sans, handwritten, display | M | D07b |
| TX-4 | Sticky notes in several colours and papers | M | D06, D07c |

## Elements and style

| ID | Requirement | P | Screen |
|---|---|---|---|
| EL-1 | Shapes, lines, arrows, connectors, stickers, doodles, washi tape, borders, dividers, textures | M | D10 |
| EL-2 | Colour palettes and link cards | M | D10 |
| EL-3 | A link card never fetches anything by itself; the user types the title | M | D10 |
| ST-1 | App appearance: light, dark, system, accent, panel style | M | D14 |
| ST-2 | Board appearance: colour, pattern, texture, default note style | M | D11 |
| ST-3 | Board styles: editorial, minimalist, scrapbook, colourful, monochrome, custom | M | D03, D11 |

## Print frames

| ID | Requirement | P | Screen |
|---|---|---|---|
| PF-1 | Several frames per board, each with name, size, orientation, background, margins, bleed and safe area | M | D09a, D09b |
| PF-2 | Sizes: A4, A3, 12 × 12 in, custom | M | D09a |
| PF-3 | Positions on the board and in every frame are independent | M | D09b |
| PF-4 | Content is shared: editing the words or photo changes it everywhere | M | D09b |
| PF-5 | Start a frame empty, from the selection, or from the whole board | M | D09a |
| PF-6 | Deleting from the board does not take an element out of a frame without saying so | M | D09b |

## Export

| ID | Requirement | P | Screen |
|---|---|---|---|
| EX-1 | PDF, PNG, JPEG and an editable `.vboard` file | M | D13 |
| EX-2 | True physical size, 300 DPI target, optional bleed and crop marks | M | D13 |
| EX-3 | Preview comes from the same renderer as the file | M | D13 |
| EX-4 | Warn about photos too small for the printed size, name them, offer fixes | M | D13, M07 |
| EX-5 | Rendered from the document, never from the screen | M | – |
| EX-6 | Export can be cancelled, and never fails silently | M | D13a |

## Storage and privacy

| ID | Requirement | P | Screen |
|---|---|---|---|
| LS-1 | Boards, photos and settings live in the browser's storage on the device | M | D14a |
| LS-2 | Autosave about a second after a pause; the state is always visible | M | D04 |
| LS-3 | Recover after a crash or a closed tab | M | – |
| LS-4 | Show space used, clean up unused photos, ask the browser to keep the data | M | D14a |
| LS-5 | When storage is full: keep the work in memory, say so, offer ways out | M | D15, D15a |
| LS-6 | Back up and restore one board or all; check every imported file | M | D14a |
| LS-7 | No request leaves the app with user content; no tracking | M | D14b |
| LS-8 | Works offline after the first visit; installable | M | – |

## Phone

| ID | Requirement | P | Screen |
|---|---|---|---|
| MB-1 | Full-screen board, bottom tools, sheets instead of side panels | M | M04 set |
| MB-2 | Drag moves the canvas unless the element was selected first; two fingers always move the canvas | M | M04, M08 |
| MB-3 | Text editing keeps the text visible above the keyboard | M | M04b |
| MB-4 | Long press starts selecting several | M | M04c |
| MB-5 | Own preview and export screens | M | M06, M07 |

## Quality targets (to measure, not promises)

60 frames a second while moving things; a typical board opens in under 2 seconds; WCAG 2.2 AA for the interface; every action reachable by keyboard; touch targets of at least 44 px.

"Typical board" for testing: 60 elements, 25 photos of 12 megapixels. "Heavy board": 400 elements, 120 photos.
