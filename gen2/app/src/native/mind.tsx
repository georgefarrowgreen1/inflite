// The page Ask makes to answer something, in the app: what Ask's mind has kept of what they asked (screens/ask/mind/mind.ts), said as a paper (./mind-paper.ts), with what each thing
// pressed on it does (./mind-does.ts). It's fetched by ./ask.tsx once there's a mind to ask. The web's own page underneath says the same in its own way (screens/ask/minded.tsx).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { me } from '../data.ts'; import { spoken } from '../native.ts'; import { nowHere } from '../parts/now.ts'; import { minded, readyMind } from '../screens/ask/mind/mind.ts'; import { isOver, rests, talkOf } from '../screens/ask/mind/talk-now.ts'; import { reads } from '../screens/ask/reads.ts'; import { lookBack, startAfresh, talk } from '../screens/ask/talk.ts';
import { sceneThen, type Seen } from './ask-parts.ts'; import { holds, talks, useScene } from './here.ts'; import type { Does, Maker } from './made.ts'; import { chosen, ends, isBusy, isMind, openFirst, press, put, useMinded } from './mind-does.ts'; import { aboutOf, behindOf, mindPaper } from './mind-paper.ts'; import { usePaper, useShellSaid } from './wires.tsx';

/** Long enough ago that they've come to ask something else, and lately enough that it was asked on the way here. */
const JUST_NOW = 15_000;
/** Marks where they are in the browser's own history as a place Ask has been at. Says whether it was already: they've come back to it, and not come to ask. */
function cameBack(): boolean { const s = history.state as { ask?: true } | null; if (s?.ask) return true; history.replaceState({ ...s, ask: true }, ''); return false; }

const Mind: Maker = ({ at, query, say }) => {
  const { talk: told, ...seen } = useMinded(), { of } = seen, line = talks(), who = me.value, shell = useShellSaid(at), whole = 'whole' in query, about = useMemo(() => of && line ? behindOf(talkOf(told.all), of) : aboutOf(of), [of, line, told.all.length]), hid = !!who?.day?.off.includes('weather');
  // (what was asked this morning isn't what they've come back for, unless it waits for them. It's still in Earlier. In an app that has the line they come to Ask's start with what they were at a press away, and to its page by going back)
  useEffect(() => {
    void readyMind(); void lookBack(); const all = minded.peek(), back = cameBack(); if (all.some(isBusy)) return; if (isOver(all, Date.now(), nowHere().today)) return ends();
    if (talks() && !back && !spoken.peek() && !query.first && talkOf(all).length) { chosen.value = undefined; rests.value = true; }
  }, []);
  // (said to the orb, on any page; or asked where InFlite looks for things, which knows only of Ask's older way in: ../parts/palette.tsx)
  useEffect(() => { const s = spoken.value; if (!s) return; spoken.value = null; void put(s.text, { on: s.on }); }, [spoken.value]);
  useEffect(() => { const t = talk.peek().turns.at(-1); if (!t || t.before || isMind(t.id) || whole || Date.now() - t.at > JUST_NOW) return; startAfresh(); void put(t.asked); }, [talk.value]);
  useEffect(() => { const id = query.first; if (!id) return; openFirst(id); return () => { if (chosen.peek() === id) chosen.value = undefined; }; }, [query.first]);
  // (a page about another day has that day's weather and light. Until that's known, and where it's hidden, it has what's here)
  const [then, know] = useState<Seen | null>(null), day = about.is === 'day' ? about.day : undefined, valley = useScene(about.is === 'fit' ? 'ridge' : 'reeds');
  useEffect(() => { if (!day || hid) return; let on = true; void (async () => { const r = reads(); if (!r.home) return; const forecast = await r.weather(r.home, day); if (on && forecast) know({ forecast, day }); })().catch(() => {}); return () => { on = false; }; }, [day, hid]);
  const its = about.is === 'day' && then?.day === about.day ? sceneThen({ ...then, ...(about.at === undefined ? {} : { at: about.at }) }, 'shore', nowHere().now) : undefined;
  const page = whole || !who ? null : mindPaper({ ...seen, ...(line ? { talk: told } : {}), ...(holds() ? { holds: true } : {}), shell, scene: hid ? null : its ?? valley ?? null, about }), does: Does = Object.fromEntries(Object.entries(page?.does ?? {}).map(([id, p]) => [id, (v?: string) => { void press(p, of, v); }])); usePaper(say, page?.paper ?? null, does); return null;
};
export default Mind;
