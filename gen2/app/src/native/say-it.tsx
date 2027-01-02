// The sheet the + opens in the app that was built from the ground up: it's said in one line, what was meant is under it, and one press adds it. Anything that needs more than a line
// goes on to the web's own sheet for it, with what's been said already in it.
import { useState } from 'preact/hooks';
import { Banner, Button, Choice, Field, Glyph, Row, Rows, Sheet, Stack, type GlyphName } from '@inflite/ui';
import { did, failed, items, me, useRoute } from '../data.ts';
import { AddSheet, Clash } from '../parts/add.tsx';
import { mondayOf } from '../parts/days.ts';
import { check, newItemOf, type AddKind, type Draft } from '../parts/draft.ts';
import { faceOf } from '../parts/faces.ts';
import { glyphOf } from '../parts/kinds.ts';
import { useNow } from '../parts/now.ts';
import { NONE, shown } from '../parts/shows.ts';
import { addDays, dayAt } from '../parts/words.ts';
import { rest8 } from './here.ts';
import { thenOf, toldOf } from './letter-told.ts';
import { picOf } from './wires.tsx';
import { heard, type Heard, type Sort } from './say-it.ts';

const GLYPH: Record<Heard['bits'][number]['of'], GlyphName> = { when: 'calendar', often: 'repeat', where: 'pin', who: 'people' }, KINDS: { value: Sort; label: string; glyph: GlyphName }[] = [{ value: 'event', label: 'Plan', glyph: 'calendar' }, { value: 'todo', label: 'To-do', glyph: 'check' }, { value: 'note', label: 'Note', glyph: 'note' }, { value: 'list', label: 'List', glyph: 'list' }];
/** The rest of what can be made, which an app from 8 on has beside those (letter-add.ts). An older one has them behind “Something else”. */
const REST: { kind: AddKind; label: string; glyph: GlyphName }[] = [{ kind: 'trip', label: 'Trip', glyph: 'trip' }, { kind: 'person', label: 'Person', glyph: glyphOf({ id: '', type: 'person' }) }, { kind: 'bill', label: 'Bill', glyph: 'money' }, { kind: 'place', label: 'Place', glyph: glyphOf({ id: '', type: 'place' }) }];
/** What somebody said, as the line begins: it's one line, and the field's only so long. */
const LONG = 500, lineOf = (t = '') => t.replace(/\s+/g, ' ').trim().slice(0, LONG);
/** `also`: what can be brought in instead, as a file or a route. `said`: words to begin with, and when they were said. */
export function SayIt({ over, also, said, onClose }: { over?: Partial<Draft>; said?: { text: string; at: number }; also: { label: string; glyph: GlyphName; does: () => void }[]; onClose: () => void }) {
  const { now, zone, today } = useNow(), [text, type] = useState(() => lineOf(said?.text)), [sort, pick] = useState<Sort>(), [on, go] = useState<{ kind?: AddKind; over: Partial<Draft> } | null>(null), [error, wrong] = useState(''), [at, move] = useState<{ day: string; from: string }>(), people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people;
  // (once it's been typed in, what it says is theirs and is meant now)
  const read = said && text === lineOf(said.text) ? { zone, now: said.at, today: dayAt(zone, said.at) } : undefined, h = heard(text, { now, zone, today }, { over, sort, at, ...(read ? { read } : {}), people: people?.map((p) => ({ id: p.id, name: p.name })) }), writes = h.sort === 'note' || h.sort === 'list', some = !!text.trim(), new8 = rest8();
  // (the week it's in, as what it runs into is asked for: one question between them)
  const on8 = new8 && some && h.sort === 'event' && h.draft.day || '', from = on8 && mondayOf(on8), week = useRoute('day.get', from ? { query: { from, to: addDays(from, 7) } } : null, { fresh: 60e3 }).data, its = week?.days.find((x) => x.date === on8);
  if (on) return <AddSheet kind={on.kind} over={on.over} onClose={onClose} />;
  const more = () => go({ kind: h.sort, over: some ? h.draft : { ...over } }), save = () => {
    if (!some) return wrong('Say what it is.'); if (h.wrong) return wrong(h.wrong); if (writes) return more(); const bad = Object.values(check(h.draft))[0]; if (bad) return wrong(bad);
    try { did(`“${h.draft.title.trim()}” is added`, items.make(newItemOf(h.draft))); onClose(); } catch (e) { wrong(failed(e).message); }
  };
  // (the app's reader puts the words that were understood, and what they came to, where they belong by these: reader.ts)
  const heardAs = JSON.stringify({ marks: h.marks.map((m) => m.at), of: h.bits.map((b) => h.marks.findIndex((m) => m.of === b.of)) });
  // (and what's on the card the app draws, by this: letter-add.ts)
  const told = !new8 ? undefined : JSON.stringify(some ? toldOf(h, { today, then: thenOf(h, its && { ...its, weather: shown(its, me.value?.day ?? NONE, today).weather }, week?.missing ?? [], { zone }), faces: h.draft.people.flatMap((id) => people?.filter((p) => p.id === id) ?? []).map((p) => { const pic = picOf(faceOf(p.account)); return { id: p.id, name: p.name, ...(pic ? { pic } : {}) }; }) }) : null);
  return <Sheet of="" title="Add" onClose={onClose} footer={<Button kind="go" onClick={save}>{writes ? 'Go on' : 'Add it'}</Button>}>
    <div data-said={heardAs} data-adding={told}><Stack><Field label="Say it" value={text} onInput={(v) => { type(v); wrong(''); move(undefined); }} placeholder="Lunch with Priya on Saturday at one" autoFocus maxLength={LONG} onEnter={save} />
    {some && h.bits.length > 0 && <Rows>{h.bits.map((b) => <Row key={b.of} wrap lead={<Glyph name={GLYPH[b.of]} />} title={b.text} onOpen={more} />)}</Rows>}</Stack></div>
    {error && <Banner tone="bad">{error}</Banner>}{some && h.sort === 'event' && <Clash d={h.draft} setD={(f) => { const d = f(h.draft); move({ day: d.day, from: d.from }); }} how={null} />}
    <div data-glyphs={KINDS.map((k) => k.glyph).join(' ')}><Choice<Sort> label="What it is" value={some || sort ? h.sort : ''} onChange={pick} options={KINDS} /></div>
    <Rows>{(new8 || some && !writes) && <Row lead={<Glyph name="edit" />} title="Say more about it" onOpen={more} />}{also.map((x) => <Row key={x.label} lead={<Glyph name={x.glyph} />} title={x.label} onOpen={() => { onClose(); x.does(); }} />)}{new8 ? REST.map((x) => <Row key={x.kind} lead={<Glyph name={x.glyph} />} title={x.label} onOpen={() => go({ kind: x.kind, over: { ...over, ...(some ? { title: h.draft.title } : {}) } })} />) : <Row lead={<Glyph name="more" />} title="Something else" onOpen={() => go({ over: { ...over } })} />}</Rows>
  </Sheet>;
}
