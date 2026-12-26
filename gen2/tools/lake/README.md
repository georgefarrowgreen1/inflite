# The lake

The pictures behind Today and the sign-in page (`app/pictures/lake-*.webp`) are drawn here. None of it's a photograph, or made from one.

- `range.c` grows the mountains: the ground's pushed up while rivers wear it down.
- `sky.c` works out the light in the air, and marches through clouds that have a shape.
- `scene.py` stands a forest on it, lays the water, and has Blender follow the light.
- `lights.py` has the eight lights, and what each one's sky, air and water are.
- `develop.py` turns the light into a picture: exposure, a film's curve, rain and snow.
- `tidy.py` takes a few stray puffs of cloud out of the sunset, and `strip.py` puts the lights a day goes through in one picture, for Ask (`app/pictures/strip.webp`).

To draw them again, in a folder of its own (each takes a few minutes on four cores):

```sh
cp tools/lake/* /somewhere && cd /somewhere
python3.13 -m venv v && v/bin/pip install bpy==5.2.6 numpy pillow
gcc -O3 -march=native -ffast-math -fopenmp range.c -o range -lm && ./range 4 range.f32
gcc -O3 -march=native -ffast-math -fopenmp sky.c -o sky -lm
BLENDER_PYTHON=v/bin/python v/bin/python lights.py day 1 22 4   # which, how large, how many rays, how many cores
v/bin/python develop.py day                                      # lake-day.webp
```
