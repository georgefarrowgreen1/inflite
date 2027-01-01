// What Ask's mind came to, on the web's own page: the same as the app's own page of it says (native/mind.tsx), from the same place, in rows and words and without its pictures. It's under the app's
// page, for when that can't be drawn or is in the way of something only this one can do. Only fetched in the app, where there's a mind (../ask.tsx).
import { useEffect, useState } from 'preact/hooks';
import { AskBox, AskFrom, AskHead, AskPicks, AskRoom, AskSaid, AskThinks, AskTurn, Button, Card, Field, Figures, Glyph, Hidden, Label, Line, Message, Orb, Row, Rows, Say, Stack, Text, AskBars } from '@inflite/ui';
import { press, useMinded } from '../../native/mind-does.ts'; import { figOf } from '../../native/mind-held.ts'; import { mindPaper, type Press } from '../../native/mind-paper.ts'; import type { Block, SaidSoFar, Slot } from '../../native/parts-mind.ts'; import { GOING } from './next/going.ts';

/** Its own line breaks are part of what it says. */
const Lines = ({ of }: { of: string }) => <Stack gap={1}>{of.split('\n').map((l, i) => <Text key={i}>{l || '\u00a0'}</Text>)}</Stack>;
/** Something it's written for them, to put right before it's kept. */
function Written({ title, about, text, onSave }: { title: string; about?: string; text: string; onSave?: (text: string) => void }) {
  const [now, write] = useState<string | null>(null); return <Card title={title} actions={!onSave ? undefined : now === null ? <Button onClick={() => write(text)}>Change it</Button> : <><Button kind="go" disabled={!now.trim()} onClick={() => { onSave(now); write(null); }}>Save</Button><Button kind="plain" onClick={() => write(null)}>Leave it</Button></>}>{about && <Text size={2} tone="mut">Subject: {about}</Text>}{now === null ? <Lines of={text} /> : <Field label={title} hideLabel rows={8} value={now} onInput={write} />}</Card>;
}
function Shown({ of: b, does, run }: { of: Block; does: Record<string, Press>; run: (id: string, value?: string) => void }) {
  switch (b.b) {
    case 'finds': return <Rows>{b.items.map((f) => <Row key={f.id} wrap title={f.title} detail={f.detail} href={f.href} />)}</Rows>; case 'rows': return <Rows>{b.items.map((r) => <Row key={r.id} wrap title={r.off ? <s>{r.title}</s> : r.title} detail={r.detail} href={r.href} lead={r.time ? <Text size={2} num as="span">{r.time}</Text> : undefined} />)}</Rows>;
    case 'keys': return <Rows>{b.items.map((k, i) => <Row key={i} wrap title={[k.day, k.name].filter(Boolean).join(', ')} end={k.end} />)}</Rows>; case 'blocks': case 'line': return <Text size={2} tone="mut">{b.says}</Text>; case 'figures': return <Figures>{b.items.map((f) => <div key={f.label}><b>{f.value}</b><span>{f.label}</span></div>)}</Figures>; case 'words': return b.large ? <Text size={5} strong>{b.text}</Text> : b.quiet ? <Text size={2} tone="mut">{b.text}</Text> : <Lines of={b.text} />;
    case 'list': return <div>{b.title && <Label>{b.title}</Label>}<Rows>{b.items.map((x, i) => <Row key={i} wrap title={b.numbered ? `${i + 1}. ${x}` : x} />)}</Rows></div>; case 'table': return <div>{b.title && <Label>{b.title}</Label>}<Rows>{b.rows.map((r, i) => <Row key={i} wrap title={r[0]} detail={r.slice(1).map((c, n) => c && `${b.heads[n + 1]}: ${c}`).filter(Boolean).join(', ')} />)}</Rows></div>;
    case 'source': return <Card title={[b.who, b.when].filter(Boolean).join(', ')} href={b.href}><Stack gap={2}>{b.lines.map((l, i) => <Text key={i} strong={l.lit}>{l.text}</Text>)}</Stack></Card>; case 'draft': return <Written title={`To ${b.to}`} about={b.subject} text={b.text} onSave={(t) => run(b.id, t)} />; case 'wrote': return <Written title={b.title ?? 'Written for you'} text={b.text} onSave={(t) => run(b.id, t)} />;
    case 'chips': return <><AskPicks items={b.items.filter((x) => does[x.id]).map((x) => ({ label: x.label, as: x.id }))} onPick={run} />{b.items.some((x) => x.href) && <Line>{b.items.filter((x) => x.href).map((x) => <Button key={x.id} href={x.href}>{x.label}</Button>)}</Line>}</>; default: return null;
  }
}
/** How many seconds it is until something goes to somebody. It isn't read out as it counts: that it's going to be sent was. */
function Counts({ till }: { till: number }) {
  const left = () => Math.max(0, Math.ceil((till - Date.now()) / 1000)), [n, set] = useState(left); useEffect(() => { set(left()); const t = setInterval(() => set(left()), 250); return () => clearInterval(t); }, [till]); return <Text as="span" num tone="mut">in {n}</Text>;
}
/** The one row over the box, as it is over the line in the app: gold, one or two quiet ones, or what it's doing. */
function Over({ slot, run }: { slot: Slot; run: (id: string) => void }) {
  switch (slot.s) {
    case 'gold': return <Line><Button kind="go" disabled={slot.going} onClick={() => run(slot.id)}>{slot.label}</Button></Line>;
    case 'quiet': return <Line>{slot.items.map((a) => a.href ? <Button key={a.id} href={a.href}>{a.label}</Button> : <Button key={a.id} onClick={() => run(a.id)}>{a.label}</Button>)}</Line>;
    case 'doing': return <AskThinks end={slot.stop && <>{slot.till !== undefined && <Counts till={slot.till} />}<Button onClick={() => run(slot.stop!)}>Stop</Button></>}>{slot.words}</AskThinks>;
  }
}
/** Everything that's been said, each a press from its page. */
const MARK = { kept: 'Kept', unsent: 'Not sent yet' };
const SoFar = ({ said, run }: { said: SaidSoFar; run: (id: string) => void }) => <div><Label>{said.title}</Label><Rows>{said.rows.map((x) => <Row key={x.id} wrap on={x.on} title={x.asked} detail={x.title} end={x.mark && <Text as="span" size={2} tone="mut">{MARK[x.mark]}</Text>} onOpen={() => run(x.id)} />)}</Rows></div>;
export default function Minded() {
  const seen = useMinded(), { of } = seen, [text, write] = useState(''), [all, open] = useState(false), [hold, holds] = useState<{ on: string; id: string } | null>(null), { paper, does } = mindPaper({ ...seen, holds: true, shell: [], about: { is: 'none' } }), m = (paper.parts[0] as Extract<(typeof paper.parts)[number], { k: 'mind' }>), { slot, line } = m.pill, { said } = m;
  const run = (id: string, value?: string) => { const p = does[id]; if (p) void press(p, of, value); }, /* (what's said while a figure's held is of that, and of the page it's on) */ held = hold && hold.on === of?.id ? m.held?.find((h) => h.id === hold.id) : undefined, send = () => { const t = text; write(''); open(false); holds(null); run(held ? figOf(held.id) : 'say', t); }, looks = m.state === 'look', gone = !!said && all;
  // (read out once it's all there, and again when it's kept, put back or couldn't be: never word by word. While something they've said on it is thought about, the page is the one that was there)
  const ready = of && !m.writing && !looks, page = looks ? of?.of ?? of?.id : of?.id, now = ready ? `${of.id} ${m.state} ${of.wrong ?? ''}` : '', heard = ready ? [m.state === 'done' && of.state === 'done' ? 'Done' : '', of.wrong ?? '', m.title ?? '', m.says ?? '', m.how?.heard ?? ''].filter(Boolean).join('. ') : '';
  const pic = m.picture, bars = GOING.on && pic?.p === 'bars' && m.blocks.some((b) => b.b === 'words' && b.text === pic.says) ? pic : null;
  return <AskRoom open={!of}>{!of ? <><AskHead><Orb size="large" /></AskHead>{m.blocks.map((b) => <Shown key={b.id} of={b} does={does} run={run} />)}{m.openers && <AskPicks items={m.openers.map((o) => ({ label: o.label, as: o.id }))} onPick={run} />}</>
    : <Stack gap={4}>{gone && <SoFar said={said} run={(id) => { open(false); run(id); }} />}{m.asked && <Message mine>{m.asked}</Message>}{m.title && <AskTurn key={page} label="Answer" asked={!m.writing} now={now}><Stack gap={4}><AskSaid detail={m.says} holds={m.held} held={held?.id} onHold={(id) => holds(id && of ? { on: of.id, id } : null)} from={held && <AskFrom steps={held.rows} says={held.says}>{held.open && <Button href={held.open.href}>{held.open.label}</Button>}</AskFrom>}>{m.title}</AskSaid>{m.how && <Text size={2} strong><span aria-hidden="true">{m.how.says}</span><Hidden>{m.how.heard}</Hidden></Text>}{/* (bars that say what they are on the page itself are drawn, and the rest of its pictures are in words here) */}{bars ? <AskBars label={bars.says} bars={bars.items.map((b) => ({ part: b.part, name: b.label, is: b.missed ? 'missed' : b.ink === 'rest' ? 'pale' : b.ink === 'base' ? 'next' : undefined }))} /> : m.picture && <Text size={2} tone="mut">{m.picture.says}</Text>}{m.blocks.map((b) => <Shown key={b.id} of={b} does={does} run={run} />)}</Stack></AskTurn>}{!m.title && m.blocks.map((b) => <Shown key={b.id} of={b} does={does} run={run} />)}
      <Line>{said && <Button kind="plain" aria-expanded={all} onClick={() => open(!all)}>Said so far</Button>}<Button kind="plain" onClick={() => { open(false); run('new'); }}><Glyph name="plus" /> Start something new</Button></Line></Stack>}
    {/* (the cursor's still in the box for whoever typed it, so it's said from here, which is there before there's anything to say) */}<Hidden live>{heard}</Hidden><AskBox><Stack gap={3}>{slot && <Over slot={slot} run={run} />}<Say label="Ask" placeholder={(held?.line ?? line)?.words ?? 'Ask anything'} value={text} onInput={write} onSend={send} quiet={!text.trim()} /></Stack></AskBox></AskRoom>;
}
