// The first generation's Fitness knows a session by an id, and a coming day's card says only its name and length. These
// are the ids that name and length could have, likeliest first; whoever asks checks each one with Fitness.

/** Its library, by the name it shows. */
const LIBRARY: Record<string, string> = { 'Endurance 90': 'endurance-90', 'Long ride 3 h': 'long-3h', 'Recovery spin': 'recovery-45', 'Tempo 3 × 15': 'tempo-3x15', 'Sweet spot 3 × 12': 'ss-3x12', 'Sweet spot 2 × 20': 'ss-2x20', 'Threshold 2 × 20': 'ftp-2x20', 'Over-unders 3 × 9': 'over-under', 'Hill repeats 6 × 3': 'hill-6x3', 'VO₂ max 5 × 4': 'vo2-5x4', '30/30s 3 × 10': '30-30', 'Sprints 8 × 15 s': 'sprints', 'Ramp test': 'ramp-test', 'FTP test (20 min)': 'ftp-20', 'Ride how you like': 'free-ride', 'Easy run 40': 'run-easy-40', 'Tempo run 20': 'run-tempo', '6 × 800 m': 'run-800s', 'Long run 75': 'run-long', 'CSS 10 × 100': 'swim-css', 'Endurance 2 km': 'swim-endurance', 'Heavy strength': 'strength-heavy', 'Core for cyclists': 'core-25' };

/** Rhythm's interval sessions: each rung’s efforts, their minutes and the least time it takes, and the rung each level reaches for. */
const LADDERS: Record<string, { kind: string; rungs: [number, number, number][]; up: number[] }> = {
  Tempo: { kind: 'tempo', rungs: [[1, 15, 40], [2, 15, 60], [3, 15, 80], [2, 25, 80], [3, 20, 95]], up: [2, 3, 3, 4] },
  'Sweet spot': { kind: 'sweet', rungs: [[2, 10, 45], [3, 10, 59], [3, 12, 68], [2, 20, 72], [3, 15, 80]], up: [1, 2, 3, 4] },
  Threshold: { kind: 'threshold', rungs: [[2, 10, 50], [3, 10, 65], [4, 10, 80], [3, 15, 88], [2, 20, 84]], up: [1, 2, 3, 4] },
  'VO₂ max': { kind: 'vo2', rungs: [[3, 4, 49], [4, 4, 57], [5, 4, 65], [6, 4, 73], [5, 5, 70]], up: [2, 3, 3, 4] },
  '30/15s': { kind: 'thirty', rungs: [[1, 13, 37.75], [2, 13, 50.5], [3, 13, 63.25], [3, 15, 67.75]], up: [2, 2, 3, 3] },
};
function levels(name: string, minutes: number): string[] {
  const m = /^(.+) (\d) × (\d{1,2})$/.exec(name), l = m && LADDERS[m[1]!]; if (!l) return [];
  return l.up.flatMap((top, level) => {
    let i = top; while (i > 0 && l.rungs[i]![2] > minutes) i--;
    return l.rungs[i]![0] === Number(m[2]) && l.rungs[i]![1] === Number(m[3]) ? [`rh:${l.kind}:${minutes}:${level}`] : [];
  });
}

/** The newer Rhythm's: the efforts are in the name, and the rest between them and how hard are what it starts from. */
function newer(name: string, minutes: number): string[] {
  const plain: Record<string, string[]> = { 'Endurance ride': ['endurance', 'long'], 'Long endurance ride': ['long'], 'Recovery spin': ['recovery'] };
  if (plain[name]) return plain[name].map((k) => `r2:${k}:${minutes}:0`);
  if (/^(Long|Endurance) ride, sustained finish$/.test(name)) return [`r2:durable:${minutes}:2:480:240:900`];
  const m = /^(Threshold|Hard efforts|Sprints) (\d) × (\d{1,2})(?::(\d\d))? (min|sec)$/.exec(name); if (!m) return [];
  const secs = m[5] === 'sec' ? Number(m[3]) : Number(m[3]) * 60 + Number(m[4] ?? 0), [kind, rest] = m[1] === 'Threshold' ? ['threshold', '240:950'] : m[1] === 'Sprints' ? ['sprint', '180:1600'] : ['vo2', '180:1120'];
  return [`r2:${kind}:${minutes}:${m[2]}:${secs}:${rest}`];
}

export function idsFor(name: string, secs: number, own: { id: string; name: string }[]): string[] {
  const minutes = Math.round(secs / 60), long = /^(Endurance|Long ride) (?:\d h(?: \d{1,2})?|\d{1,2} min)$/.exec(name), simple = { 'Recovery spin': 'recovery', Openers: 'openers' }[name];
  return [...new Set([
    ...own.filter((w) => w.name === name).map((w) => w.id), ...(long ? [`rh:${long[1] === 'Endurance' ? 'endurance' : 'long'}:${minutes}`] : []), ...(simple ? [`rh:${simple}:${minutes}`] : []),
    ...(name === 'Long ride, hard finish' ? [`rh:durable:${minutes}`] : []), ...(/^Sprints \d × 15 s$/.test(name) ? [`rh:sprint:${minutes}`] : []),
    ...levels(name, minutes), ...newer(name, minutes), ...(LIBRARY[name] ? [LIBRARY[name]] : []),
  ])];
}
