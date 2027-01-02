// The first time somebody's here, for the app to draw. Only what comes once they're in: a way back in, what's in their days, and starting them. The rest is the web's page, which says what this one's to be about (./first.ts) and does what's pressed; what somebody chooses for Today is kept as Today's own menu keeps it (../parts/shows.tsx).
import { useEffect, useState } from 'preact/hooks'; import type { DayShows } from '@inflite/contract'; import { say as pass } from '@inflite/ui';
import { me } from '../data.ts'; import { useLatest } from '../parts/doing.tsx'; import { useNow } from '../parts/now.ts'; import { NONE, turned } from '../parts/shows.ts'; import { changeYou } from '../parts/you.tsx';
import { firstly } from './first.ts'; import { asksMore, useScene } from './here.ts'; import type { Does, Maker, MakerProps } from './made.ts'; import { sceneIn } from './way-in.ts'; import { NEXT, OFFERED, PILL, WAY, welcomePaper } from './welcome-paper.ts'; import { Not, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => {
  // (the web's page says what it's at a moment after it's there)
  const is = firstly.value, [late, set] = useState(false); useEffect(() => { if (is) return set(false); const t = setTimeout(() => set(true), 400); return () => clearTimeout(t); }, [!is]);
  return me.value && is && !asksMore(p.query) ? <First {...p} /> : <Not say={p.say} wait={!!me.value && !late} />;
};
export default Page;
/** They've said what's in their days. It's kept while they look at a sheet, or go back a step and on again. */
let chosen = '';
function First({ at, say }: MakerProps) {
  const is = firstly.value, who = me.value, { now, zone } = useNow(), here = useScene('shore'), shell = useShellSaid(at), saves = useLatest((day: DayShows) => changeYou({ day })), shows = saves.shown ?? who?.day ?? NONE, [, again] = useState(0), been = !!who && chosen === who.account; useEffect(() => { if (saves.error) pass(saves.error.message); }, [saves.error]);
  const does: Does = { [NEXT]: () => { if (!is || !who) return; if (is.is === 'back') return is.to('day'); if (!been) { chosen = who.account; again((n) => n + 1); return; } is.go(); }, ...Object.fromEntries(OFFERED.map((k) => [`${PILL}${k}`, (v?: string) => { if (v === 'on' || v === 'off') saves.put(turned(saves.shown ?? me.peek()?.day ?? NONE, k, v === 'on')); }])) };
  if (is?.is === 'back') for (const s of ['back-device', 'back-key', 'back-trust'] as const) does[`${WAY}${s}`] = () => is.to(s); if (is?.is === 'day') for (const s of ['home', 'calendar', 'morning'] as const) does[`${WAY}${s}`] = () => is.open(s);
  usePaper(say, is && who ? welcomePaper({ is, name: who.name.trim().split(/\s+/)[0] ?? '', shows, chosen: been, scene: here ?? sceneIn(now, zone), notes: shell }) : null, does); return null;
}
