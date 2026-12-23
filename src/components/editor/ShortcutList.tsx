'use client'
import { mod } from './menus'

const groups = (): [string, [string, string][]][] => [
  ['Add', [['Text', 'T'], ['Note', 'N'], ['Photos', 'P'], ['Shapes', 'S'], ['Connect two things', 'C'], ['Paste a photo, words or a link', mod('V')]]],
  ['Move around', [['Move the board', 'Space and drag'], ['Zoom', mod('scroll')], ['Zoom in or out', mod('+ / −')], ['Show everything', '1'], ['Real size', '0'], ['Previous or next page', 'Alt+← / →']]],
  ['Change', [['Next thing', 'Tab'], ['Move a little', 'Arrow keys'], ['Move further', 'Shift+arrows'], ['Turn', 'R, or Shift+R'], ['Make larger or smaller', '+ / −'], ['Edit words or crop', 'Enter'], ['Leave', 'Esc']]],
  ['Arrange', [['Select everything', mod('A')], ['Duplicate', `${mod('D')}, or Alt and drag`], ['Copy and cut', `${mod('C')}, ${mod('X')}`], ['Group', mod('G')], ['Ungroup', mod('Shift+G')], ['Lock', mod('Shift+L')], ['Forward or backward', mod('] / [')], ['Delete', 'Delete']]],
  ['Everything else', [['Undo', mod('Z')], ['Redo', mod('Shift+Z')], ['Export', mod('E')], ['Move without snapping', 'Hold Ctrl'], ['These shortcuts', '?']]],
]
export function ShortcutList() {
  return (
    <div className="mt-4 grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {groups().map(([t, list]) => <section key={t}><h3 className="lab mb-1.5">{t}</h3><dl>{list.map(([a, k]) => <div key={a} className="flex justify-between gap-4 border-t border-line py-2 text-[14.5px]"><dt>{a}</dt><dd className="text-right text-soft">{k}</dd></div>)}</dl></section>)}
    </div>
  )
}
