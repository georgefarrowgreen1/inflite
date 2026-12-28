// Saying whether you're coming, from the link in an email, at /coming#code. Anyone can: there's nothing to sign in to, and it shows only what they were
// asked to. The code is read from after the #, which no server's ever sent in an address, and only a press of the button here answers: things that open
// every link in an email don't, and neither does arriving from “I'm coming”, which only picks it.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnswerOf } from '@inflite/contract';
import { Answers, AskedPage, Button, Field, Text, Waiting } from '@inflite/ui';
import { call, failed, type CallFailed } from '../data.ts';
import { Trouble, cut, useDoing } from '../parts/doing.tsx';
import { plain } from '../parts/mail.ts';
import { dateName, dayAt, daysName, timeAt, weekdayName } from '../parts/words.ts';
import { useTitle, type ScreenProps } from '../router.ts';

type Asked = AnswerOf<'coming.look'>;
const read = () => { const m = /^(gst_[a-z0-9]{10,40}\.[\w-]{22})(?:\.(yes|no|[0-4]))?$/.exec(location.hash.slice(1)); return { code: m?.[1] ?? '', pick: m?.[2] ?? '' }; };
/** What it says it's from: the first name of somebody, or the whole of an address or a business. */
const first = (from: string) => { const n = plain(from).trim(); return /^\p{L}[\p{L}'’-]+ \p{L}[\p{L}'’-]+$/u.test(n) ? n.split(' ')[0]! : n || 'They'; };
export default function Coming(_: ScreenProps) {
  const [{ code, pick }, set] = useState(read), [asked, have] = useState<Asked | null>(null), [bad, fail] = useState<CallFailed | null>(null), [value, choose] = useState(''), [note, write] = useState(''), [told, tell] = useState(false), doing = useDoing(), touched = useRef(false);
  useEffect(() => { const next = () => set(read()); addEventListener('hashchange', next); return () => removeEventListener('hashchange', next); }, []);
  const look = () => { fail(null); if (!code) return; void call('coming.look', { body: { code } }).then((x) => {
    // (the button they pressed is picked for them, over what they said before: that's why they pressed it. A time is the one it was in the message)
    const its = /^\d$/.test(pick) && x.times?.find((t) => t.n === Number(pick)); have(x); tell(false); if (touched.current) return; write(x.note); choose(x.times ? x.answer === 'no' && !pick ? 'no' : pick === 'no' ? 'no' : its ? its.starts : '' : pick === 'yes' || pick === 'no' ? pick : x.answer ?? '');
  }, (e) => fail(failed(e))); };
  useEffect(() => { have(null); touched.current = false; look(); }, [code, pick]);
  useTitle(asked?.title ? plain(asked.title) : 'Are you coming?');
  const about = <Button href="/about" wide>What’s InFlite?</Button>;
  if (!code || bad?.code === 'not_found' || bad?.code === 'bad_request') return <AskedPage title="This link doesn’t work" actions={about}><p>Open it again from the email it came in. If it still doesn’t, answer the email instead.</p></AskedPage>;
  if (bad) return <AskedPage title="This can’t be opened just now" actions={<Button kind="go" wide onClick={look}>Try again</Button>}><p>{bad.message}</p></AskedPage>;
  if (!asked) return <AskedPage title="Are you coming?"><Waiting lines={4} label="Opening it" /></AskedPage>;
  if (asked.state === 'over') return <AskedPage title="This is over" actions={about}><p>There’s nothing left to answer.</p></AskedPage>;
  const zone = asked.zone ?? 'Europe/London', today = dayAt(zone, Date.now()), day = (d: string) => `${weekdayName(d)} ${dateName(d, today)}`, away = zone !== Intl.DateTimeFormat().resolvedOptions().timeZone && (asked.starts || asked.times?.length), at = (t: string) => `${day(dayAt(zone, t))} at ${timeAt(zone, t)}`;
  const who = first(asked.from), what = plain(asked.title ?? ''), place = asked.place && plain(asked.place), its = { title: asked.starts ? `${what} at ${timeAt(zone, asked.starts)}` : what, place, ...(asked.starts ? { day: day(dayAt(zone, asked.starts)) } : asked.allDay ? { day: asked.allDayUntil && asked.allDayUntil > asked.allDay ? daysName(asked.allDay, asked.allDayUntil, today) : day(asked.allDay) } : {}) };
  if (asked.state === 'off') return <AskedPage {...its} who={`${who} has called this off`} actions={about} />;
  const send = () => { if (value && !cut()) void doing.run(async () => { try { have(await call('coming.say', { body: { code, answer: value === 'no' ? 'no' : 'yes', ...(asked.times && value !== 'no' ? { starts: value } : {}), version: asked.version, note: note.trim() } })); tell(true); } catch (e) { if (failed(e).code === 'changed_elsewhere') { choose(''); look(); } throw e; } }); };
  if (told) return <AskedPage {...its} who={asked.answer === 'yes' ? 'You’re coming' : asked.times ? 'None of those suit you' : 'You can’t make it'} actions={(asked.answer === 'no' || !!asked.starts || !!asked.allDay) && <Button wide onClick={() => { tell(false); choose(asked.times ? '' : asked.answer ?? ''); }}>Change your answer</Button>}><Text tone="mut" live>{`${who} has been told.`}</Text></AskedPage>;
  const hand = (f: () => void) => { touched.current = true; f(); }, options = asked.times ? [...asked.times.map((t) => ({ value: t.starts, label: at(t.starts) })), { value: 'no', label: asked.times.length > 1 ? 'None of these' : 'I can’t make it' }] : [{ value: 'yes', label: 'I’m coming' }, { value: 'no', label: 'I can’t make it' }];
  return <AskedPage {...its} who={`${who} is asking you`} actions={<Button kind={value ? 'go' : undefined} wide disabled={!value || cut() || !!doing.busy} onClick={send}>{doing.busy ? 'Telling them' : `Tell ${who}`}</Button>}>
    {away && <p>{`Times are in ${zone.split('/').at(-1)!.replace(/_/g, ' ')}.`}</p>}{!!asked.others?.length && <p>{`Also asked: ${asked.others.map(plain).join(', ')}`}</p>}
    <Answers label={asked.times ? 'Which time suits you?' : 'Are you coming?'} value={value} onChange={(v) => hand(() => choose(v))} options={options} />
    <Field label={`Add a note to ${who}`} value={note} onInput={(v) => hand(() => write(v))} rows={2} maxLength={500} /><Trouble of={doing.error} />{cut() && <Text tone="mut" live>You’re offline. Send it when you’re back.</Text>}</AskedPage>;
}
