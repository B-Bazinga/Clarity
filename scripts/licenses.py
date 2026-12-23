"""Writes public/licenses.txt. Usage: python scripts/licenses.py <folder with the npm font packages>"""
import glob, json, os, sys
root = sys.argv[1]; out = ['Clarity uses the work of others, with thanks.', '', 'FONTS', 'The board fonts were cut down to Latin letters and their joined letters were removed.', 'They carry other names inside, as the licence asks of changed fonts.', '']
ofl = None
for d in sorted(glob.glob(f'{root}/node_modules/@fontsource*/*')):
    t = open(f'{d}/LICENSE', encoding='utf8').read(); first, rest = t.split('This Font Software is licensed', 1)
    out.append(f'{os.path.basename(d)}: {first.strip()}'); ofl = 'This Font Software is licensed' + rest
out += ['', ofl.strip(), '', 'CODE', '']
seen = set(); todo = list(json.load(open('package.json'))['dependencies'])
while todo:
    n = todo.pop(0)
    if n in seen or not os.path.exists(f'node_modules/{n}/package.json'): continue
    seen.add(n); p = json.load(open(f'node_modules/{n}/package.json', encoding='utf8')); todo += list(p.get('dependencies', {}))
    if n.startswith(('@img/', '@next/swc', 'sharp', 'caniuse', 'detect-libc', 'semver')): continue
    f = next((x for x in glob.glob(f'node_modules/{n}/*') if os.path.basename(x).lower().startswith(('license', 'licence'))), None)
    out += ['-' * 60, f"{n} {p['version']} ({p.get('license', 'see its page')})", '']
    if f: out += [open(f, encoding='utf8', errors='replace').read().strip(), '']
open('public/licenses.txt', 'w', encoding='utf8', newline='\n').write('\n'.join(out)); print(len(seen), 'packages')
