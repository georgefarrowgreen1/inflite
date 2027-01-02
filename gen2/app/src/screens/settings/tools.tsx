// For people's own tools: personal tokens, and webhooks. (Assistants have a page of their own: ./assistants-mine.tsx)
import { useState } from 'preact/hooks';
import { Button, CopyBox, Field, Label, Row, Rows, Select, Sheet, Stack, Text, say } from '@inflite/ui';
import type { BodyOf } from '@inflite/contract';
import { call, confirmThen, online, refresh, useRoute } from '../../data.ts';
import { scopeWords } from '@inflite/client/scopes.ts';
import { didSaid } from '../../parts/coming-back.ts';
import { Trouble, useDoing } from '../../parts/doing.tsx';
import { Ender } from '../../parts/ender.tsx';
import { ENDS, type Way } from '../../parts/getting-in.ts';
import { useMayMail } from '../../parts/may-mail.tsx';
import { useNow } from '../../parts/now.ts';
import { once } from '../../parts/once.ts';
import { TickRow } from '../../parts/pick.tsx';
import { LiveOnly } from '../../parts/not-kept.tsx';
import { NeedsConnection } from '../../parts/state.tsx';
import { ago, within } from '../../parts/words.ts';

type Scope = keyof typeof scopeWords; type Event = BodyOf<'hooks.make'>['events'][number];
export const EVENTS: Record<Event, string> = { 'item.made': 'Something’s added', 'item.changed': 'Something’s changed', 'item.removed': 'Something’s removed', 'mail.received': 'Mail arrives', 'plan.done': 'A plan of Ask’s is done' };
export const HOOK = { on: 'Working', failing: 'Isn’t answering. InFlite keeps trying.', off: 'Stopped, because it hasn’t answered. Remove it and add it again.' };
const again = () => refresh((n) => n === 'access.list' || n === 'hooks.list');
export function Tools() {
  const access = useRoute('access.list', {}), hooks = useRoute('hooks.list', {}), { now, zone } = useNow(), [making, make] = useState<'token' | 'hook' | null>(null), [ending, end] = useState<Way | null>(null), [going, leave] = useState<{ id: string; host: string } | null>(null);
  // (with no connection there's one thing to say of both, and it's said once)
  const none = !online.value && !access.data && !hooks.data;
  return <Stack>{none && <NeedsConnection>Your tokens and webhooks aren’t kept on this device, so seeing them needs a connection.</NeedsConnection>}
    <div><Label end={<Button kind="plain" glyph="plus" onClick={() => make('token')}>Make one</Button>}>Personal tokens</Label><Stack gap={2}><Text tone="mut" size={2}>For a script or a tool of your own. Each does only what you choose, and runs out.</Text>
        {!none && <LiveOnly of={access} what="Your tokens" lines={1}>{(d) => { const tokens = d.access.filter((w) => w.kind === 'token'); return tokens.length ? <Rows>{tokens.map((w) => <Row key={w.id} wrap title={w.name} detail={`${w.detail}. ${didSaid(w, now, zone)}`} onOpen={() => end(w)} />)}</Rows> : null; }}</LiveOnly>}</Stack></div>
    <div><Label end={<Button kind="plain" glyph="plus" onClick={() => make('hook')}>Add one</Button>}>Webhooks</Label><Stack gap={2}><Text tone="mut" size={2}>InFlite tells an address of yours when something changes. It says what changed, never what’s in it.</Text>
        {!none && <LiveOnly of={hooks} what="Your webhooks" lines={1}>{(d) => d.hooks.length ? <Rows>{d.hooks.map((h) => { const host = hostOf(h.url); return <Row key={h.id} wrap title={host} detail={`${HOOK[h.state]}${h.state === 'on' && h.last ? `. Last told ${within(ago(h.last, now, zone))}` : ''}`} end={<Button label={`Remove ${host}`} onClick={() => leave({ id: h.id, host })}>Remove</Button>} />; })}</Rows> : null}</LiveOnly>}</Stack></div>
    <div><Label>Everything InFlite can do</Label><Rows><Row title="API description" detail="Every route, as OpenAPI" href="/v2/openapi.json" /></Rows></div>
    {!none && <NeedsConnection>Changing these needs a connection.</NeedsConnection>}{making === 'token' && <MakeToken onClose={() => make(null)} />}{making === 'hook' && <MakeHook onClose={() => make(null)} />}{ending && <Ender of={ending} onClose={() => end(null)} />}
    {going && <RemoveHook of={going} onClose={() => leave(null)} />}</Stack>;
}
export const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };
export function RemoveHook({ of, onClose }: { of: { id: string; host: string }; onClose: () => void }) {
  const doing = useDoing();
  // (the list's read again before the sheet shuts, so that the cursor isn't given back to a row that's about to go)
  const stop = async (id: string, name: string) => { if ((await doing.run(async () => { await call('hooks.remove', { params: { id } }); await again(); })).ok) { onClose(); say(`${name} won’t be told any more`); } };
  return <Sheet of="" title={`Remove ${of.host}?`} onClose={onClose} footer={<><Button onClick={onClose}>Keep it</Button><Button kind="bad" disabled={!!doing.busy || !online.value} onClick={() => { void stop(of.id, of.host); }}>{doing.busy ? 'Removing it' : 'Remove it'}</Button></>}><Text>{ENDS.hook.means(of.host)}</Text><Trouble of={doing.error} /><NeedsConnection /></Sheet>;
}
const DAYS = [['7', 'A week'], ['30', 'A month'], ['90', 'Three months'], ['365', 'A year']] as const;
export function MakeToken({ onClose }: { onClose: () => void }) {
  const mail = useMayMail(), [name, set] = useState(''), [may, allow] = useState<Scope[]>(['day:read']), [days, last] = useState<string>('90'), [token, show] = useState(''), doing = useDoing(), { today } = useNow(), bad = doing.error;
  const make = async () => { const r = await doing.run(() => confirmThen(() => call('token.make', { body: { name: name.trim(), scopes: may, days: Number(days) } }))); if (r.ok) { show(r.got.token); void again(); } };
  if (token) return <Sheet of="" title="Copy your token" onClose={onClose} footer={<Button kind="go" onClick={onClose}>I’ve copied it</Button>}><Text>It’s only shown now. Anyone who has it can do what you’ve allowed, so keep it as you would a password.</Text><CopyBox brief secret={once()} label={name.trim()} value={token} />{may.includes('day:read') && <CopyBox brief secret={once()} label="To see today with it" value={`curl -H "Authorization: Bearer ${token}" "${location.origin}/v2/day?from=${today}"`} />}</Sheet>;
  return <Sheet of="" title="Make a token" onClose={onClose} footer={<Button kind="go" disabled={!name.trim() || !may.length || !!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Making it' : 'Make it'}</Button>}>
    <Field label="What’s it for?" value={name} onInput={set} maxLength={80} autoFocus placeholder="Kitchen display" error={bad?.field === 'name' ? bad.message : undefined} />
    <div><Label>It may</Label><Rows>{(Object.keys(scopeWords) as Scope[]).filter((s) => mail || !s.startsWith('mail:')).map((s) => <TickRow key={s} label={scopeWords[s]} on={may.includes(s)} onChange={(on) => allow(on ? [...may, s] : may.filter((x) => x !== s))} />)}</Rows></div>{!may.length && <Text size={2} tone="mut">Choose at least one.</Text>}
    <Select label="It lasts" value={days} onChange={last} options={DAYS.map(([value, label]) => ({ value, label }))} /><Trouble of={bad} but={['name']} /></Sheet>;
}
export function MakeHook({ onClose }: { onClose: () => void }) {
  const mail = useMayMail(), [url, set] = useState(''), [on, choose] = useState<Event[]>(['item.made', 'item.changed', 'item.removed']), [secret, show] = useState(''), doing = useDoing(), bad = doing.error, whole = /^https:\/\/[^\s/]+\.[^\s]+$/i.test(url.trim());
  const make = async () => { const r = await doing.run(() => confirmThen(() => call('hooks.make', { body: { url: url.trim(), events: on } }))); if (r.ok) { show(r.got.secret); void again(); } };
  if (secret) return <Sheet of="" title="Copy its secret" onClose={onClose} footer={<Button kind="go" onClick={onClose}>I’ve copied it</Button>}><Text>{`${hostOf(url)} will be told from now on. Each message is signed with this, as Standard Webhooks does it, so that you can check it’s from InFlite. It’s only shown now.`}</Text><CopyBox brief secret={once()} label="Signing secret" value={secret} /></Sheet>;
  return <Sheet of="" title="Add a webhook" onClose={onClose} footer={<Button kind="go" disabled={!whole || !on.length || !!doing.busy} onClick={() => { void make(); }}>{doing.busy ? 'Adding it' : 'Add it'}</Button>}>
    <Field label="Its address" type="url" value={url} onInput={set} autoFocus placeholder="https://" hint="It has to begin with https and be on the internet." error={bad?.field === 'url' ? bad.message : undefined} autoComplete="off" />
    <div><Label>Tell it when</Label><Rows>{(Object.keys(EVENTS) as Event[]).filter((e) => mail || e !== 'mail.received').map((e) => <TickRow key={e} label={EVENTS[e]} on={on.includes(e)} onChange={(v) => choose(v ? [...on, e] : on.filter((x) => x !== e))} />)}</Rows></div><Trouble of={bad} but={['url']} /></Sheet>;
}
