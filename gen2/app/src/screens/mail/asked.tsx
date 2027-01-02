// Who's coming to something others were asked to by email, and what a letter asks of their day.
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Asks, Avatar, Button, Glyph, Label, Line, Row, Rows, Stack, Text, say } from '@inflite/ui';
import { answer, useRoute } from '../../data.ts';
import { plain, said, shortName, type Draft, type Letter } from '../../parts/mail.ts';
import { useNow } from '../../parts/now.ts';
import { askedFree, clash, type Asked } from '../../parts/spot.ts';
import { allDayIn, isPlan } from '../../parts/today.ts';
import { addDays, cap, dayAt, dayShort, timeAt } from '../../parts/words.ts';
import { freeTimes, type Plan } from './plan.tsx';

export type Ask = AnswerOf<'mail.asked'>['asks'][number];
/** What one of them has said to it. */
export const says = (a: Ask, g: Ask['guests'][number]) => !g.reached ? 'It didn’t reach them' : g.answer === 'yes' ? 'Coming' : g.answer === 'no' ? a.times ? 'None suit' : 'Can’t make it' : a.off ? 'Told it’s off' : 'Hasn’t said';
/** Everyone who was asked, and what they've said. */
export const Guests = ({ of }: { of: Ask }) => <Rows>{of.guests.map((g) => <Row key={g.id} wrap lead={<Avatar id={g.address} name={plain(g.name) || g.address} />} title={plain(g.name) || plain(g.address)} detail={g.note ? `“${plain(g.note)}”` : undefined} end={g.answer === 'yes' ? <Line gap={1}><Glyph name="check" /><Text as="span" tone="good" strong>{says(of, g)}</Text></Line> : <Text as="span" tone="mut">{says(of, g)}</Text>} />)}</Rows>;
/** On the event's own page. */
export function WhoIsComing({ item }: { item: string }) {
  const r = useRoute('mail.asked', { query: { item } }), all = r.data?.asks.filter((a) => a.guests.length) ?? []; if (!all.length) return null; const on = all.some((a) => !a.off && !a.over);
  return <div><Label>Who’s coming</Label><Stack gap={2}>{all.map((a) => <Guests key={a.id} of={a} />)}{on && <Text size={2} tone="mut">They’re told if you move it or call it off.</Text>}</Stack></div>;
}

const asPage = (text: string) => ({ text, html: text.split('\n').map((l) => `<p>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;') || '<br>'}</p>`).join('') });
/** What's said of their day when a letter asks if they're free, and what can be begun from it: the likelier answer first. `title`: when it asks about, and `day` which day that is, where it names one. */
export interface Free { says: string; title?: string; day?: string; acts: { id: 'yes' | 'no' | 'times'; label: string; does: () => void; off?: boolean }[] }
export function useFree(of: Letter | null, begin: (over: Partial<Draft>) => void): Free | null {
  const { now, zone, today } = useNow(), asks = useMemo((): Asked | null => { if (!of) return null; const x = askedFree(said(of.text).words, { now: Date.parse(of.at), zone, today: dayAt(zone, of.at) }); return !x || (x.kind === 'free' ? x.starts ? Date.parse(x.starts) <= now : x.day < today : x.to <= today) ? null : x; }, [of?.id, zone, today]), [day, setDay] = useState<string>(), [busy, setBusy] = useState(false), name = of ? shortName(of.from) : '';
  const on = asks?.kind === 'free' ? `${dayShort(asks.day, today)}` : '', when = asks?.kind === 'free' ? `${/^to/.test(on) ? '' : 'on '}${on}${asks.time ? ` at ${asks.time}` : ''}` : '', [free, setFree] = useState(true);
  useEffect(() => { setDay(undefined); if (asks?.kind !== 'free') return; let live = true; void answer('day.get', { query: { from: asks.day, to: addDays(asks.day, 1) } }).then(({ data }) => {
    if (!live) return; const its = data.days[0]?.moments ?? [], things = its.filter((m) => m.slot === 'timed' && m.at && isPlan(m)).map((m) => ({ title: plain(m.title) || 'something', starts: m.at!, ends: m.until })), all = allDayIn(its), away = all && plain(all.title), then = when.replace(/ at .*$/, ''), hit = asks.starts ? clash(asks.starts, 60, things) : null, first = things[0];
    setFree(!hit); setDay(asks.starts ? hit ? `You have ${hit} ${then} at ${timeAt(zone, things.find((t) => t.title === hit)!.starts)}.` : away ? `You have ${away} ${then}.` : `You’re free ${when}.` : !first ? away ? `You have ${away} ${then}.` : `You’ve nothing ${when}.` : `You have ${first.title} at ${timeAt(zone, first.starts)} ${when}${things.length > 1 ? `, and ${things.length - 1} more` : ''}.`);
  }, () => {}); return () => { live = false; }; }, [asks]);
  if (!asks) return null;
  if (asks.kind === 'when') return { says: `${name} asks when you’re free${/^on /.test(asks.name) ? ` ${asks.name}` : `, ${asks.name}`}.`, acts: [{ id: 'times', label: busy ? 'Looking' : 'Offer times you’re free', off: busy, does: () => { setBusy(true); void freeTimes(asks.doing, asks.from < today ? today : asks.from, asks.to, zone, now).then((times) => { if (times.length < 2) return say(`You haven’t two times free ${asks.name}.`); begin({ ...asPage(`Hi ${name},\n\nHere are some times I’m free. Pick whichever suits you.`), plan: { title: asks.doing.title, zone, ask: true, times } satisfies Plan }); }, () => say('Your free times can’t be looked up just now.')).finally(() => setBusy(false)); } }] };
  if (!day) return null; const yes = () => begin(asPage(`Yes, I’m free ${when}.`)), no = () => begin(asPage(`Sorry, I can’t do ${asks.time ? when.replace(/^on /, '') : on}.`));
  const both = [{ id: 'yes' as const, label: 'Say you’re free', does: yes }, { id: 'no' as const, label: 'Say you can’t', does: no }]; return { says: day, title: cap(when.replace(/^on /, '')), day: asks.day, acts: free ? both : both.reverse() };
}
/** A letter that asks whether they're free: what their day says, and an answer begun with one press. Nothing's sent by it. */
export function FreeAsk({ of, begin }: { of: Letter; begin: (over: Partial<Draft>) => void }) {
  const it = useFree(of, begin); return it && <Asks actions={<>{it.acts.map((a, i) => <Button key={a.id} kind={i ? 'plain' : undefined} disabled={a.off} onClick={a.does}>{a.label}</Button>)}</>}>{it.says}</Asks>;
}
