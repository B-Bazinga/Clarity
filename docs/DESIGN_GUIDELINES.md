# Design guidelines

Layout and rules come from the wireframes. The look was approved by the owner on 2026-12-23.

## Direction

**Clear morning sky, dark ink, white paper and one sun.** The interface keeps to these so that strong colours stay on the board. Exact values are at the top of [globals.css](../src/app/globals.css).

- **Sun** `#FFC63F` marks the one main action on a screen. **Ink** `#14223B` is the second choice.
- **Sky** `#CBE6EE` is for the landing page, starting a board and export. **Mist** `#EDF2F4` lies behind the board.
- **Pick** `#2B5BE3` always means selected, focused or linked.
- The board fills the window. Tools are white sheets resting on it.
- Landing page sections have a slightly crooked top edge, as if cut with scissors.
- In dark appearance only the tools change. The board keeps its colours.

Avoided on purpose: gradients, glass (offered only as a setting), glowing shadows, card grids with icons for everything, mascots, slogans.

## Layout

| | Desktop, from 1024 px | Phone, under 768 px |
|---|---|---|
| Moving between things | Top bar | Top bar with three items |
| Adding | Rail on the left, opens one panel | Bottom bar, opens a sheet |
| Changing | Small bar above the selection, full panel on the right | Bottom bar is replaced by the selection's tools |
| Board and print frames | Tabs along the bottom | Title at the top opens the list |

Tablets, from 768 px, use the desktop layout.

## Rules

1. A control is visible only when it applies.
2. The save state is always visible, and says where: "Saved on this device".
3. Destructive actions can be undone. When they cannot, they ask first and name what goes.
4. Colour never carries meaning alone. Warnings have an icon and words.
5. Words are plain: "board", "photo", "print frame". Not "asset", "artboard" or "workspace".
6. Buttons say what happens: "Save PDF", not "Continue".
7. Text on the interface is at least 12 px; contrast is at least 4.5:1.
8. Touch targets are at least 44 px. Desktop controls are at least 28 px.
9. Focus is always visible. Every element on the board can be reached with Tab and moved with the arrow keys.
10. In the app, motion only explains where something went. On the front page, paper behaves like paper: it is dropped, slid, hung and picked up. Each movement plays once, the page is complete without it, and it is off when the system asks for less motion.

## Selection, the same for every element

Blue outline, square handles at the corners and sides, a round handle above for rotating. A dashed outline is a group. A lock replaces the handles on locked elements. Pink lines are alignment guides.

## Type and pictures

Headlines and the name use Familjen Grotesk. Everything else in the interface uses Hanken Grotesk. The name is the logo: the dot of the i is a small sun. Boards offer about ten open-licence fonts in four groups. All fonts are bundled with the app.

The pictures on the example boards were drawn for Clarity. They can ship as sample content.
