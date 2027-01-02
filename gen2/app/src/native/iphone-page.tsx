// This iPhone, and trying Ask out, for the app to draw (../parts/this-iphone.tsx, ../screens/settings/try-ask.tsx). Turning the app's own pages off isn't here: there's nothing else to turn to.
import { useEffect, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { me } from '../data.ts';
import { ask, hello, latest, makePass, passHere, plainly, sharesLocked, takeShares } from '../native.ts';
import { useDoing } from '../parts/doing.tsx';
import { usePhone } from '../parts/in-app.ts';
import { useUnlock } from '../parts/locked.tsx';
import { useNow } from '../parts/now.ts';
import { astraSays, sent, useAsking, useOnWatch } from '../parts/this-iphone.tsx';
import { dateName, dayAt } from '../parts/words.ts';
import { notifyingSaid, useNotifying } from '../parts/you.tsx';
import { QUESTIONS } from '../screens/ask/trial/questions.ts';
import { asText, bySort, pace, right } from '../screens/ask/trial/run.ts';
import { before, going, look, start, stop } from '../screens/ask/trial/start.ts';
import { whenOf } from '../screens/settings/try-ask.tsx';
import { iphonePaper, tryPaper } from './iphone-paper.ts';
import type { MakerProps } from './made.ts';
import { FIRST, settledAs, useOver } from './settled.tsx';
import { usePaper } from './wires.tsx';

function Page({ at, say }: MakerProps) {
  const h = hello.value, who = me.value!, guest = who.role === 'guest', note = useNotifying(), { today, zone } = useNow(), doing = useDoing(), lock = useUnlock(() => takeShares()), { can, own } = useAsking(), watch = useOnWatch(), phone = usePhone(), fast = h?.can.pace, [speed, set] = useState(''), over = useOver(at, doing.error);
  useEffect(() => { void latest(); }, []); useEffect(() => { if (fast) void ask('pace', {}).then((r) => set(r.says), () => {}); }, [fast]);
  const pass2 = h && passHere(h, who.account), row = phone?.lockRow();
  usePaper(say, !h ? { title: 'This iPhone', look: 'plain', parts: [{ id: 'stand:lost', k: 'say', text: 'The app isn’t answering. Close InFlite and open it again.' }] } : iphonePaper({ ...over, guest, busy: !!doing.busy || lock.busy, waiting: h.waiting, shut: sharesLocked.value, refused: h.refused ?? 0, ...(pass2 ? { pass: dateName(dayAt(zone, pass2.expires), today) } : {}), notices: note.state ? notifyingSaid(note.state) : 'What you’re told about, and where', health: h.can.health ? h.health === 'on' ? 'on' : 'off' : 'none', ...(watch ? { watch: watch.watchOn.value } : {}),
    ...(can ? { asks: own ? { offers: !own.firstOff.value, knows: !own.knownOff.value } : {} } : {}), version: `${h.app.version} (${h.app.build})`, keeps: !!h.can.keeps && h.native === 'on', ...(speed ? { pace: speed } : {}), ...(row ? { lock: row } : {}) }), {
    ...FIRST, unlock: lock.open, pass: () => doing.run(makePass).then((r) => { if (r.ok) pass('Widgets and sharing are on'); }), send: () => doing.run(() => plainly(ask('health.now', {}))).then((r) => { if (r.ok) pass(sent(r.got.sent)); }), watch: (v) => { if (v && watch && !doing.busy) return doing.run(() => watch.setWatch(v === 'on')); },
    offers: (v) => { if (v) own?.setFirst(v === 'on'); }, knows: (v) => { if (v) own?.setKnown(v === 'on'); }, phone: () => doing.run(() => plainly(ask('settings', {}))),
    pace: () => doing.run(async () => { const more = await astraSays(); return plainly(ask('pace', { copy: true, ...(more && { more }) })); }).then((r) => { if (r.ok) { set(r.got.says); pass('Copied'); } }) });
  return <>{lock.sheet}</>;
}
function TryPage({ at, say }: MakerProps) {
  const doing = useDoing(), now = going.value, was = before.value, { zone, today } = useNow(), when = was ? whenOf(was, zone, today) : '', over = useOver(at, doing.error); useEffect(look, []); const how = now?.how, r = now?.result, asks = now?.now?.asks ?? how?.now?.says;
  usePaper(say, tryPaper({ ...over, can: !!hello.value?.can.mind, busy: !!doing.busy, n: QUESTIONS.length, ...(r ? { on: { label: how ? `Reading ${Math.min(how.of, how.read + 1)} of ${how.of}` : `Question ${Math.min(r.of, r.rows.length + 1)} of ${r.of}`, part: how ? how.read / how.of : r.rows.length / r.of, ...(asks ? { asks } : {}), right: right(r), wrong: r.rows.length - right(r) } } : {}),
    ...(was ? { was: { title: `${right(was)} of ${was.rows.length} right`, says: `${when}${was.stopped ? `. Stopped before the other ${was.of - was.rows.length}` : ''}. ${pace(was)}`, model: `${was.model}, iOS ${was.ios}`, sorts: bySort(was).map((s) => ({ id: s.sort, name: s.name, end: `${s.right} of ${s.of}` })), bad: was.rows.filter((x) => x.wrong.length).map((x) => ({ id: String(x.id), asks: x.asks, wrong: x.wrong.map((w) => `${w}.`).join(' '), ...(x.said ? { said: x.said.replace(/\n+/g, '. ').replace(/([.?!])\.(?= )/g, '$1') } : {}) })) } } : {}) }), {
    go: () => doing.run(start).then((x) => { if (x.ok && x.got) pass(x.got); }), stop, copy: async () => { if (!was) return; try { await navigator.clipboard.writeText(asText(was, when)); pass('Copied'); } catch { pass('It couldn’t be copied. Try once more.'); } } });
  return null;
}
export const Iphone = settledAs(Page), TryAsk = settledAs(TryPage);
