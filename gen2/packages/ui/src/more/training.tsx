// Training: a week, a month's load, days, steps and how hard it felt.
import type { ComponentChildren, TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Select } from '../base.tsx';
import { Glyph, type GlyphName } from '../glyphs.tsx';
import { Menu, say as tell } from '../patterns.tsx';
import { KINDS, ZONES, called, dayOf, find, isRepeat, lengthOf, lengthSaid, minutesSaid, minutesShort, nudge, place, put, spareId, without, zoneOf, type EditPart, type EditRepeat, type EditStep, type Length, type Spot, type Zone } from './written.ts';
export type { EditPart, EditRepeat, EditStep, Zone } from './written.ts'; export { lengthOf, lengthSaid, minutesSaid, minutesShort } from './written.ts';

/** How hard, in the seven steps of the effort ramp. It's only a colour: whatever has one says its name or number beside it. */
export type Effort = 1 | 2 | 3 | 4 | 5 | 6 | 7;
const share = (n: number, of: number) => `${Math.round(Math.min(1, Math.max(0, of ? n / of : 0)) * 100)}%`;

/* ---- a week, a month and half a year ---- */
/** `planned` and `done` are minutes, and `said` is all of it in words: "Tuesday 22 December, Threshold, 1 h 5 min planned". `word` is written in place of how long, and `mark` makes it stand out: a race. */
export interface StripDay { name: string; date: string; href: string; planned?: number; done?: number; said: string; word?: string; mark?: boolean }
/** Seven days across: hollow is planned, filled is done, dashed is what passed without being done. A cell opens its day. `today` is a date, whichever week this is. */
export function WeekStrip({ days, today }: { days: StripDay[]; today: string }) {
  const most = Math.max(60, ...days.map((d) => Math.max(d.planned ?? 0, d.done ?? 0)));
  return <div class="i-train-strip-w"><ul class="i-train-strip" data-none={!days.some((d) => d.planned || d.done) || undefined}>{days.map((d) => { const is = d.done ? 'done' : !d.planned ? 'rest' : d.date < today ? 'missed' : 'ahead';
    return <li key={d.date}><a href={d.href} aria-current={d.date === today ? 'date' : undefined} data-mark={d.mark || undefined} data-quiet={is === 'rest' || is === 'missed' || undefined}><span class="i-sr">{d.said}</span><b aria-hidden="true">{d.name}</b><i data-is={is} aria-hidden="true" style={{ '--p': share(d.planned ?? 0, most), '--v': share(d.done ?? 0, most) }}>{!!d.planned && <u />}{!!d.done && <s><Glyph name="check" /></s>}</i><span aria-hidden="true">{d.word ?? (is === 'rest' ? 'Rest' : minutesShort(d.done || d.planned!))}</span></a></li>; })}</ul></div>;
}

/** `load` is drawn against the month's heaviest day; `ahead` hasn't happened, so it's hollow. `word` is what else is written there: how long it is, or a race's name with `mark`. */
export interface LoadDay { date: string; number: number; href: string; glyph?: GlyphName; load?: number; said: string; today?: boolean; out?: boolean; on?: boolean; ahead?: boolean; word?: string; mark?: boolean }
export function MonthLoad({ label, heads, weeks }: { label: string; /** the days' names whole: "Monday" */ heads: string[]; weeks: { days: LoadDay[]; total: string; phase: string }[] }) {
  const most = Math.max(1, ...weeks.flatMap((w) => w.days.map((d) => d.load ?? 0)));
  // (roles by hand: on a phone a week is a grid with its total under it, and some browsers then forget it's a table's row)
  return <div class="i-train-month-w"><table class="i-train-month" role="table"><caption class="i-sr">{label}</caption><thead role="rowgroup"><tr role="row">{heads.map((h) => <th key={h} scope="col" role="columnheader"><span class="i-sr">{h}</span><span aria-hidden="true">{h[0]}<i>{h.slice(1, 3)}</i></span></th>)}<th scope="col" role="columnheader"><span class="i-sr">Week</span></th></tr></thead>
    <tbody role="rowgroup">{weeks.map((w) => <tr key={w.days[0]?.date} role="row">{w.days.map((d) => <td key={d.date} role="cell" data-out={d.out || undefined}><a href={d.href} aria-current={d.today ? 'date' : undefined} data-on={d.on || undefined} data-mark={d.mark || undefined}><span class="i-sr">{d.said}</span><b aria-hidden="true">{d.number}</b>{d.glyph && <Glyph name={d.glyph} />}{d.word && <span aria-hidden="true">{d.word}</span>}{!!d.load && <i class="i-train-load" data-ahead={d.ahead || undefined} style={{ '--v': share(d.load, most) }}><i /></i>}</a></td>)}<td role="cell"><b>{w.phase}</b><span>{w.total}</span></td></tr>)}</tbody></table></div>;
}

/** Many days as squares, a week to a column, the first day at the top. Pointed at, or by key, each is said above it; it opens on the last. `ticks` goes under the columns. */
export function HeatDays({ label, weeks, ticks, ends = ['Rest', 'Hardest'] }: { label: string; weeks: { level: 0 | Effort; said: string }[][]; ticks?: string[]; ends?: [string, string] }) {
  const all = weeks.flat(), n = all.length, [on, set] = useState<number>(); if (!n) return null;
  const i = Math.min(on ?? n - 1, n - 1), here = all[i]!, from: number[] = []; weeks.reduce((sum, w) => (from.push(sum), sum + w.length), 0); const x = from.findLastIndex((f) => f <= i), y = i - from[x]!;
  const go = (col: number, row: number) => { const w = weeks[Math.min(weeks.length - 1, Math.max(0, col))]!; set(from[weeks.indexOf(w)]! + Math.min(w.length - 1, Math.max(0, row))); };
  const move = (e: TargetedPointerEvent<HTMLDivElement>) => { if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId); else if (e.pointerType !== 'mouse' && !e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = e.currentTarget.getBoundingClientRect(); go(Math.floor((e.clientX - r.left) / r.width * weeks.length), Math.floor((e.clientY - r.top) / r.height * 7)); };
  // (left and right are a week, up and down a day, as they're drawn)
  const key = (e: TargetedKeyboardEvent<HTMLInputElement>) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], PageUp: [-4, 0], PageDown: [4, 0] }[e.key]; if (!d) return; e.preventDefault(); if (d[0]) go(x + d[0], y); else set(Math.min(n - 1, Math.max(0, i + d[1]!))); };
  return <div class="i-train-heat" style={{ '--n': weeks.length }}><p aria-hidden="true">{here.said}</p>
    <div class="i-train-heat-in" onPointerDown={move} onPointerMove={move}>{weeks.map((w, k) => <span key={k} aria-hidden="true">{w.map((d, j) => <i key={j} data-level={d.level || undefined} data-on={k === x && j === y || undefined} />)}</span>)}<input type="range" min={0} max={n - 1} step={1} value={i} aria-label={label} aria-valuetext={here.said} onKeyDown={key} onInput={(e) => set(Number(e.currentTarget.value))} /></div>
    {ticks && <div class="i-train-heat-x" aria-hidden="true">{ticks.map((t, k) => t && <span key={k} style={{ '--x': `${k / weeks.length * 100}%` }}>{t}</span>)}</div>}<p class="i-train-key" aria-hidden="true">{ends[0]}<i />{([1, 2, 3, 4, 5, 6, 7] as const).map((l) => <i key={l} data-level={l} />)}{ends[1]}</p></div>;
}

/* ---- how long, each day ---- */
/** Minutes for each day of a week: drag a bar's end, press where it should reach, use the arrow keys, or say it exactly underneath. */
export function DayBars({ label, days, step, most, onChange }: { label: string; days: { name: string; minutes: number }[]; step: number; most: number; onChange: (day: number, minutes: number) => void }) {
  const [at, setAt] = useState(0), [typed, type] = useState<string | null>(null), drag = useRef(false), press = useRef<{ x: number; y: number } | null>(null), chosen = days[Math.min(at, days.length - 1)]; if (!chosen) return null;
  const fit = (n: number) => Math.min(most, Math.max(0, Math.round(n / step) * step)), put = (i: number, n: number) => { setAt(i); type(null); if (fit(n) !== days[i]!.minutes) onChange(i, fit(n)); };
  // (upright, or on its side when words are so large that seven don't fit across)
  const to = (i: number, e: { clientX: number; clientY: number }, well: HTMLElement) => { const r = well.getBoundingClientRect(); put(i, (r.width > r.height ? (e.clientX - r.left) / r.width : (r.bottom - e.clientY) / r.height) * most); };
  const down = (i: number) => (e: TargetedPointerEvent<HTMLDivElement>) => { if (e.button) return; press.current = { x: e.clientX, y: e.clientY }; if (e.pointerType !== 'mouse' && !(e.target as Element).closest('u')) return; drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (i: number) => (e: TargetedPointerEvent<HTMLDivElement>) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) press.current = null; if (drag.current && !press.current) to(i, e, e.currentTarget); };
  const up = (i: number) => (e: TargetedPointerEvent<HTMLDivElement>) => { if (press.current) to(i, e, e.currentTarget); left(); e.currentTarget.querySelector('input')!.focus({ preventScroll: true }); }, left = () => { drag.current = false; press.current = null; };
  const read = () => { if (typed === null) return; const n = dayOf(typed); /* (a little isn't none) */ if (n === null) type(null); else put(at, n && Math.max(step, n)); }, by = (n: number) => put(at, (n > 0 ? Math.floor(chosen.minutes / step) : Math.ceil(chosen.minutes / step)) * step + n);
  return <div class="i-train-bars" role="group" aria-label={label}><div class="i-train-cols">{days.map((d, i) => <div key={i} class="i-train-col" data-on={i === at || undefined}><b aria-hidden="true">{d.minutes ? minutesShort(d.minutes) : 'Rest'}</b>
    <div class="i-train-well" data-rest={!d.minutes || undefined} style={{ '--v': share(d.minutes, most), '--hour': share(60, most) }} onPointerDown={down(i)} onPointerMove={move(i)} onPointerUp={up(i)} onPointerCancel={left}><i><u /></i><input type="range" min={0} max={most} step={step} value={Math.min(most, d.minutes)} aria-label={d.name} aria-valuetext={d.minutes ? minutesSaid(Math.min(most, d.minutes)) : 'Rest'} onFocus={() => { if (i !== at) { setAt(i); type(null); } }} onInput={(e) => put(i, Number(e.currentTarget.value))} /></div><span aria-hidden="true">{d.name}</span></div>)}</div>
    <div class="i-train-exact"><Button disabled={chosen.minutes <= 0} onClick={() => by(-step)}>{step} min less</Button><div onFocusOut={read}><Field label={`How long on ${chosen.name}`} value={typed ?? (chosen.minutes ? minutesSaid(chosen.minutes) : 'Rest')} onInput={type} onEnter={read} /></div><Button disabled={chosen.minutes >= most} onClick={() => by(step)}>{step} min more</Button></div></div>;
}

/* ---- steps, read ---- */
/** `level` only colours it, so `said` or `detail` names it. `end` is what's largest about it: "238 W". One with `steps` is repeated, `times` over. */
export interface ReadStep { said: ComponentChildren; detail?: ComponentChildren; end?: ComponentChildren; level?: Effort; times?: number; steps?: ReadStep[] }
export const StepList = ({ steps }: { steps: ReadStep[] }) => <ol class="i-train-steps">{steps.map((s, i) => <li key={i} data-many={s.steps ? true : undefined}><div><i class="i-train-hue" data-level={s.level} aria-hidden="true" /><div><b>{s.times ? <span class="i-train-times">{s.times} times</span> : null}{s.said}</b>{s.detail && <p>{s.detail}</p>}</div>{s.end && <strong>{s.end}</strong>}</div>{s.steps && <StepList steps={s.steps} />}</li>)}</ol>;

/* ---- steps, written ---- */
const percent = (n: number) => String(Math.round(n * 100)), shareOf = (t: string) => { const n = Number(t.replace(/[%\s]/g, '').replace(',', '.')); return t.trim() && n >= 1 && n <= 500 ? n / 100 : null; };
/** A box whose words are its own while someone's writing in it. What they mean is passed on as soon as they mean something; until then it's `none`, or without one what it was when they came to it. */
function Meant<T>({ label, hint, value, none, write, read, onChange, numeric }: { label: string; hint?: string; value: T; none?: { is: T }; write: (v: T) => string; read: (t: string) => T | null; onChange: (v: T) => void; numeric?: boolean }) {
  const [own, set] = useState<{ t: string; is: string } | null>(null), now = write(value), was = useRef(value);
  // (what's half written stays as it is when they leave, if that has left it with nothing. Otherwise it goes back to what it was)
  return <div onFocusIn={() => { was.current = value; }} onFocusOut={() => { if (own && (read(own.t) !== null || own.is)) set(null); }}><Field label={label} hint={hint} value={own?.is === now ? own.t : now} inputMode={numeric ? 'decimal' : undefined} onInput={(t) => { const v = read(t) ?? (none ? none.is : was.current); set({ t, is: write(v) }); onChange(v); }} onEnter={() => { if (own && read(own.t) !== null) set(null); }} /></div>;
}
/** Steps to write: drag one by its handle, move it with the arrow keys there, or from its menu. `wrong` is what to put right, by a step's id: it's said beside it. */
export function StepEditor({ label = 'Steps', steps, onChange, wrong = {}, zones = ZONES, said = lengthSaid }: { label?: string; steps: EditPart[]; onChange: (steps: EditPart[]) => void; wrong?: Record<string, string>; zones?: Zone[]; /** how a length is written, where it isn't in kilometres */ said?: (l: Length) => string }) {
  const box = useRef<HTMLDivElement>(null), all = useRef(steps), [open, setOpen] = useState(''), [lift, setLift] = useState<{ id: string; to: Spot | null; y: number; inside: boolean } | null>(null), [told, tellThem] = useState(''), next = useRef<{ id: string; at: string } | null>(null), used = useRef(0), help = useId(); all.current = steps;
  // (a name that has been taken out isn't given again: Undo may bring it back)
  const spare = (many = 1) => { const n = Math.max(used.current + 1, Number(spareId(steps).slice(1))); used.current = n + many - 1; return n; };
  // (moved from one list to another it's drawn afresh, so the cursor is put back on what had it, before another key can come)
  useLayoutEffect(() => { const w = next.current; if (!w) return; next.current = null; box.current?.querySelector<HTMLElement>(`${w.id ? `[data-id="${CSS.escape(w.id)}"] ` : ''}${w.at}`)?.focus(); });
  const name = (p: EditPart) => isRepeat(p) ? `the repeat, ${p.repeat} times` : called(p, said), where = (list: EditPart[], id: string) => { const f = find(list, id)!, of = f.spot.in === null ? list : (find(list, f.spot.in)!.part as EditRepeat).steps; return `${f.spot.at + 1} of ${of.length}${f.spot.in === null ? '' : ', in a repeat'}`; };
  const change = (id: string, to: Partial<EditStep> & { repeat?: number }) => onChange(all.current.map((p) => p.id === id ? { ...p, ...to } as EditPart : isRepeat(p) ? { ...p, steps: p.steps.map((s) => s.id === id ? { ...s, ...to } as EditStep : s) } : p));
  const settle = (list: EditPart[], id: string, at: string) => { if (list === steps || JSON.stringify(list) === JSON.stringify(steps)) return; next.current = { id, at }; tellThem(`${name(find(list, id)!.part)}: ${where(list, id)}`); onChange(list); };
  const add = (into: string | null, first?: Partial<EditStep>) => { const id = `n${spare()}`, list = into === null ? steps : (find(steps, into)!.part as EditRepeat).steps; next.current = { id, at: 'select, .i-in' }; setOpen(id); onChange(put(steps, { id, kind: 'steady', secs: 600, from: zones[1]?.at ?? .65, ...first }, { in: into, at: list.length })); };
  const copy = (p: EditPart, spot: Spot) => { const n = spare(isRepeat(p) ? 1 + p.steps.length : 1), id = `n${n}`; next.current = { id, at: '.i-train-name, .i-train-many' }; onChange(put(steps, isRepeat(p) ? { ...p, id, steps: p.steps.map((s, i) => ({ ...s, id: `n${n + 1 + i}` })) } : { ...p, id }, { ...spot, at: spot.at + 1 })); };
  const remove = (p: EditPart, spot: Spot) => { const i = steps.findIndex((x) => x.id === (spot.in ?? p.id)), near = steps[i + 1] ?? steps[i - 1], group = spot.in === null ? null : steps[i] as EditRepeat; next.current = group && group.steps.length > 1 ? { id: group.id, at: '.i-train-many' } : near ? { id: near.id, at: '.i-train-name, .i-train-many' } : { id: '', at: '.i-train-add .i-btn' };
    // (the last one in a repeat takes the repeat with it, so that's what comes back)
    const [gone, was] = group?.steps.length === 1 ? [group, { in: null, at: i }] : [p, spot];
    onChange(without(steps, p.id)); const what = isRepeat(p) ? 'The repeat' : called(p, said); tell(`${what} is taken out`, () => onChange(put(all.current, gone, was))); };
  const again = (p: EditStep, spot: Spot, two: boolean) => { const id = `n${spare()}`, with2 = steps[spot.at + 1]; next.current = { id, at: '.i-train-many' }; onChange(steps.toSpliced(spot.at, two ? 2 : 1, { id, repeat: 3, steps: two ? [p, with2 as EditStep] : [p] })); };
  /** The gap nearest a height on the screen, among all those it could go in. */
  const nearest = (id: string, y: number) => {
    const it = find(steps, id)!; let best: { to: Spot; y: number; inside: boolean; by: number } | null = null;
    for (const list of box.current!.querySelectorAll<HTMLElement>('ol')) { const into = list.dataset.in ?? null; if (into !== null && isRepeat(it.part)) continue; const rows = [...list.children] as HTMLElement[];
      for (let i = 0; i <= rows.length; i++) { const at = i < rows.length ? rows[i]!.getBoundingClientRect().top : rows[i - 1]!.getBoundingClientRect().bottom, by = Math.abs(at - y); if (best && by >= best.by) continue; const same = it.spot.in === into; best = { to: { in: into, at: same && i > it.spot.at ? i - 1 : i }, y: at - box.current!.getBoundingClientRect().top, inside: into !== null, by }; } }
    return best;
  };
  const grip = (p: EditPart) => { const id = p.id; return <button type="button" class="i-train-grip" aria-label={`Move ${name(p)}`} aria-describedby={help} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setLift({ id, to: null, y: 0, inside: false }); }}
    onPointerMove={(e) => { if (lift?.id !== id) return; const n = nearest(id, e.clientY); if (n) setLift({ id, to: n.to, y: n.y, inside: n.inside }); /* (a long list goes along with it) */ const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('.i-train-step, .i-train-rep'); if (row && box.current!.contains(row)) row.scrollIntoView({ block: 'nearest' }); }}
    onPointerUp={() => { const to = lift?.to; setLift(null); if (to) settle(place(steps, id, to), id, '.i-train-grip'); }} onPointerCancel={() => setLift(null)} onLostPointerCapture={() => setLift(null)}
    onKeyDown={(e) => { if (e.key === 'Escape' && lift) { e.stopPropagation(); return setLift(null); } const by = { ArrowUp: -1, ArrowDown: 1 }[e.key] as 1 | -1 | undefined; if (!by) return; e.preventDefault(); settle(nudge(steps, id, by), id, '.i-train-grip'); }}><Glyph name="grip" /></button>; };
  const wrongs = (id: string) => wrong[id] && <p class="i-err" id={`${help}${id}`}>{wrong[id]}</p>, moves = (id: string) => [{ label: 'Move up', onPick: () => settle(nudge(steps, id, -1), id, '.i-train-step-h [aria-haspopup]') }, { label: 'Move down', onPick: () => settle(nudge(steps, id, 1), id, '.i-train-step-h [aria-haspopup]') }];
  /** (one that rises through zones is in none of them, so it names both) */
  const hard = (s: EditStep, z: number) => { const to = s.to ?? s.from, a = zoneOf(s.from, zones), b = zoneOf(to, zones); return `${a === b ? `Zone ${z}, ${zones[z - 1]!.name}` : `Zone ${a} to zone ${b}`}, ${to === s.from ? '' : `${percent(s.from)}% to `}${percent(to)}%`; };
  const one = (s: EditStep, spot: Spot) => {
    const on = open === s.id, mid = (s.from + (s.to ?? s.from)) / 2, z = zoneOf(mid, zones), free = s.kind === 'free', after = spot.in === null ? steps[spot.at + 1] : undefined, level = (zones.length === 5 ? [1, 2, 3, 5, 7][z - 1] : Math.min(7, z)) as Effort;
    return <li key={s.id} class="i-train-step" data-id={s.id} data-open={on || undefined} data-lift={lift?.id === s.id || undefined}><div class="i-train-step-h">{grip(s)}<i class="i-train-hue" data-level={free ? undefined : level} aria-hidden="true" /><div><button type="button" class="i-train-name" aria-expanded={on} aria-describedby={wrong[s.id] ? `${help}${s.id}` : undefined} onClick={() => setOpen(on ? '' : s.id)}>{called(s, said)}</button><p>{free ? 'However you feel' : hard(s, z)}</p>{wrongs(s.id)}</div>
      <Menu label={`More for ${called(s, said)}`} items={[...moves(s.id), ...(spot.in === null ? [{ label: 'Repeat it', glyph: 'repeat' as const, onPick: () => again(s, spot, false) }] : []), ...(after && !isRepeat(after) ? [{ label: 'Repeat it with the next', glyph: 'repeat' as const, onPick: () => again(s, spot, true) }] : []), { label: 'Copy it', onPick: () => copy(s, spot) }, { label: 'Take it out', glyph: 'bin', onPick: () => remove(s, spot) }]} /></div>
      {on && <div class="i-train-edit"><Select label="What" value={s.kind} onChange={(kind) => change(s.id, { kind, name: undefined })} options={(Object.keys(KINDS) as EditStep['kind'][]).map((value) => ({ value, label: KINDS[value] }))} />
        <Meant<Length> label="How long" hint="Minutes, or say 30 s, 400 m or 5 km" value={{ secs: s.secs, metres: s.metres }} none={{ is: {} }} write={said} read={lengthOf} onChange={(l) => change(s.id, { secs: l.secs, metres: l.metres })} />
        {!free && <><Select label="How hard" value={String(z)} onChange={(v) => change(s.id, { from: zones[Number(v) - 1]!.at, to: undefined })} options={zones.map((x, i) => ({ value: String(i + 1), label: `${i + 1}, ${x.name}` }))} />
          <div class="i-train-pair"><Meant<number> numeric label="% of threshold" value={s.from} write={percent} read={shareOf} onChange={(from) => change(s.id, { from })} /><Meant<number | undefined> numeric label="Ending at, if it changes" value={s.to} none={{ is: undefined }} write={(n) => n === undefined ? '' : percent(n)} read={shareOf} onChange={(to) => change(s.id, { to })} /></div></>}</div>}</li>;
  };
  return <div class="i-train-write" ref={box} role="group" aria-label={label}><p class="i-sr" id={help}>Drag it, or use the up and down arrow keys</p>{!steps.length && <p class="i-train-none">No steps yet. Most start with a gentle warm-up.</p>}
    {!!steps.length && <ol>{steps.map((p, at) => isRepeat(p) ? <li key={p.id} class="i-train-rep" data-id={p.id} data-lift={lift?.id === p.id || undefined}><div class="i-train-step-h">{grip(p)}<label><span>Repeat</span><input class="i-in i-train-many" type="number" inputMode="numeric" min={1} max={100} value={p.repeat} aria-label="Times to repeat" onChange={(e) => { const n = Math.min(100, Math.max(1, Math.round(Number(e.currentTarget.value)) || 1)); e.currentTarget.value = String(n); change(p.id, { repeat: n }); }} /><span>times</span></label>
      <Menu label="More for this repeat" items={[...moves(p.id), { label: 'Add a step to it', glyph: 'plus', onPick: () => add(p.id) }, { label: 'Copy it', onPick: () => copy(p, { in: null, at }) }, { label: 'Don’t repeat', onPick: () => { next.current = { id: p.steps[0]!.id, at: '.i-train-name' }; onChange(steps.toSpliced(at, 1, ...p.steps)); } }, { label: 'Take it all out', glyph: 'bin', onPick: () => remove(p, { in: null, at }) }]} /></div>{wrongs(p.id)}<ol data-in={p.id}>{p.steps.map((s, i) => one(s, { in: p.id, at: i }))}</ol></li> : one(p, { in: null, at }))}</ol>}
    {lift?.to && <i class="i-train-drop" data-in={lift.inside || undefined} style={{ '--y': `${lift.y}px` }} aria-hidden="true" />}<div class="i-train-add"><Button glyph="plus" onClick={() => add(null, steps.length ? undefined : { kind: 'warmup', from: zones[0]?.at ?? .5, to: zones[1]?.at ?? .65 })}>Add a step</Button></div><p class="i-sr" role="status">{told}</p></div>;
}

/* ---- how it felt ---- */
const FELT = ['Very easy', 'Easy', 'Easy', 'Steady', 'Steady', 'Hard', 'Hard', 'Very hard', 'Very hard', 'Everything you had'], RAMP = [1, 1, 2, 2, 3, 4, 5, 5, 6, 7];
/** One to ten, with a word for the one that's chosen. `ends` are what one and ten mean. */
export function Scale({ label, value, onChange, ends, words = FELT }: { label: string; value: number | null; onChange: (n: number) => void; ends: [string, string]; words?: string[] }) {
  const move = (e: TargetedKeyboardEvent<HTMLDivElement>) => { const n = { ArrowRight: (value ?? 0) + 1, ArrowUp: (value ?? 0) + 1, ArrowLeft: (value ?? 2) - 1, ArrowDown: (value ?? 2) - 1, Home: 1, End: 10 }[e.key]; if (n === undefined) return; e.preventDefault(); const to = Math.min(10, Math.max(1, n)); onChange(to); (e.currentTarget.children[to - 1] as HTMLElement).focus(); };
  return <div class="i-train-scale"><p><b>{label}</b><span aria-hidden="true">{value ? `${value}, ${words[value - 1]}` : ''}</span></p><div role="radiogroup" aria-label={label} onKeyDown={move}>{RAMP.map((l, i) => <button type="button" key={i} role="radio" aria-checked={value === i + 1} aria-label={`${i + 1}, ${words[i]}`} tabIndex={(value ?? 1) === i + 1 ? 0 : -1} onClick={() => onChange(i + 1)}>{i + 1}<i data-level={l} aria-hidden="true" /></button>)}</div><p aria-hidden="true"><small>{ends[0]}</small><small>{ends[1]}</small></p></div>;
}
