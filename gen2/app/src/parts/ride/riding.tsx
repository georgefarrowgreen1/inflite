// While it's on: a few figures large enough to read at arm's length, the way beside them, and three things to press. Nothing here records:
// that goes on in ./runner.ts whatever's on the screen, and leaving this is only looking at something else.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Glyph, HoldButton, Label, Line, RideScreen, RoundButton, Row, Rows, Shape, Sheet, Source, Stack, Text } from '@inflite/ui';
import type { RideStep } from '../../native.ts';
import { me } from '../../data.ts'; import { back } from '../../router.ts';
import { useDoing } from '../doing.tsx'; import { inApp } from '../in-app.ts';
import { ALOUD, Aloud } from './before.tsx';
import { openRides } from './db.ts';
import { speaks } from './habits.ts'; import { recorder } from './here.ts';
import { CannotKeep, OpenSettings, Refused, thisPhone } from './notes.tsx';
import { useToday } from './reads.ts'; import { Road } from './road.tsx';
import type { Now } from './runner.ts';
import { clock, farSaid, figure, figures, gpsSaid, into, lapSaid, least, missedSaid, oneOf, restsSaid, shapeOf, stepSaid, waitedSaid } from './say.ts';
import { Sensing } from './sensing.tsx';

/** What it was begun with, whichever page or app began it. */
export function useSteps(id: string): RideStep[] { const [all, set] = useState<RideStep[]>([]); useEffect(() => { let on = true; const who = me.peek()?.account; if (who) void openRides().then((db) => db.rides(who)).then((r) => { if (on) set(r.find((x) => x.id === id)?.steps ?? []); }, () => {}); return () => { on = false; }; }, [id]); return all; }
/** Each kilometre said once, with how long they've been then. */
export function useFar(v: Now): string { const n = useRef<string | null>(null), said = useRef(''), now = farSaid(v), far = now.split(',')[0]!; if (n.current === null) n.current = far; else if (far !== n.current) { n.current = far; said.current = now; } return said.current; }

export function Riding({ v }: { v: Now }) {
  const [locked, lock] = useState(false), [more, open] = useState(false), [later, notNow] = useState(false), [told, tell] = useState(''), [lap, lapped] = useState(''), doing = useDoing(), steps = useSteps(v.id), { ftp } = useToday(), far = useFar(v), one = oneOf(v.sport), /* (in the app, and on its way here) */ over = v.state === 'finished', paused = v.state !== 'on', power = v.battery ?? 1, dim = recorder.sparing.value && !paused, joined = recorder.sensors.all.value.map((s) => s.kind);
  // (what's said aloud is ./habits.ts's: this is the same for whoever's reading the screen, or having it read)
  useEffect(() => recorder.hear(({ is, words }) => { if (is === 'lap') { const l = recorder.now.peek()?.laps ?? []; if (l.length) { const said = lapSaid(l.at(-1)!, l.length, v.sport); lapped(said); tell(said); } } else if (is !== 'far' && is !== 'mile') tell(words); }), [v.sport]);
  // (at the top for a few seconds, instead of how it's going: anywhere else it would lie over the way, the figures or what's pressed. There's no top while power's saved, so then it's what's under the largest figure)
  useEffect(() => { if (!lap) return; const t = setTimeout(() => lapped(''), 5000); return () => clearTimeout(t); }, [lap]);
  // (two figures on black say nothing of what's gone wrong, so they give way to it)
  useEffect(() => { if (v.held > 0 || power <= .05) recorder.sparing.value = false; }, [v.held > 0, power <= .05]);
  useEffect(() => { if (far) tell(far); }, [far]); useEffect(() => { if (paused) lock(false); }, [paused]);
  const press = (what: 'pause' | 'carryOn' | 'lap' | 'finish') => { void doing.run(() => recorder[what](), what); }, all = figures(v, joined), step = v.step && stepSaid(v.step), place = recorder.place.value, waited = recorder.waited.value, missed = recorder.missed.value, save = () => { recorder.sparing.value = true; }, page = v.where === 'page';
  // (one at a time, the worst first, under what couldn't be done just now)
  const note = recorder.stuck.value ? <Banner tone="bad" action={<Button onClick={() => { void recorder.look(); }}>Try again</Button>}>{recorder.stuck.value}</Banner>
    : v.held > 0 ? page ? <CannotKeep one={one} /> : <Banner tone="bad">{`This phone has no room to keep your ${one}. The app’s holding it: make some room, and leave InFlite open.`}</Banner>
      : waited !== null ? <Banner action={<Button onClick={() => { recorder.waited.value = null; }}>OK</Button>}>{waitedSaid(waited, v.indoor)}</Banner> : missed !== null ? <Banner action={<Button onClick={() => { recorder.missed.value = null; }}>OK</Button>}>{missedSaid(missed, v.sport)}</Banner>
        : power <= .05 ? <Banner tone="bad" action={!dim && !paused && <Button onClick={save}>Save power</Button>}>Finish soon. Everything so far is safe.</Banner> : power <= .2 && !later && !paused ? <Banner action={<Line gap={2}><Button onClick={() => notNow(true)}>Not now</Button><Button onClick={save}>Save power</Button></Line>}>{`Battery at ${Math.round(power * 100)}%. Save power?`}</Banner>
          : recorder.sleepy.value ? <Banner action={<Button onClick={() => { void recorder.awake(); }}>Keep it awake</Button>}>This screen may turn off.</Banner>
            : page && !v.indoor && !paused && place.is === 'blocked' ? <Banner action={inApp() ? <OpenSettings /> : undefined}>{`InFlite can’t see where you are, so there’s no distance. ${inApp() ? 'Allow it in Settings.' : 'Allow location for this page in your browser’s settings.'}`}</Banner> : v.rests ? <Banner>{restsSaid(v)}</Banner> : null;
  const chips = lap && !paused ? <Source><Text as="span" size={3} strong num>{lap}</Text></Source> : <>{v.hr !== undefined && !paused && <Source><Glyph name="fitness" />{`Heart rate, ${Math.round(v.hr)}`}</Source>}<Source>{over ? 'Finished' : paused ? `Paused for ${clock(v.paused ?? 0)}` : <><Glyph name="locate" />{gpsSaid(v)}</>}</Source></>;
  const cells = paused ? [figure('distance', v), figure('moving', v), v.indoor ? figure('lapTime', v) : figure('climb', v)] : dim ? least(all) : all.cells, main = paused ? { ...figure('time', v), unit: 'time so far' } : dim && lap ? { ...all.main, unit: lap } : all.main, blocked = place.is === 'blocked' || place.is === 'cannot', way = !v.indoor && (!!v.route || !blocked || recorder.fixes.value.length > 0);
  return <><RideScreen label={over ? `Your ${one}, finished` : paused ? `Your ${one}, paused` : `Recording a ${one}`} told={told} main={main} cells={cells} dim={dim} locked={locked} onWake={() => { recorder.sparing.value = false; notNow(true); }} note={<><Refused of={doing.error} />{note}</>}
    step={step && !paused ? { ...step, shape: steps.length > 1 && <Shape small label="The whole session, and where you are in it" steps={shapeOf(steps, ftp)} now={into(steps, v.step)} /> } : undefined}
    top={locked ? <>{chips}</> : <><RoundButton glyph="down" label="Leave it recording, and go back" onClick={back} />{chips}<RoundButton glyph="gear" label="Sensors and more" popup="dialog" onClick={() => open(true)} /></>}
    side={way && <Road id={v.id} route={v.route} on={!paused} />}
    foot={locked ? <HoldButton label="Hold to unlock" held="Keep holding" ask="Unlock the screen?" yes="Unlock" onDone={() => lock(false)} />
      : over ? <Button disabled>Finishing</Button> : paused ? <><Button disabled={!!doing.busy} onClick={() => press('finish')}>{doing.busy === 'finish' ? 'Finishing' : 'Finish'}</Button><Button kind="go" disabled={!!doing.busy} onClick={() => press('carryOn')}>Carry on</Button></>
        : <><RoundButton glyph="lap" label="Lap" onClick={() => press('lap')} /><RoundButton glyph="pause" label="Pause" kind="go" onClick={() => press('pause')} /><RoundButton glyph="lock" label="Lock the screen" onClick={() => lock(true)} /></>} />
    {more && <More v={v} onClose={() => open(false)} onSave={() => { open(false); save(); }} />}</>;
}
function More({ v, onClose, onSave }: { v: Now; onClose: () => void; onSave: () => void }) {
  const page = v.where === 'page'; return <Sheet of="" title={v.name} onClose={onClose}><Stack>
    {v.state === 'on' && <Rows><Row wrap title="Save power" detail="Two figures on black, and no map. It’s all still recorded." onOpen={onSave} />{page && speaks && <Row wrap title="Say it aloud" detail={ALOUD} end={<Aloud />} />}</Rows>}
    <Sensing app={!page} /><div><Label>Laps</Label>{v.laps.length ? <Rows>{v.laps.map((l, i) => <Row key={i} title={`Lap ${i + 1}`} detail={lapSaid(l, i + 1, v.sport).replace(/^[^:]*: /, '')} />).reverse()}</Rows> : <Text size={2} tone="mut">None yet. Press Lap as you go past somewhere, or as something begins.</Text>}</div></Stack></Sheet>;
}
