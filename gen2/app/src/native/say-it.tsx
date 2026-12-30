// The sheet the + opens in the app that was built from the ground up: it's said in one line, what was meant is under it, and one press adds it. Anything that needs more than a line
// goes on to the web's own sheet for it, with what's been said already in it.
import { useState } from 'preact/hooks';
import { Banner, Button, Choice, Field, Glyph, Row, Rows, Sheet, Stack, type GlyphName } from '@inflite/ui';
import { did, failed, items, useRoute } from '../data.ts';
import { AddSheet, Clash } from '../parts/add.tsx';
import { check, newItemOf, type AddKind, type Draft } from '../parts/draft.ts';
import { useNow } from '../parts/now.ts';
import { heard, type Heard, type Sort } from './say-it.ts';

const GLYPH: Record<Heard['bits'][number]['of'], GlyphName> = { when: 'calendar', often: 'repeat', where: 'pin', who: 'people' }, KINDS: { value: Sort; label: string; glyph: GlyphName }[] = [{ value: 'event', label: 'Plan', glyph: 'calendar' }, { value: 'todo', label: 'To-do', glyph: 'check' }, { value: 'note', label: 'Note', glyph: 'note' }, { value: 'list', label: 'List', glyph: 'list' }];
/** `also`: what can be brought in instead, as a file or a route. */
export function SayIt({ over, also, onClose }: { over?: Partial<Draft>; also: { label: string; glyph: GlyphName; does: () => void }[]; onClose: () => void }) {
  const { now, zone, today } = useNow(), [text, type] = useState(''), [sort, pick] = useState<Sort>(), [on, go] = useState<{ kind?: AddKind; over: Partial<Draft> } | null>(null), [error, wrong] = useState(''), [at, move] = useState<{ day: string; from: string }>(), people = useRoute('people.list', {}, { fresh: 60e3 }).data?.people;
  const h = heard(text, { now, zone, today }, { over, sort, at, people: people?.map((p) => ({ id: p.id, name: p.name })) }), writes = h.sort === 'note' || h.sort === 'list', some = !!text.trim();
  if (on) return <AddSheet kind={on.kind} over={on.over} onClose={onClose} />;
  const more = () => go({ kind: h.sort, over: some ? h.draft : { ...over } }), save = () => {
    if (!some) return wrong('Say what it is.'); if (h.wrong) return wrong(h.wrong); if (writes) return more(); const bad = Object.values(check(h.draft))[0]; if (bad) return wrong(bad);
    try { did(`“${h.draft.title.trim()}” is added`, items.make(newItemOf(h.draft))); onClose(); } catch (e) { wrong(failed(e).message); }
  };
  // (the app's reader puts the words that were understood, and what they came to, where they belong by these: reader.ts)
  const heardAs = JSON.stringify({ marks: h.marks.map((m) => m.at), of: h.bits.map((b) => h.marks.findIndex((m) => m.of === b.of)) });
  return <Sheet title="Add" onClose={onClose} footer={<Button kind="go" onClick={save}>{writes ? 'Go on' : 'Add it'}</Button>}>
    <div data-said={heardAs}><Stack><Field label="Say it" value={text} onInput={(v) => { type(v); wrong(''); move(undefined); }} placeholder="Lunch with Priya on Saturday at one" autoFocus maxLength={500} onEnter={save} />
    {some && h.bits.length > 0 && <Rows>{h.bits.map((b) => <Row key={b.of} wrap lead={<Glyph name={GLYPH[b.of]} />} title={b.text} onOpen={more} />)}</Rows>}</Stack></div>
    {error && <Banner tone="bad">{error}</Banner>}{some && h.sort === 'event' && <Clash d={h.draft} setD={(f) => { const d = f(h.draft); move({ day: d.day, from: d.from }); }} how={null} />}
    <div data-glyphs={KINDS.map((k) => k.glyph).join(' ')}><Choice<Sort> label="What it is" value={some || sort ? h.sort : ''} onChange={pick} options={KINDS} /></div>
    <Rows>{some && !writes && <Row lead={<Glyph name="edit" />} title="Say more about it" onOpen={more} />}{also.map((x) => <Row key={x.label} lead={<Glyph name={x.glyph} />} title={x.label} onOpen={() => { onClose(); x.does(); }} />)}<Row lead={<Glyph name="more" />} title="Something else" onOpen={() => go({ over: { ...over } })} /></Rows>
  </Sheet>;
}
