// An email and its answers, for the app to draw, from what the web's own page under it has (../screens/mail/conversation.tsx): the same letters, open and shut as
// they are there, and the same done with them. Whatever only that page can show as it should be, and an answer while it's written, is left to be read off it.
import { useState } from 'preact/hooks';
import { wordsAlone, type MenuItem } from '@inflite/ui';
import { me } from '../data.ts';
import { AddSheet } from '../parts/add.tsx';
import { faceOf } from '../parts/faces.ts';
import { nameOf, plain, said } from '../parts/mail.ts';
import { useNow } from '../parts/now.ts';
import { ago } from '../parts/words.ts';
import { useWhose } from '../parts/whose.ts';
import { useFree } from '../screens/mail/asked.tsx';
import { detailsSaid, standing, toSaid, type Standing } from '../screens/mail/conversation.tsx';
import { DOES, doesIn } from '../screens/mail/shared.tsx';
import { asksMore, deep14, whole } from './here.ts';
import { DeepLetter } from './letter-deep.tsx';
import { letterPaper } from './letter-paper.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import type { Act } from './paper.ts';
import { openOut } from './out.ts';
import { Not, picOf, sheet, usePaper, useShellSaid } from './wires.tsx';

const Letter: Maker = (p) => {
  // (an app at 14 draws it whatever it is, and whatever's after its address. While it's being written or answered, on its way or couldn't be had, that page says so and the app draws what it says)
  const x = standing.value; if (deep14() && x && x.id === p.id && !x.all.writing) return <DeepLetter key={x.id} {...p} x={x} />;
  const its = x && x.id === p.id && !x.only && whole() && !asksMore(p.query); return its ? <Open key={x.id} {...p} x={x} /> : <Not say={p.say} wait={false} />;
};
function Open({ at, say, x }: MakerProps & { x: Standing }) {
  const { now, zone, today } = useNow(), whose = useWhose(), shell = useShellSaid(at), [unfolded, unfold] = useState<ReadonlySet<string>>(new Set()), [full, fill] = useState<ReadonlySet<string>>(new Set()), does: Does = {}, last = x.last!;
  const free = useFree(x.asks, (over) => { if (x.asks) x.begin(x.asks, 'reply', over); }), turned = (s: ReadonlySet<string>, id: string) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; };
  const acts = (all: MenuItem[], id: string): Act[] => all.flatMap((i, n) => { const act = i.onPick; if (!act) return []; does[`${id}:${n}`] = act; return [{ id: `${id}:${n}`, label: i.label, ...(i.glyph ? { glyph: i.glyph } : {}) }]; });
  const all = x.messages.map((m) => {
    const mine = m.state !== 'received' || !!m.proved && x.own.some((a) => a.toLowerCase() === m.from.address.toLowerCase()), who = whose.of(m.from.address), name = mine ? 'You' : nameOf(m.from), body = said((m.html ? wordsAlone(m.html) : null) || m.text), pic = picOf(mine ? faceOf(me.value?.account) : whose.face({ id: m.id, address: m.from.address, labels: m.unproved ? ['Unverified'] : [] }));
    does[`open:${m.id}`] = () => x.toggle(m.id); does[`who:${m.id}`] = () => x.who(m); does[`quoted:${m.id}`] = () => unfold((s) => turned(s, m.id));
    return { id: m.id, open: x.open.has(m.id), mine, name, face: { id: who?.id ?? (m.from.address || m.id), name: mine ? me.value?.name || name : name, ...(pic ? { pic } : {}) }, address: mine || plain(m.from.address) === name ? '' : plain(m.from.address), to: toSaid(m, x.own), time: ago(m.at, now, zone), words: body.words.trim(), ...(body.quoted ? { quoted: body.quoted.replace(/^> ?/gm, '') } : {}), unfolded: unfolded.has(m.id),
      elsewhere: m.replyTo && !mine ? `An answer goes to ${plain(m.replyTo)}, not to the address it came from.` : '', details: full.has(m.id) ? detailsSaid(m, zone, today) : '', tools: acts([...x.toolsOf(m), { label: full.has(m.id) ? 'Hide the details' : 'Show the details', glyph: 'list', onPick: () => fill((s) => turned(s, m.id)) }], `tool:${m.id}`) };
  });
  for (const w of x.first) does[`do:${w}`] = () => x.does(w); for (const a of free?.acts ?? []) does[`free:${a.id}`] = a.does;
  x.times.forEach((t, i) => { does[`add:${i}`] = () => sheet((shut) => <AddSheet kind="event" over={{ title: x.subject.replace(/^(?:re|fwd?):\s*/i, ''), day: today, from: /\b(\d{1,2}:\d\d)\b/.exec(t)?.[1]?.padStart(5, '0') ?? '' }} onClose={shut} onDone={() => {}} />); });
  Object.assign(does, { reply: () => x.begin(last, 'reply'), all: () => x.begin(last, 'all'), forward: () => x.begin(last, 'forward') });
  const { paper, out } = letterPaper({
    subject: x.subject, from: x.from, all, notes: shell, first: x.first.filter((w) => w === 'archive' || w === 'bin').map((w) => ({ id: `do:${w}`, label: doesIn(w, x.box), glyph: DOES[w].glyph })), more: [...x.first.filter((w) => w !== 'archive' && w !== 'bin').map((w) => ({ id: `do:${w}`, label: doesIn(w, x.box), glyph: DOES[w].glyph })), ...acts(x.menu, 'menu')],
    free: free && { ...free, acts: free.acts.map((a) => ({ id: `free:${a.id}`, label: a.label, ...(a.off ? { off: true } : {}) })) }, times: x.times.map(plain),
    answers: [{ id: 'reply', label: 'Reply', glyph: 'reply' }, ...(x.many ? [{ id: 'all', label: 'Reply to all', glyph: 'people' }] : []), { id: 'forward', label: 'Forward', glyph: 'forward' }],
  });
  // (somewhere that isn't InFlite opens where the phone opens such things)
  for (const [id, href] of Object.entries(out)) does[id] = () => { openOut(href); };
  usePaper(say, paper, does); return null;
}
export default Letter;
