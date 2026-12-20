"""Turn the shared, versioned rule data into typed no_std constants."""
import json
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
spec = json.loads((root.parents[1]/'web/twin-orbit/game/rules-v4.json').read_text())
types = {
    'version':'u32', 'levelLines':'u32', 'initialFall':'u32', 'levelStep':'u32',
    'minimumFall':'u32', 'softDrop':'u8', 'lockTicks':'u8', 'repeatDelay':'u8',
    'repeatPeriod':'u8', 'toolLines':'u32', 'toolTicks':'u8', 'scoreUnit':'u64',
    'survivalBonus':'u32', 'attackLines':'u8'
}
# These are part of the replay and verified-function contracts.
if (spec['id'], spec['version'], spec['tickRate'], spec['scoreUnit']) != ('orbit-v4', 4, 60, 100):
    raise ValueError('New rule or score contract requires a new version')
def checked(n):
    if type(n) is not int or not 1 <= n <= 255:
        raise ValueError('Expected a positive byte')
    return n
out = ['// Generated from web/twin-orbit/game/rules-v4.json by tools/ruleset.py.']
for key, kind in types.items():
    name = re.sub(r'([A-Z])', r'_\1', key).upper()
    n = spec[key]
    if type(n) is not int or not 1 <= n <= (2**32-1 if key == 'survivalBonus' else 255):
        raise ValueError(key)
    out.append(f'pub const {name}: {kind} = {n};')
# IDs 1..3 and 4..6 are persisted in replay flags.
for key in ('lines', 'points'):
    targets = spec['goals'][key]
    if len(targets) != 3 or any(type(n) is not int or not 0 < n < 2**32 for n in targets):
        raise ValueError('Invalid race goals')
    out.append(f'pub const GOAL_{key.upper()}: [u32; 3] = {targets};')
gaps = list(map(checked, spec['aiIntervals']))
if len(gaps) != 5 or spec['minimumFall'] > spec['initialFall']:
    raise ValueError('Invalid timing')
out.append(f'pub const AI_INTERVALS: [u8; 5] = {gaps};')
out.append(f"pub const MAX_FLIGHT: usize = {checked(spec['network']['maxTravel'])};")
net = spec['network']
if not checked(net['guardTicks']) < checked(net['minTravel']) <= checked(net['maxTravel']) <= 96:
    raise ValueError('Travel must cover the guard and fit the preview buffer')
original, four = spec['sets']
if (spec['columns'], spec['rows']) != (10,20) or any(
        'columns' in group or 'rows' in group for group in spec['sets']):
    raise ValueError('Both piece sets share one 10 by 20 field')
if (original['id'], original['flag'], len(original['shapes'])) != ('orbit-v4', 0, 6):
    raise ValueError('Invalid Orbit geometry')
if (four['id'], four['flag'], len(four['shapes'])) != ('tetromino-v1', 64, 7):
    raise ValueError('Invalid tetromino geometry')
out += [f"pub const FOUR_FLAG: u32 = {four['flag']};",
        f"pub const WIDTH: usize = {spec['columns']};",
        f"pub const HEIGHT: usize = {spec['rows']};",
        f"pub const FOUR_START: u8 = {len(original['shapes'])};"]
burst = spec['burst']
if (spec['modes'][2]['flag'],burst['key'],burst['capacity']) != (256,32,20):
    raise ValueError('Burst replay format changed')
out += [f"pub const BURST_FLAG: u32 = {spec['modes'][2]['flag']};",
        f"pub const BURST: u8 = {burst['key']};",
        f"pub const CAPACITY: usize = {burst['capacity']};"]
sizes, rotations, shapes = [], [], []
for group in [original, four]:
    for pattern in group['shapes']:
        cells = [(x,y) for y,row in enumerate(pattern) for x,c in enumerate(row) if c == '#']
        if group == four and len(cells) != 4:
            raise ValueError('A tetromino has four cells')
        w,h = max(x for x,y in cells),max(y for x,y in cells)
        if w > 3 or h > 3 or min(x for x,y in cells) or min(y for x,y in cells):
            raise ValueError('Shape must be normalized and fit a 4x4 mask')
        shapes.append('    &'+str(cells)+',')
        sizes.append(f'    ({w}, {h}),')
        seen = set()
        for _ in range(4):
            seen.add(tuple(sorted(cells)))
            cells = [(max(b for a,b in cells)-y,x) for x,y in cells]
        rotations.append(len(seen))
count = len(shapes)
out += [f'pub const SHAPES: [&[(i16, i16)]; {count}] = [', *shapes, '];',
        f'pub const EXTENTS: [(i16, i16); {count}] = [', *sizes, '];',
        f'pub const ROTATIONS: [u8; {count}] = {rotations};']
data = '\n'.join(out)+'\n'
path = root/'crates/game/src/ruleset.rs'
if '--check' in sys.argv:
    if path.read_text() != data: sys.exit('Run python3 tools/ruleset.py before building')
else:
    path.write_text(data)
