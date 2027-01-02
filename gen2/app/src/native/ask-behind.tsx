// What's behind Ask, for the app to draw from 14 on: what was asked before, what it remembers, the model here, and a conversation gone back to. All of it is on this phone, and what each thing does is the web's own page's (../screens/ask/pages.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { me, online, useRoute } from '../data.ts';
import { useUnlock } from '../parts/locked.tsx';
import { useNow } from '../parts/now.ts';
import { go } from '../router.ts';
import { apple, chooseApple, engine, fetchModel, look, removeModel, stop } from '../screens/ask/engine.ts';
import type { Tier } from '../screens/ask/hive.ts';
import { LONGEST, MOST, forget, forgetAll, memory, recall, remember, reread } from '../screens/ask/memory.ts';
import { APPLE, FactSheet, NAMES, SAYS } from '../screens/ask/pages.tsx';
import { PLANS_KEPT, lookBack, past, reopen, talk, threads } from '../screens/ask/talk.ts';
import { deep14 } from './here.ts';
import type { Maker, MakerProps } from './made.ts';
import { devicePage, earlierPage, memoryPage, only } from './near-ask.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => { const Of = p.at === '/ask/earlier' ? Earlier : p.at === '/ask/memory' ? Memory : p.at === '/ask/device' ? Device : Talked; return deep14() && me.value ? <Of key={p.at} {...p} /> : <Not say={p.say} wait={false} />; };
export default Page;

function Earlier({ at, say }: MakerProps) {
  const { now, zone } = useNow(), all = past.value, shell = useShellSaid(at), plans = useRoute('plans.list', {}).data?.plans.filter((p) => p.state === 'done' || p.state === 'part-done') ?? []; useEffect(() => { void lookBack(); }, []);
  const drop = async (id: string) => { const t = await threads(), was = await t?.get(id).catch(() => null); try { await t?.remove(id); } catch { pass('That couldn’t be removed.'); return; } await lookBack(); pass('Removed', was ? () => { void t!.save(was).then(lookBack); } : undefined); };
  usePaper(say, all === null ? undefined : earlierPage({ all, here: talk.value.id, plans, now, zone, kept: PLANS_KEPT, notes: shell }), { load: lookBack, clear: () => tried(async () => { await (await threads())?.clear(); await lookBack(); pass('Removed'); }), ...Object.fromEntries((Array.isArray(all) ? all : []).map((p) => [`drop:${p.id}`, () => drop(p.id)])) }); return null;
}

function Memory({ at, say }: MakerProps) {
  const m = memory.value, [text, write] = useState(''), [busy, set] = useState(false), [wrong, tell] = useState(''), going = useRef(false), shell = useShellSaid(at), lock = useUnlock(async () => { await reread(); }); useEffect(() => { void recall(true); }, []);
  const add = async () => { if (!text.trim() || going.current) return; going.current = true; set(true); tell(''); const why = await remember(text); going.current = false; set(false); if (why) tell(why); else { write(''); pass('Remembered'); } };
  const rows = m?.state === 'open' ? m.rows : [], drop = async (f: { id: string; text: string }) => { await forget([f.id]); pass('Forgotten', () => { void remember(f.text); }); };
  // (opening it may ask for more than a passkey, and that's a sheet of its own, so it's drawn here)
  usePaper(say, !m ? undefined : m.state === 'open' ? memoryPage({ is: 'open', rows: m.rows, most: MOST, longest: LONGEST, text, busy, ...(wrong ? { wrong } : {}), notes: shell }) : m.state === 'off' ? memoryPage({ is: 'off', why: m.why ?? '', notes: shell }) : memoryPage({ is: m.state === 'none' ? 'none' : 'locked', busy: lock.busy, notes: shell }), {
    load: () => recall(true), unlock: lock.open, text: (v) => write(v ?? ''), 'text:enter': add, add, clear: async () => { await forgetAll(); pass('Everything’s been forgotten'); }, ...Object.fromEntries(rows.flatMap((f) => [[`open:${f.id}`, () => sheet((shut) => <FactSheet of={f} onClose={shut} onForget={() => { shut(); void drop(f); }} />)], [`drop:${f.id}`, () => drop(f)]] as const)),
  }); return <>{lock.trouble}{lock.sheet}</>;
}

function Device({ at, say }: MakerProps) {
  const a = apple.value, e = engine.value, [tier, pick] = useState<Tier | null>(null), shell = useShellSaid(at), here = e && 'sizes' in e ? e.sizes.filter((s) => s.here) : [], frees = here.map((s) => s.size).join(' and '); useEffect(() => { void look(true); }, []);
  const want = e && 'sizes' in e ? e.sizes.find((s) => s.tier === (tier ?? e.tier)) ?? e.sizes[0] : undefined, base = { online: online.value, notes: shell }, on = e?.state === 'on';
  usePaper(say, a ? devicePage({ ...base, apple: { on: a.chosen, ready: a.state === 'ready', text: APPLE[a.state] }, ...(frees ? { old: frees } : {}) }) : !e ? undefined : e.state === 'cannot' ? devicePage({ ...base, cannot: e.why }) : !('sizes' in e) ? devicePage({ ...base, missing: 'why' in e ? e.why ?? '' : '' }) : e.state === 'getting' ? devicePage({ ...base, got: { title: 'On its way', text: 'You can go on using InFlite. If it stops, it picks up from where it was.', sizes: [], part: e.percent / 100 } })
    : devicePage({ ...base, got: { title: on ? 'It’s on this phone' : 'A model of Ask’s own', text: on && here.length ? `${here.map((s) => `${NAMES[s.tier]}, ${s.size}`).join('; ')}. ${e.keeps ?? ''}`.trim() : 'With one here, Ask can read what it finds and put the answer into a sentence. Nothing it reads leaves this phone.', ...(want && e.sizes.length > 0 ? { about: SAYS[want.tier] } : {}), sizes: e.sizes.map((s) => ({ id: s.tier, label: NAMES[s.tier] })), ...(want ? { want: want.tier } : {}), ...(frees ? { here: frees } : {}), ...(e.why ? { wrong: e.why } : {}), ...(want && !want.here ? { get: `Download ${want.size}` } : {}) } }), {
    load: () => look(true), apple: (v) => { const yes = v === 'on'; chooseApple(yes); pass(yes ? 'Ask uses Apple’s model' : 'Ask doesn’t use Apple’s model now'); }, remove: async () => { await removeModel(); pass('Removed from this phone'); }, size: (v) => { if (v) pick(v as Tier); }, get: () => { if (want) { pick(null); void fetchModel(want.tier); } }, stop,
  }); return null;
}

/** One that was had before: it's opened, and Ask has it. */
function Talked({ id, say }: MakerProps) {
  const [gone, not] = useState(false); useEffect(() => { let on = true; void reopen(id!).then((ok) => { if (!on) return; if (ok) go('/ask', { replace: true }); else not(true); }, () => { if (on) not(true); }); return () => { on = false; }; }, [id]);
  usePaper(say, gone ? only('That conversation isn’t here', 'What you ask is kept only on the device you asked it on.', [{ id: 'earlier', label: 'See earlier ones', href: '/ask/earlier' }, { id: 'ask', label: 'Ask something', kind: 'go', href: '/ask' }]) : undefined, {}); return null;
}
