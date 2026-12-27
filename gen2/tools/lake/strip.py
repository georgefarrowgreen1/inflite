# The lake in the six lights a day in Ask goes through (packages/ui/src/more/ask-sky.tsx), one under another in one picture, so that they're all there at once.
# python3 tools/lake/strip.py   (from gen2, after any of its lakes has changed)
import numpy as np
from PIL import Image

W, H, TOP = 960, 489, 215  # how much of each: all of its width, and from a little over the peaks to the water that's near
def lake(name):
    a = Image.open(f'app/pictures/lake-{name}.webp').convert('RGB'); return np.asarray(a.crop((0, TOP, a.width, TOP + round(a.width * H / W))).resize((W, H), Image.LANCZOS)).astype(float)
rain = lake('rain')
# (the same rain with the light gone: what's blue in it stays longest)
# (and the sun's lower and redder at dusk than anything beside it: some of the day's still in the ground and the water here, so that one goes into the other)
day, dusk = lake('day'), lake('sunset'); warm = np.clip((dusk[..., :1] - dusk[..., 2:]) / 90, 0, 1) * np.clip((150 - dusk[..., 2:]) / 60, 0, 1)
dusk = dusk + (day * [.74, .56, .56] - dusk) * warm * .55
rows = [lake('night'), day, lake('dawn'), dusk, rain, rain * [.27, .35, .56]]
Image.fromarray(np.clip(np.concatenate(rows), 0, 255).astype('uint8')).save('app/pictures/strip.webp', quality=66, method=6)
