// Everything on the status page that takes a press: being told, and the owner's side. It isn't loaded until one of them is wanted.
import { render, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Card, Field, Label, Line, Links, Row, Rows, Sample, say, Select, Sheet, Stack, Switch, Text, Toasts, Updates, WholeTick } from '@inflite/ui';
import type { StatusPart } from '@inflite/contract';
import { ask, draft, keepTold, No, PAGES, setOwners, toldNow, type Told } from './ask.ts';
import { dayOf } from '../src/days.ts';
import type { Given } from '../src/page.tsx';
import { touches } from '../src/list.ts';
import { toldOf } from '../src/told.ts';
import { count, lasted, planned, STAGES, timeAt, updateSaid } from '../src/words.ts';

type Again = () => Promise<void>;
interface Way { given: Given; shut: () => void; again: Again }
const said = (e: unknown) => e instanceof No ? e.message : 'Something went wrong here. Try again.';
/** One thing at a time, and what went wrong with it. */
function useDoing() {
  const [busy, set] = useState(false), [wrong, tell] = useState<string | null>(null);
  return { busy, wrong, tell, does: async (what: () => Promise<void>) => { if (busy) return; set(true); tell(null); try { await what(); } catch (e) { tell(said(e)); } finally { set(false); } } };
}
/** Something the owner says. If nothing answered it may still have gone, and saying it twice would tell everyone twice. */
async function send<T>(again: Again, what: () => Promise<T>): Promise<T> {
  try { return await what(); } catch (e) { if (e instanceof No && (e.lost || e.code === 'signed_out')) void again(); throw e instanceof No && e.lost && navigator.onLine ? new No('We can’t tell if that went. Look at the page before you try again.') : e; }
}
/** Under every sheet: who'd be told, what went wrong, and what's pressed, all of which are in sight however long the sheet is. */
const Foot = ({ wrong, who, children }: { wrong: string | null; who?: ComponentChildren; children: ComponentChildren }) => <>{who}{wrong && <Banner tone="bad">{wrong}</Banner>}{children}</>;

/* ---- being told ---- */
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** Why this browser can't be told, or null. */
function cannot(): string | null {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return apple() && !installed() ? 'On an iPhone, add this page to your Home Screen first: Share, then Add to Home Screen.' : 'This browser can’t be told by a page. Use the feed instead.';
  return Notification.permission === 'denied' ? 'Notifications are blocked for this page. Allow them in your browser’s settings, then come back.' : null;
}
const ready = async () => { const r = await navigator.serviceWorker.getRegistration('/') ?? await navigator.serviceWorker.register('/sw.js'); return r.active ? r : navigator.serviceWorker.ready; };
const mine = async () => { try { return await (await navigator.serviceWorker?.getRegistration('/'))?.pushManager?.getSubscription() ?? null; } catch { return null; } };
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
/** Asked before anything else is waited for: some browsers only let a press ask, and forget it was one. */
async function allowed(): Promise<void> { if (await Notification.requestPermission() !== 'granted') throw new No(cannot() ?? 'Notifications weren’t allowed. Press it again when you’re ready.'); }
/** What this browser gives to be told by. One made with another key (the first generation's page, at this address, had its own) can't be used, so it's let go. */
async function browser(): Promise<{ endpoint: string; keys: Record<string, string> }> {
  const { key } = await ask<{ key: string }>('GET', '/key'), k = bytes(key), push = (await ready()).pushManager; let s = await push.getSubscription(); const theirs = s?.options.applicationServerKey; if (s && theirs && String(new Uint8Array(theirs)) !== String(k)) { await s.unsubscribe(); s = null; }
  try { s ??= await push.subscribe({ userVisibleOnly: true, applicationServerKey: k }); } catch (e) { if ((e as Error).name !== 'InvalidStateError') throw new No('This browser wouldn’t make somewhere to be told. Try again, or use the feed.'); await (await push.getSubscription())?.unsubscribe(); s = await push.subscribe({ userVisibleOnly: true, applicationServerKey: k }); }
  const { endpoint, keys } = s.toJSON(); return { endpoint: endpoint!, keys: { p256dh: keys!.p256dh!, auth: keys!.auth! } };
}
const letGo = async () => { await (await mine())?.unsubscribe().catch(() => false); await keepTold(null); };

function Tell({ given, shut }: Way) {
  const why = cannot(), [is, set] = useState<Told | null | undefined>(why ? null : undefined), [parts, pick] = useState<StatusPart[]>([]), [every, all] = useState(true), [works, plan] = useState(true), [changing, change] = useState(false), d = useDoing();
  useEffect(() => { if (!why) void Promise.all([mine(), toldNow()]).then(([s, t]) => { const on = s && t?.asked ? t : null; if (on) { pick(on.parts); all(!on.parts.length); plan(on.works); } set(on); }); }, []);
  const chosen = every ? [] : parts, go = () => d.does(async () => {
    await allowed(); const was = await toldNow(), had = (await mine())?.endpoint, b = await browser();
    // (only what it had already is still told as it was)
    try { await ask('PUT', '/sub', { ...b, parts: chosen, works }); } catch (e) { if (b.endpoint !== had) await letGo(); throw e; }
    const t = { parts: chosen, works, asked: true, ...(was?.own && { own: true }) }; await keepTold(t); set(t); change(false);
  }), stop = () => d.does(async () => { const s = await mine(); if (s) await ask('DELETE', '/sub', { endpoint: s.endpoint }); await letGo(); set(null); shut(); say('This browser won’t be told any more.'); });
  const names = is?.parts.map((p) => given.parts.find((x) => x.id === p)?.name).filter(Boolean).join(', ');
  if (is && !changing) return <Sheet title="This browser’s told" onClose={shut} footer={<Foot wrong={d.wrong}><Button onClick={() => void stop()} disabled={d.busy}>Stop</Button><Button onClick={() => change(true)} disabled={d.busy}>Change</Button></Foot>}>
    <Stack><Text>It’s told when {is.parts.length ? <>any of these stops working, and when it’s back: {names}</> : 'something stops working, and when it’s back'}. {is.works ? 'It’s told of planned work too.' : 'It isn’t told of planned work.'}</Text>{is.own && <Text tone="mut">It’s one of yours, so it’s told first, and of everything. Stopping it stops that too.</Text>}</Stack></Sheet>;
  return <Sheet title="Tell me when something breaks" onClose={shut} footer={why ? undefined : <Foot wrong={d.wrong}><Button kind="go" onClick={() => void go()} disabled={d.busy || is === undefined || (!every && !parts.length)}>{is ? 'Save' : 'Tell me'}</Button></Foot>}>
    <Stack>{why ? <><Banner>{why}</Banner><Text>The feed says the same things, in any app that reads feeds.</Text><Links apart items={[{ label: 'Open the feed', href: '/feed.xml' }]} /></> : <>
      <Text>This browser will be told when something stops working and when it’s back.{!is && ' You’ll get one now, to show it works.'}</Text>
      <div role="group" aria-label="What to be told of"><WholeTick label="Everything" detail={every ? 'Untick it to choose.' : parts.length ? undefined : 'Choose at least one below.'} on={every} onChange={all} />{!every && given.parts.map((p) => <WholeTick key={p.id} label={p.name} on={parts.includes(p.id)} onChange={(on) => pick(on ? [...parts, p.id] : parts.filter((x) => x !== p.id))} />)}</div>
      <Rows><Row wrap title="Planned work too" end={<Switch label="Planned work too" on={works} onChange={plan} />} /></Rows></>}</Stack></Sheet>;
}

/* ---- the owner, coming and going ---- */
const un = (s: string) => bytes(s).buffer, en = (b: ArrayBuffer | null) => b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : undefined;
async function signIn(again: Again): Promise<void> {
  if (!('credentials' in navigator) || !('PublicKeyCredential' in window)) throw new No('This browser can’t use a passkey. Try another.');
  const { options: o } = await ask<{ options: Record<string, unknown> & { challenge: string; allowCredentials?: { id: string; type: 'public-key' }[] } }>('POST', '/owner/start'); let c: PublicKeyCredential;
  try { c = await navigator.credentials.get({ publicKey: { ...o, challenge: un(o.challenge), allowCredentials: o.allowCredentials?.map((x) => ({ ...x, id: un(x.id) })) } as PublicKeyCredentialRequestOptions }) as PublicKeyCredential; } catch { throw new No('That was cancelled, or took too long. Try again.'); }
  // (written out by hand: toJSON() would send what a passkey's own secret gave, if it's ever asked for one)
  const r = c.response as AuthenticatorAssertionResponse; await ask('POST', '/owner', { credential: { id: c.id, rawId: en(c.rawId), type: c.type, clientExtensionResults: {}, response: { clientDataJSON: en(r.clientDataJSON), authenticatorData: en(r.authenticatorData), signature: en(r.signature), userHandle: en(r.userHandle) } } });
  setOwners(true); await again(); say('You’re signed in as the owner.');
}
async function signOut(again: Again): Promise<void> { await ask('DELETE', '/owner'); setOwners(false);
  // (what's kept was drawn for the owner. The two that are there from the first are asked for again as anyone's, and its worker keeps them)
  try { await caches.delete(PAGES); for (const at of ['/', '/offline']) void fetch(at, { headers: { accept: 'text/html' } }).catch(() => {}); } catch { /* there were none */ } await again(); say('You’re signed out.'); }

/* ---- the owner, saying what's happening ---- */
const Reaches = ({ given, parts, works }: { given: Given; parts: readonly StatusPart[]; works?: boolean }) => { const n = given.owner ? toldOf(given.owner, parts, !!works) : 0; return <Text size={2} tone="mut" live>{n ? `${count(n, 'browser')} will be told.` : 'No browser has asked to be told of this.'}</Text>; };
const Which = ({ given, parts, onChange, none }: { given: Given; parts: StatusPart[]; onChange: (p: StatusPart[]) => void; none: string }) => <div><Label>What it touches</Label><Text size={2} tone="mut">{none}</Text><div role="group" aria-label="What it touches">{given.parts.map((p) => <WholeTick key={p.id} label={p.name} on={parts.includes(p.id)} onChange={(on) => onChange(on ? [...parts, p.id] : parts.filter((x) => x !== p.id))} />)}</div></div>;
const Look = ({ title, children }: { title?: string; children?: ComponentChildren }) => <div><Label>How it will look</Label><Sample><Card title={title}>{!title && !children ? <Text tone="mut">What you write will be here.</Text> : children}</Card></Sample></div>;
/** Kept in this tab as it's written, so that a sheet shut by mistake, or a session that's ended, loses nothing. */
function useDraft<T extends object>(k: string, first: T): [T, (x: Partial<T>) => void, () => void] { const [v, set] = useState<T>(() => ({ ...first, ...draft.get(k) })); return [v, (x) => set((was) => { const next = { ...was, ...x }; draft.set(k, next); return next; }), () => draft.set(k, null)]; }

type Saying = Exclude<keyof typeof STAGES, 'spotted'>;
const HINTS: Record<Saying, string> = { looking: 'What’s wrong, as far as you know, and what still works.', found: 'What it was, and how long it should take.', update: 'What’s changed since.', watching: 'What’s been done, and how long you’ll watch it.', over: 'What it was, and that it’s mended.' };
const stages = (['looking', 'found', 'update', 'watching', 'over'] as const).map((value) => ({ value, label: STAGES[value] }));
function Write({ given, shut, again, id }: Way & { id: string }) {
  const x = given.on.find((o) => o.id === id), [v, set, clear] = useDraft<{ kind: Saying; words: string }>(`say ${id}`, { kind: 'looking', words: '' }), d = useDoing(), now = Date.now(), words = v.words.trim(), over = x?.ended !== null, /* all there is to add to one that's over */ kind = over ? 'update' : v.kind;
  if (!x) return <Gone shut={shut} />;
  return <Sheet title="Write an update" onClose={shut} footer={<Foot wrong={d.wrong} who={<Reaches given={given} parts={x.parts} />}><Button kind="go" disabled={d.busy || !words} onClick={() => void d.does(async () => { await send(again, () => ask('POST', `/owner/incidents/${encodeURIComponent(id)}`, { kind, words })); clear(); await again(); shut(); say('It’s posted.'); })}>Post it</Button></Foot>}>
    <Stack><Text strong>{x.title}</Text>{!over && <Select label="How far it’s got" value={kind} options={stages} onChange={(k) => set({ kind: k })} />}<Field label="What to say" rows={4} maxLength={2000} hint={HINTS[kind]} value={v.words} onInput={(w) => set({ words: w })} />
      {kind === 'over' && <Text size={2} tone="mut">This closes it.</Text>}<Look>{words && <Updates all={[updateSaid({ at: now, kind, words }, now)]} />}</Look></Stack></Sheet>;
}
function Real({ given, shut, again, id }: Way & { id: string }) {
  const x = given.on.find((o) => o.id === id), d = useDoing(); if (!x) return <Gone shut={shut} />;
  const long = x.ended === null ? '' : lasted(x.ended - x.started), put = (real: boolean) => ask('PUT', `/owner/incidents/${encodeURIComponent(id)}/real`, { real }), take = !x.real, /* one the owner began ends with it, and what's ended isn't begun again */ ends = !take && !long && x.kind === 'hand';
  return <Sheet title={take ? 'Put it back' : 'It wasn’t a real problem'} onClose={shut} footer={<Foot wrong={d.wrong} who={!long && <Reaches given={given} parts={x.parts} />}><Button kind="go" disabled={d.busy} onClick={() => void d.does(async () => { await send(again, () => put(take)); await again(); shut(); say(take ? 'It’s back.' : 'It’s taken out.', ends ? undefined : () => void put(!take).then(again).catch((e: unknown) => say(said(e)))); })}>{take ? 'Put it back' : 'Take it out'}</Button></Foot>}>
    <Stack><Text strong>{x.title}</Text><Text>{take ? long ? `This puts its ${long} back into the ninety days, and it back into “Before”.` : 'This puts it back on the page, and into the ninety days.' : long ? `This takes ${long} out of the ninety days and out of “Before”. You can put it back.` : ends ? 'This ends it, and takes it off the page and out of the ninety days. You can put it back, into “Before”.' : 'This takes it off the page and out of the ninety days, though it’s still going on. You can put it back.'}</Text></Stack></Sheet>;
}
function Open({ given, shut, again }: Way) {
  const [v, set, clear] = useDraft<{ title: string; words: string; parts: StatusPart[] }>('open', { title: '', words: '', parts: [] }), d = useDoing(), now = Date.now(), title = v.title.trim(), words = v.words.trim();
  return <Sheet title="Something’s wrong" onClose={shut} footer={<Foot wrong={d.wrong} who={<Reaches given={given} parts={v.parts} />}><Button kind="go" disabled={d.busy || !title || !words} onClick={() => void d.does(async () => { await send(again, () => ask('POST', '/owner/incidents', { title, words, parts: v.parts })); clear(); await again(); shut(); say('It’s posted.'); })}>Post it</Button></Foot>}>
    <Stack><Field label="What’s wrong" hint="One line, such as “Chat is slow”. It’s the answer at the top of the page." maxLength={120} value={v.title} onInput={(t) => set({ title: t })} /><Field label="What to say" rows={4} maxLength={2000} hint={HINTS.looking} value={v.words} onInput={(w) => set({ words: w })} />
      <Look title={title}>{words && <Updates all={[updateSaid({ at: now, kind: 'looking', words }, now)]} />}</Look>
      <Which given={given} parts={v.parts} onChange={(parts) => set({ parts })} none="With none of them ticked, everyone who asked is told, and no part’s days are marked." /></Stack></Sheet>;
}
/** 2027-03-14T22:00 as a clock in London would say it → when that is. In the hour that comes twice, the first of them. */
export function inLondon(s: string): number { const t = Date.parse(`${s}:00Z`); if (Number.isNaN(t)) return NaN; const as = (x: number) => `${dayOf(x)}T${timeAt(x)}`; return as(t - 36e5) === s ? t - 36e5 : t; }
const LONG = [15, 30, 60, 120, 240, 480, 720].map((m) => ({ value: String(m), label: lasted(m * 6e4) }));
function Plan({ given, shut, again }: Way) {
  const now = Date.now(), soon = Math.ceil((now + 36e5) / 18e5) * 18e5, [v, set, clear] = useDraft<{ title: string; words: string; from: string; long: string; parts: StatusPart[] }>('plan', { title: '', words: '', from: `${dayOf(soon)}T${timeAt(soon)}`, long: '30', parts: [] }), d = useDoing(), title = v.title.trim(), words = v.words.trim(), from = inLondon(v.from), to = from + Number(v.long) * 6e4, past = from < now - 6e4, elsewhere = Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/London';
  return <Sheet title="Plan some work" onClose={shut} footer={<Foot wrong={d.wrong} who={<Reaches given={given} parts={v.parts} works />}><Button kind="go" disabled={d.busy || !title || !(to > now)} onClick={() => void d.does(async () => { await send(again, () => ask('POST', '/owner/works', { title, ...(words && { words }), parts: v.parts, from: new Date(from).toISOString(), to: new Date(to).toISOString() })); clear(); await again(); shut(); say('It’s planned.'); })}>Plan it</Button></Foot>}>
    <Stack><Field label="What’s being done" hint="One line, such as “Moving where files are kept”." maxLength={120} value={v.title} onInput={(t) => set({ title: t })} /><Field label="What to say" rows={3} maxLength={2000} hint="What won’t work while it’s done. You can leave this out." value={v.words} onInput={(w) => set({ words: w })} />
      <Field label="From" type="datetime-local" hint={elsewhere ? 'The time in London, as everywhere on this page.' : undefined} error={Number.isNaN(from) ? 'Choose when it starts.' : past ? to > now ? undefined : 'That’s already been. Choose a later time.' : undefined} value={v.from} onInput={(f) => set({ from: f.slice(0, 16) })} /><Select label="How long" value={v.long} options={LONG} onChange={(long) => set({ long })} />
      <Which given={given} parts={v.parts} onChange={(parts) => set({ parts })} none="With none of them ticked, it’s all of InFlite. What’s ticked isn’t counted as broken while it’s worked on." />
      <Look title={title}>{(title || words) && <>{!Number.isNaN(from) && <p>{planned(from, to, now)}. {touches(v.parts)}</p>}{words && <p>{words}</p>}</>}</Look></Stack></Sheet>;
}
function CallOff({ given, shut, again, id }: Way & { id: string }) {
  const w = given.works.find((o) => o.id === id), d = useDoing(); if (!w) return <Gone shut={shut} />;
  return <Sheet title="Call it off" onClose={shut} footer={<Foot wrong={d.wrong} who={<Reaches given={given} parts={w.parts} works />}><Button kind="go" disabled={d.busy} onClick={() => void d.does(async () => { await send(again, () => ask('DELETE', `/owner/works/${encodeURIComponent(id)}`)); await again(); shut(); say('It’s called off.'); })}>Call it off</Button></Foot>}><Stack><Text strong>{w.title}</Text><Text tone="mut">{planned(w.starts, w.ends, Date.now())}</Text><Text>This takes it off the page and the feed, and anything that stops working then is counted as ever.</Text></Stack></Sheet>;
}
const Gone = ({ shut }: { shut: () => void }) => <Sheet title="It isn’t here any more" onClose={shut}><Text>It’s been changed somewhere else since this page was drawn.</Text></Sheet>;
function First({ shut, again }: Way) {
  const why = cannot(), [is, set] = useState<Told | null | undefined>(undefined), d = useDoing(); useEffect(() => { void Promise.all([mine(), toldNow()]).then(([s, t]) => set(s && t ? t : null)); }, []);
  const go = () => d.does(async () => { await allowed(); const had = (await mine())?.endpoint, b = await browser(); try { await ask('PUT', '/owner/first', b); } catch (e) { if (b.endpoint !== had) await letGo(); throw e; } await keepTold({ parts: is?.parts ?? [], works: is?.works ?? true, asked: is?.asked ?? false, own: true }); await again(); shut(); say('This browser’s told first.'); });
  // (one that never asked for itself was only ever told as the owner's, so it's let go altogether)
  const stop = () => d.does(async () => { const s = await mine(); if (s) await ask('DELETE', is?.asked ? '/owner/first' : '/sub', { endpoint: s.endpoint }); if (is?.asked) await keepTold({ ...is, own: false }); else await letGo(); await again(); shut(); say(is?.asked ? 'It’s told as anyone’s is.' : 'This browser won’t be told any more.'); });
  return <Sheet title="Tell me first" onClose={shut} footer={why ? undefined : <Foot wrong={d.wrong}>{is?.own ? <Button disabled={d.busy} onClick={() => void stop()}>Stop telling it first</Button> : <Button kind="go" disabled={d.busy || is === undefined} onClick={() => void go()}>Tell me first</Button>}</Foot>}><Stack>{why ? <Banner>{why}</Banner> : <Text>{is?.own ? 'This browser’s yours: it’s told before anyone else, and of everything.' : `This browser will be told before anyone else, and of everything.${is ? '' : ' You’ll get one now, to show it works.'}`}</Text>}</Stack></Sheet>;
}
function Test({ shut }: Way) {
  const [got, set] = useState<{ push: number; email: boolean } | null>(null), d = useDoing(), go = () => d.does(async () => { set(null); set(await ask('POST', '/owner/test')); }); useEffect(() => { void go(); }, []);
  const to = got && [got.push > 0 && count(got.push, 'browser'), got.email && 'your email'].filter(Boolean).join(' and ');
  return <Sheet title="A test" onClose={shut} footer={<Foot wrong={d.wrong}><Button disabled={d.busy} onClick={() => void go()}>Send another</Button></Foot>}><Stack><div role="status">{d.busy ? <Text>Sending it now…</Text> : got && <Text>{to ? `Sent to ${to}. ` : 'It couldn’t be sent anywhere. '}{got.email ? 'If the email isn’t there in five minutes, look in spam.' : 'The email couldn’t be sent, so only a browser can tell you for now.'}</Text>}</div>{got && !got.push && <Text tone="mut">No browser of yours took one. “Tell me first” makes this one yours.</Text>}</Stack></Sheet>;
}

/* ---- which of them ---- */
const host = document.createElement('div'); document.body.insertAdjacentElement('beforeend', host);
const show = (what: ComponentChildren) => render(<>{what}<Toasts /></>, host);
let n = 0;
export function open(pressed: string, again: Again): void {
  const given = JSON.parse(document.getElementById('given')!.textContent) as Given, [, what = '', id = ''] = /^do-([a-z]+)(?:-(.+))?$/.exec(pressed) ?? [];
  if (what === 'in' || what === 'out') { show(null); void (what === 'in' ? signIn(again) : signOut(again)).catch((e: unknown) => say(said(e))); return; }
  // (what opened it may have been drawn again since, or be gone)
  const shut = () => { show(null); setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) (document.getElementById(pressed) ?? document.querySelector<HTMLElement>('main'))?.focus({ preventScroll: true }); }, 30); };
  const way = { given, shut, again, key: ++n }, sheets: Record<string, () => ComponentChildren> = { tell: () => <Tell {...way} />, open: () => <Open {...way} />, plan: () => <Plan {...way} />, first: () => <First {...way} />, test: () => <Test {...way} />, say: () => <Write {...way} id={id} />, real: () => <Real {...way} id={id} />, unplan: () => <CallOff {...way} id={id} /> };
  if (sheets[what]) show(sheets[what]());
}
