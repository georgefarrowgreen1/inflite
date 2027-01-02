// Adding what's been done: files from a watch or a bike computer, and something that wasn't recorded at all. Reading the files, and handing each
// over so that closing this doesn't stop it, are parts/fit/bring.ts's.
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { Button, Check, DropArea, Field, FileButton, Grid, Hidden, Line, Progress, Row, Rows, Scale, Select, Sheet, Stack, Text, Tile, say } from '@inflite/ui'; import { RowEdit } from '@inflite/ui/more/effort.tsx';
import type { Sport } from '@inflite/contract';
import { call, did, failed, items, load, me, online, refresh } from '../../data.ts'; import { Trouble, useDoing } from '../../parts/doing.tsx'; import { FELT_ENDS } from '../../parts/fit/workout.ts'; import { useNow } from '../../parts/now.ts'; import { FilePick } from '../../parts/pick.tsx'; import { More, NeedsConnection } from '../../parts/state.tsx';
import * as b from '../../parts/fit/bring.ts'; import type { FileItem } from '../../parts/kept-files.ts'; import { addDays, cap, count, dayAt, dayShort, distance, lengthName, longWay, timeAt } from '../../parts/words.ts';
import { Mark } from '../../parts/fit/mark.tsx'; import { byHand, hrefTo, isSport, sportChoices, sportOne, type ByHand, type Wrong } from './done.ts'; import { again } from './asked.ts';
import { SheetIs } from '../../parts/sheet-is.tsx';

const DONE = ['.fit', '.gpx', '.tcx', '.zip'], KINDS = [...DONE, '.zwo', '.erg', '.mrc'], FEW = 60;
/** `files`: ones they've chosen or dropped already. */
export function AddFiles({ files, onClose }: { files?: File[]; onClose: () => void }) {
  const rows = b.bringing.value, now = b.doing.value, [library, look] = useState(false), [open, edit] = useState<string | null>(null), [most, show] = useState(FEW), [route, take] = useState<File | null>(null), { zone, today } = useNow(), ready = rows.filter((r) => r.on && r.went === null).length, going = rows.filter((r) => r.went === 'going').length, handed = rows.some((r) => r.went), over = handed && !ready && !going && !now.adding && !now.reading;
  useEffect(b.watch, []); useLayoutEffect(() => { if (files?.length) void b.bring(files); }, []); useEffect(() => { if (over) void again(); }, [over]);
  // (one lot is over: the next begins with an empty list, or it would be counted with it)
  const bring = (all: Iterable<File | FileItem>) => { if (over) b.clear(); void b.bring(all); };
  if (library) return <FilePick title="From your Library" own={false} reads kinds={KINDS} onClose={() => look(false)} several={(all) => { look(false); bring(all as FileItem[]); }} />;
  const footer = now.adding ? <Progress label={`Adding ${Math.min(now.adding.of, now.adding.done + 1)} of ${now.adding.of}`} value={now.adding.done / now.adding.of} /> : over ? <Button kind="go" onClick={onClose}>Done</Button> : ready ? <Button kind="go" onClick={() => { void b.add(); }}>{`Add ${count(ready, 'activity', 'activities')}`}</Button> : undefined;
  return <><Sheet title="Add a file" onClose={onClose} footer={footer}><SheetIs a="d" /><DropArea says="Drop them to add them" onFiles={bring}><Stack>
    {!rows.length && !now.reading && <Text>From a watch, a bike computer or another app: FIT, GPX and TCX files, or a zip of them. Workouts can be ZWO, ERG or MRC.</Text>}
    <Line gap={2}><FileButton multiple kind={rows.length || now.reading ? undefined : 'go'} accept={KINDS.join(',')} onPick={bring}>Choose files</FileButton><Button glyph="library" onClick={() => look(true)}>From your Library</Button></Line>
    {now.reading && <Progress label={`Reading ${now.reading}`} />}{now.stopped && <Text tone="bad" live>{now.stopped}</Text>}
    {rows.length > 0 && <Text size={2} tone="mut" live>{(handed && !ready ? b.endSaid(rows) : `${b.listSaid(rows)}.`) + (now.others ? ` ${count(now.others, 'other file')} in there ${now.others === 1 ? 'isn’t' : 'aren’t'} for training.` : '')}</Text>}
    {rows.length > 0 && <Rows>{rows.slice(0, most).map((r) => <One key={r.id} of={r} zone={zone} today={today} open={open === r.id} onOpen={() => edit(open === r.id ? null : r.id)} onRoute={() => { void b.fileOf(r.id).then((f) => { if (f) take(f); else say('That file has changed since you chose it. Choose it again.'); }, (e: unknown) => say(failed(e).message)); }} />)}</Rows>}
    <More next={rows.length > most ? 'more' : null} onMore={() => show(most + 200)} />
    {(ready > 0 || going > 0) && !online.value ? <Text size={2} tone="mut">There’s no connection. They’re kept on this device, and go to InFlite when there’s one.</Text> : now.adding && <Text size={2} tone="mut">You can close this. They carry on by themselves.</Text>}
  </Stack></DropArea></Sheet>{route && <AsRoute file={route} onClose={() => take(null)} />}</>;
}
/** One of them, with its name and sport to put right before it goes. */
function One({ of: r, zone, today, open, onOpen, onRoute }: { of: b.Row; zone: string; today: string; open: boolean; onOpen: () => void; onRoute: () => void }) {
  const a = r.all[0], [kept, keep] = useState<'no' | 'busy' | 'yes'>('no'), may = r.is === 'activity' && (r.went === null || r.went === 'no') && r.here !== 'twice';
  const said = r.is === 'activity' && a ? [r.all.length > 1 ? `${r.all.length} in one file` : sportOne(isSport(r.sport ?? undefined) ? r.sport as Sport : 'other'), `${cap(dayShort(dayAt(zone, a.start), today))}, ${timeAt(zone, a.start)}`, a.metres ? distance(a.metres) : lengthName(a.secs / 60)].join(', ') : r.is === 'workout' ? 'A workout' : r.is === 'route' ? 'A route: it has no times in it' : '';
  // (by what's in it: once it's kept it isn't kept again, nor put back over what they've done to it since)
  const workout = async () => { keep('busy'); const params = { id: `${r.workout!.id}-${me.value!.account}` }; try { await call('workouts.get', { params }).catch((e: unknown) => { if (failed(e).code !== 'not_found') throw e; return call('workouts.set', { params, body: { ...r.workout!, name: r.title } as never }); }); keep('yes'); void refresh((n) => n.startsWith('workouts.')); } catch (e) { keep('no'); say(failed(e).message); } };
  const end = r.went === 'added' && r.items[0] ? <Button kind="plain" href={hrefTo(r.items[0])}>Open</Button> : r.went === 'going' ? 'On its way' : r.is === 'workout' ? kept === 'yes' ? 'With your workouts' : <Button label={`Keep it: the workout ${r.title}`} disabled={kept === 'busy' || !online.value} onClick={() => { void workout(); }}>{kept === 'busy' ? 'Keeping it' : 'Keep it'}</Button> : r.is === 'route' ? <Button label={`Add the route ${r.title}`} onClick={onRoute}>Add the route</Button> : may ? <><Button kind="plain" glyph="edit" expanded={open} label={`Change the name or sport of ${r.title}`} onClick={onOpen}>Change</Button><Check label={`Add ${r.title}`} on={r.on} onChange={(on) => b.change(r.id, { on })} /></> : undefined;
  return <><Row wrap lead={r.is === 'activity' && a ? <Mark of={{ shape: a.shape ?? undefined, sport: isSport(r.sport ?? undefined) ? r.sport as Sport : 'other' }} /> : <Tile glyph={r.is === 'route' ? 'route' : r.is === 'workout' ? 'fitness' : 'file'} />} title={r.title || r.file} detail={[said, r.went === 'added' ? 'Added' : r.went === 'already' ? 'You have this already' : '', r.say].filter(Boolean).join('. ')} end={end} />
    {open && may && <RowEdit>{r.all.length < 2 ? <><Field label="Name" value={r.title} maxLength={200} onInput={(title) => b.change(r.id, { title })} /><Select label="Sport" value={(r.sport ?? 'other') as Sport} options={sportChoices} onChange={(sport) => b.change(r.id, { sport })} /></> : <Text size={2} tone="mut">There’s more than one activity in this file, and each keeps its own name.</Text>}<Line gap={2}><Button onClick={onOpen}>Done</Button><Button kind="plain" onClick={() => { onOpen(); b.leave(r.id); }}>Take it off the list</Button></Line></RowEdit>}</>;
}
function AsRoute({ file, onClose }: { file: File; onClose: () => void }) {
  const [Part, have] = useState<typeof import('./routes/bring.tsx')['BringRoute'] | null>(null); useEffect(() => { let on = true; load(() => import('./routes/bring.tsx')).then((m) => { if (on) have(() => m.BringRoute); }, () => { if (on) onClose(); }); return () => { on = false; }; }, []); return Part && <Part files={[file]} onClose={onClose} />;
}

/** Something they did with nothing to record it. It's theirs at once, connection or not. */
export function AddByHand({ onClose }: { onClose: () => void }) {
  const { now, zone, today } = useNow(), [w, set] = useState<ByHand>(() => ({ title: '', sport: 'ride', day: dayAt(zone, now - 90 * 6e4), time: timeAt(zone, now - 90 * 6e4), hours: '1', minutes: '0', far: '', effort: null })), [wrong, bad] = useState<Wrong>({}), doing = useDoing(), put = (x: Partial<ByHand>) => { set({ ...w, ...x }); bad({}); }, far = w.sport !== 'strength';
  const save = async () => {
    const r = byHand(far ? w : { ...w, far: '' }, zone, now); if ('wrong' in r) return bad(r.wrong);
    await doing.run(async () => { const c = items.make(r.item as never); await c.kept; did(`“${r.item.title}” is added`, c); onClose();
      // (how hard it was belongs to its figures, which InFlite makes once it has it)
      void c.saved.then(async () => { if (w.effort) try { const a = await call('fitness.activity', { params: { id: c.id } }); await call('fitness.change', { params: { id: a.id }, body: { version: a.version, effort: w.effort } }); }
        // (taken back already: there's nothing to say it of)
        catch (e) { const f = failed(e); if (f.code !== 'not_found') say(f.code === 'offline' ? 'It’s added. Say how hard it was on its own page, once there’s a connection.' : `It’s added. How hard it was couldn’t be: ${f.message}`); } void again(); }, () => {}); });
  };
  return <Sheet title="Something you didn’t record" onClose={onClose} footer={<Button kind="go" disabled={!!doing.busy} onClick={() => { void save(); }}>Add it</Button>}><SheetIs a="f" /><Stack>
    <Select label="Sport" value={w.sport} options={sportChoices} onChange={(sport) => put({ sport })} /><Field label="Name" value={w.title} placeholder={sportOne(w.sport) === 'Something else' ? 'Activity' : sportOne(w.sport)} maxLength={200} onInput={(title) => put({ title })} />
    <Grid min="small"><Field label="Day" type="date" value={w.day} min={addDays(today, -36500)} max={today} error={wrong.day} onInput={(day) => put({ day })} /><Field label="Began at" type="time" value={w.time} error={wrong.time} onInput={(time) => put({ time })} /></Grid>
    <Grid min="small"><Field label="Hours" inputMode="decimal" value={w.hours} error={wrong.minutes} onInput={(hours) => put({ hours })} /><Field label="Minutes" inputMode="numeric" value={w.minutes} onInput={(minutes) => put({ minutes })} /></Grid>
    {far && <Field label={`How far, in ${w.sport === 'swim' ? 'metres' : longWay().many}`} inputMode="decimal" value={w.far} error={wrong.far} hint="Leave it empty if you don’t know." onInput={(v) => put({ far: v })} />}
    {online.value ? <Scale label="How hard was it?" value={w.effort} onChange={(effort) => put({ effort })} ends={FELT_ENDS} /> : <NeedsConnection>How hard it was can be said on its own page, once there’s a connection.</NeedsConnection>}
    <Trouble of={doing.error} /><Hidden live>{Object.values(wrong).join(' ')}</Hidden></Stack></Sheet>;
}
