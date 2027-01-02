# The app’s own Valley.metal, run here as C++, to judge the lake with no Mac: python3 look.py OUT.png [clip]. Needs g++, numpy and Pillow.
import re, subprocess, sys, tempfile, zlib
from pathlib import Path
import numpy as np
from PIL import Image
here = Path(__file__).resolve().parent; valley = here.parents[1] / 'ios/Native/Valley'; kept = tempfile.TemporaryDirectory(); work = Path(kept.name)
for n in ('height', 'forest', 'tint', 'trees'): (work / f'{n}.raw').write_bytes(zlib.decompress((valley / f'Ground/valley-{n}.bin').read_bytes(), -15))
p = np.fromfile(work / 'height.raw', 'u1').reshape(2, 1024, 1024).astype('u2'); z = p[0] | p[1] << 8; d = (z >> 1) ^ (0 - (z & 1)).astype('u2')
(np.cumsum(np.cumsum(d.astype('u8'), 0), 1) & 65535).astype('u2').tofile(work / 'height.u16')
# (attributes go, and a swizzle becomes something that’s called)
t = re.sub(r'\[\[[^\]]*\]\]|^#include.*$|using namespace metal;', '', (valley / 'Valley.metal').read_text(), flags=re.M)
(work / 'valley.inc').write_text(re.sub(r'\.(xyz|xy|xz|yz|zw|rgb)\b', r'.\1()', t))
subprocess.run(['g++', '-std=c++20', '-O2', '-march=native', '-fopenmp', '-w', f'-I{work}', f'-I{here}', str(here / 'look.cpp'), '-o', str(work / 'look')], check=True)
def draw(name, args): print(name, subprocess.run([str(work / 'look'), f'{name}.ppm', *args.split()], cwd=work, check=True, capture_output=True, text=True).stdout.strip()); return Image.open(work / f'{name}.ppm')
CASES = {'morning': 't=9.2 cloud=.4 drift=25', 'noon': 't=12.4 cloud=.47 drift=12', 'broken': 't=10 cloud=.65 drift=25', 'sunset': 't=17.9 cloud=.4 drift=12', 'lid': 't=10 cloud=.95 drift=25', 'night': 't=1.5 cloud=.45 drift=25',
  'clear': 't=10 cloud=.05 drift=25', 'fog': 't=10 cloud=.45 see=.8 drift=25', 'high': 't=10 cloud=.45 drift=25 x=-.3 y=1.75 z=.35 yaw=10 pitch=-34 fov=74'}
if len(sys.argv) > 2:  # twelve seconds of a morning, at twenty a second
  for i in range(240): draw(f'c{i:03}', f't=9.2 cloud=.4 drift={25 + i * .085}')
  sys.exit(subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '20', '-i', str(work / 'c%03d.ppm'), '-vf', 'crop=330:714', '-pix_fmt', 'yuv420p', sys.argv[1]]).returncode)
pairs = [(draw(n, a + ' on=0'), draw(n + '-on', a)) for n, a in CASES.items()]; w, h = pairs[0][0].size; sheet = Image.new('RGB', (len(pairs) * (w + 6), 2 * h + 6), 'white')
for i, (n, (a, b)) in enumerate(zip(CASES, pairs)):
  sheet.paste(a, (i * (w + 6), 0)); sheet.paste(b, (i * (w + 6), h + 6)); q = (np.asarray(a).astype(float) - np.asarray(b)).mean(2); land, water = q[int(h * .36):int(h * .66)], q[int(h * .68):]
  print(f'{n:8} land darker by {land.mean():.1f} of 255, at most {np.percentile(land, 99):.0f}; water {water.mean():.1f}, {np.percentile(water, 99):.0f}')
sheet.save(sys.argv[1])
