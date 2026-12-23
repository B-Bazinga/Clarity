"""Makes the board fonts in public/fonts from the open-licence Fontsource packages.

Run it in a folder that holds node_modules/@fontsource*: python fonts.py <that folder> <public/fonts>
Every style becomes a small .woff2 for the screen and a .ttf for PDF files.
"""
import sys, os, shutil
from multiprocessing import Pool
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.merge import Merger

SRC, OUT = sys.argv[1], sys.argv[2]
V = SRC + '/node_modules/@fontsource-variable/'
S = SRC + '/node_modules/@fontsource/'
FAMILIES = {  # slug: (package, axis file, weights, has italics)
    'fraunces': ('fraunces', 'opsz', (400, 600, 700), True),
    'playfair': ('playfair-display', 'wght', (400, 600, 700), True),
    'garamond': ('eb-garamond', 'wght', (400, 600, 700), True),
    'lora': ('lora', 'wght', (400, 600, 700), True),
    'worksans': ('work-sans', 'wght', (400, 600, 700), True),
    'hanken': ('hanken-grotesk', 'wght', (400, 600, 700), True),
    'familjen': ('familjen-grotesk', 'wght', (400, 600, 700), True),
    'caveat': ('caveat', 'wght', (400, 600, 700), False),
}

def separate_letters(font):
    """No joined letters (fi, fl), so the PDF can place every letter as the screen does."""
    if 'GSUB' not in font or not font['GSUB'].table.FeatureList: return
    for r in font['GSUB'].table.FeatureList.FeatureRecord:
        if r.FeatureTag in ('liga', 'clig', 'dlig', 'calt', 'rlig'):
            r.Feature.LookupListIndex = []; r.Feature.LookupCount = 0

def rename(font, name):
    """Changed fonts may not keep a reserved name (Lora, Playfair Display), so all get one of ours."""
    order = ['fraunces', 'anton', 'familjen', 'playfair', 'garamond', 'lora', 'worksans', 'hanken', 'reenie', 'caveat']
    slug, style = name.split('-'); ours = f'Clarity Letters {order.index(slug) + 1}'
    for r in font['name'].names:
        new = {1: ours, 2: style, 3: f'{ours} {style}', 4: f'{ours} {style}', 6: f'{ours} {style}'.replace(' ', '-'), 16: ours, 17: style}.get(r.nameID)
        if new: r.string = new

def finish(parts, name):
    if len(parts) > 1:
        try:
            font = Merger().merge(parts)
        except Exception as e:  # latin alone is still a complete font
            print('merged without latin-ext', name, repr(e)[:90]); font = TTFont(parts[0])
    else:
        font = TTFont(parts[0])
    separate_letters(font)
    rename(font, name)
    font.flavor = None
    font.save(f'{OUT}/{name}.ttf')
    font.flavor = 'woff2'
    font.save(f'{OUT}/{name}.woff2')
    for p in parts: os.remove(p)

def make(job):
    slug, pkg, axis, weight, style = job
    parts = []
    for sub in ('latin', 'latin-ext'):
        f = f'{V}{pkg}/files/{pkg}-{sub}-{axis}-{style}.woff2'
        if not os.path.exists(f): continue
        font = TTFont(f)
        want = {a.axisTag: (weight if a.axisTag == 'wght' else 144 if a.axisTag == 'opsz' else a.defaultValue) for a in font['fvar'].axes}
        font = instancer.instantiateVariableFont(font, want)
        font.flavor = None
        p = f'{SRC}/{slug}-{weight}-{style}-{sub}.tmp.ttf'
        font.save(p); parts.append(p)
    finish(parts, f"{slug}-{weight}{'i' if style == 'italic' else ''}")

if __name__ == '__main__':
    jobs = []
    for slug, (pkg, axis, weights, italic) in FAMILIES.items():
        for w in weights:
            jobs.append((slug, pkg, axis, w, 'normal'))
            if italic and w != 700: jobs.append((slug, pkg, axis, w, 'italic'))
    with Pool(8) as pool: pool.map(make, jobs)
    for slug, pkg in (('reenie', 'reenie-beanie'), ('anton', 'anton')):
        parts = []
        for sub in ('latin', 'latin-ext'):
            f = f'{S}{pkg}/files/{pkg}-{sub}-400-normal.woff2'
            if os.path.exists(f):
                font = TTFont(f); font.flavor = None
                p = f'{SRC}/{slug}-{sub}.tmp.ttf'; font.save(p); parts.append(p)
        finish(parts, f'{slug}-400')
    for pkg, name in (('hanken-grotesk', 'ui-hanken'), ('familjen-grotesk', 'ui-familjen')):
        shutil.copy(f'{V}{pkg}/files/{pkg}-latin-wght-normal.woff2', f'{OUT}/{name}.woff2')
