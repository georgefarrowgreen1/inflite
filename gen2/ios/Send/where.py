"""Where the thread that moves the screen spent its time, from what Apple's own `sample` wrote: where.py SAMPLE. Each line is a share of the time
it was at work, with what it was in, and which of the app's own it was for."""
import re, sys
from collections import Counter

lines, on = [], False
for line in open(sys.argv[1], errors="replace"):
    if re.match(r"\s+\d+ Thread_", line):
        if on: break
        on = True  # (the first is the one that moves the screen, whatever queue it was seen on)
    if on:
        m = re.match(r"([\s+!:|]*)(\d+) (.*?)\s+\(in (.*?)\)", line)
        if m: lines.append((len(m[1]), int(m[2]), m[3].strip(), m[4]))
total, idle = lines[0][1] if lines else 0, 0
top, within, ours = Counter(), Counter(), Counter()
path = []
for n, (deep, count, name, of) in enumerate(lines):
    while path and path[-1][0] >= deep: path.pop()
    path.append((deep, name, of))
    under = 0
    for other in lines[n + 1:]:
        if other[0] <= deep: break
        if other[0] == lines[n + 1][0]: under += other[1]
    own = count - under
    if own <= 0: continue
    if "mach_msg" in name or "semaphore" in name and "Metal" not in str(path): idle += own; continue
    top[f"{of}: {name}"[:110]] += own
    for one in {f"{o}: {x}"[:130] for _, x, o in path}: within[one] += own
    mine = [x for _, x, o in path if o.startswith("InFlite")]
    ours[mine[-1][:130] if mine else "(Apple's alone)"] += own
busy = max(1, total - idle)
print(f"SAMPLE {total} looks, at work in {busy}")
if not lines: print("SAMPLE nothing read:", *open(sys.argv[1], errors="replace").read().split("\n")[:40], sep="\nSAMPLE ")
for title, its, most in (("in", within, 70), ("at", top, 25), ("for", ours, 25)):
    for name, n in its.most_common(most): print(f"SAMPLE {title} {n / busy:5.0%} {name}")
