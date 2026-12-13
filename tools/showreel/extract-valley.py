"""Copia el paisaje del hero (valle, río y horizonte) de index.html a
valley-data.js, para que el showreel use exactamente el mismo dibujo.

Uso, desde la raíz del repositorio:  python3 tools/showreel/extract-valley.py
"""
import json, re, pathlib

root = pathlib.Path(__file__).resolve().parents[2]
html = (root / 'index.html').read_text(encoding='utf-8')
a = html.find('<svg class="hero-scene"')
svg = html[a:html.find('</svg>', a)]

def attr(tag, name):
    m = re.search(r'\s%s="([^"]*)"' % name, tag)
    return m.group(1) if m else None

paths = re.findall(r'<path[^>]*>', svg)
data = {'horizon': [], 'ridges': [], 'river': {}, 'ground': None}
for p in paths:
    d, fill, cls = attr(p, 'd'), attr(p, 'fill'), attr(p, 'class')
    if cls == 'hs-flow':
        data['river']['flow'] = d
    elif fill == 'url(#hsRiver)':
        data['river']['body'] = d
    elif attr(p, 'stroke-width') == '18':
        data['river']['halo'] = d
    elif fill == 'none':
        data['horizon'].append(d)
    elif fill == '#0a0a0f':
        data['ground'] = d
    else:
        data['ridges'].append({'d': d, 'fill': fill, 'strokeOpacity': float(attr(p, 'stroke-opacity'))})

out = root / 'tools' / 'showreel' / 'valley-data.js'
out.write_text('// Generado por extract-valley.py a partir del hero de index.html. No editar a mano.\n'
               'window.VALLEY = ' + json.dumps(data, separators=(',', ':')) + ';\n', encoding='utf-8')
print('ok', out, len(data['ridges']), 'ridges', len(data['horizon']), 'horizon lines', list(data['river']))
