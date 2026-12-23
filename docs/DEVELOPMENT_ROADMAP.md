# Roadmap

| Stage | Result | Gate |
|---|---|---|
| 0 Discovery | Tools and workspace understood | – |
| 1 Requirements | These documents | – |
| 2 Wireframes | Every screen in Doop, clickable | Approved 2026-12-23 |
| 3 Detailed design | Final look, components and states, desktop and phone | Approved 2026-12-23 |
| 4 Build | The app, in the steps below | Built 2026-12-23, to be tried by the owner |

## Stage 4, in order

All steps are done except the one on a real phone (14): touch was tested in a desktop browser. See [what is tested](../README.md#what-is-tested).

| # | Step | Done when |
|---|---|---|
| 1 | Foundation and design system | Static build runs, tokens match the design, light and dark work |
| 2 | Boards page | Create, rename, duplicate, delete and find boards |
| 3 | Document model | Commands, patches and migrations tested without a browser |
| 4 | Canvas | Pan and zoom at 60 fps with the heavy test board |
| 5 | Photos and text | Add by picker, drop and paste; edit text in place |
| 6 | Selecting and transforming | One or many, rotated, with guides |
| 7 | Notes, shapes, decorations | |
| 8 | Groups and connectors | |
| 9 | Undo and redo | Every command goes both ways, checked by random tests |
| 10 | Storage | Refresh, crash and full-storage tests pass |
| 11 | Photo library | Reuse, clean-up, no double storage |
| 12 | Print frames | Independent placements proven by tests |
| 13 | Export | Page size and resolution measured in the files |
| 14 | Phone interaction | Tested on a real phone |
| 15 | Offline | Works with the network off |
| 16 | Settings and backup | Full round trip of a backup |
| 17 | Testing and tuning | Quality targets measured and reported |

Still to check on real devices: photo-heavy boards on a phone, and A3 export on an iPhone.
