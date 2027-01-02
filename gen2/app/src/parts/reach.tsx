// What an assistant may see and do, in four lines, and the sheet each opens. The page that lets one in and its own page after that both use these, so that what's
// chosen and what's changed later read the same. What comes of each choice is worked out in ./reach-said.ts.
import { useState } from 'preact/hooks';
import type { Reach, Scope } from '@inflite/contract';
import { Button, Heed, ReachLine, ReachPick, ReachTick, Row, Rows, Sheet, Text, Waiting, type GlyphName } from '@inflite/ui';
import { me, useRoute, type CallFailed } from '../data.ts';
import { Trouble } from './doing.tsx';
import type { Space } from './kinds.ts';
import { MAIL_ASKS, acting, actsIn, chatIn, called, lasting, lengthOf, offered, said, sees, spaced, ticked, whoseIn, type AreaId } from './reach-said.ts';
import { Failed, NeedsConnection } from './state.tsx';

export const AREA_GLYPH: Record<AreaId, GlyphName> = { day: 'sun', notes: 'note', people: 'people', training: 'bike', mail: 'mail', money: 'money' };
/** The spaces they share with somebody, or could. Their own is always in, so it's never one of them. */
export const sharedOf = (all: Space[] | undefined): Space[] => (all ?? []).filter((s) => s.kind !== 'private');
export function useShared() { const r = useRoute('spaces.list', {}); return { of: r, spaces: sharedOf(r.data?.spaces) }; }

export type Which = 'see' | 'whose' | 'acts' | 'time';
interface Given { of: Reach; /** the most it can be given */ asked: Scope[]; /** InFlite knows whose app it is */ known?: boolean; spaces: ReturnType<typeof useShared>; now: number; zone: string; onChange: (next: Reach) => void; /** it can be let know when they're busy, which is chosen once it's in */ busy?: boolean; /** what went wrong with the last change, said in the sheet it was made in, or under the lines once that's shut */ error?: CallFailed | null }
export function ReachLines({ onOpen, ...p }: Given & { onOpen?: () => void }) {
  const [open, set] = useState<Which | null>(null), s = said(p.of, p.spaces.spaces, p), to = (w: Which) => () => { onOpen?.(); set(w); }, shut = () => set(null);
  return <><Rows>
    <ReachLine glyph="eye" label="It can see" value={s.see} onOpen={to('see')} /><ReachLine glyph="people" label="Whose" value={p.spaces.of.data || p.of.spaces !== 'all' && !p.of.spaces.length ? s.whose : 'Yours, and some that’s shared'} onOpen={to('whose')} />
    <ReachLine glyph="edit" label="Changes" value={s.acts} onOpen={to('acts')} /><ReachLine glyph="clock" label="It lasts" value={s.time} onOpen={to('time')} /></Rows>
    {open && <ReachSheet {...p} which={open} onClose={shut} />}{!open && <Trouble of={p.error ?? null} />}</>;
}
type OfSheet = Given & { onClose: () => void };
/** One of the four by itself, for the iPhone app's own page as well (../native/assistant-page.tsx). */
export const ReachSheet = ({ which, ...p }: OfSheet & { which: Which }) => which === 'see' ? <See {...p} /> : which === 'whose' ? <Whose {...p} /> : which === 'acts' ? <Acts {...p} /> : <Lasts {...p} />;
const Foot = ({ onClose }: { onClose: () => void }) => <Button kind="go" wide onClick={onClose}>Done</Button>;
const Wrong = ({ error }: Pick<Given, 'error'>) => <><Trouble of={error ?? null} /><NeedsConnection>Changing this needs a connection.</NeedsConnection></>;

function See({ of: r, asked, onChange, onClose, error }: OfSheet) {
  const all = offered(asked);
  return <Sheet of="" title="What it can see" onClose={onClose} footer={<Foot onClose={onClose} />}>
    {all.length ? <Rows>{all.map((a) => <ReachTick key={a.id} glyph={AREA_GLYPH[a.id]} label={called(a, asked)} detail={r.more?.scopes.some((s) => a.scopes.includes(s)) ? 'For an hour' : undefined} on={sees(r, a.id)} onChange={(on) => onChange(ticked(r, a.id, on, asked))} />)}</Rows> : <Text>It didn’t ask to see anything.</Text>}
    {sees(r, 'mail') && <Heed>{MAIL_ASKS}</Heed>}{all.length > 0 && all.length < Object.keys(AREA_GLYPH).length && <Text size={2} tone="mut">It can only be given what it asked for when it was connected.</Text>}<Wrong error={error} /></Sheet>;
}
function Whose({ of: r, spaces: { of, spaces }, onChange, onClose, error, busy }: OfSheet) {
  const all = r.spaces === 'all', on = (id: string) => r.spaces === 'all' || r.spaces.includes(id), mine = me.value?.account ?? '';
  // (one from before there was a choice has whatever they join as well, until it's been chosen: saying it's right as it is chooses these)
  return <Sheet of="" title="Whose" onClose={onClose} footer={<Foot onClose={() => { if (all && of.data) onChange({ ...r, spaces: spaces.map((s) => s.id) }); onClose(); }} />}>
    {!of.data ? of.error && !of.waiting ? <Failed error={of.error} what="Your spaces" onRetry={() => { void of.refresh(); }} /> : <Waiting lines={2} label="Opening your spaces" /> : <Rows><Row title="Yours" end="Always" />{spaces.map((s) => <ReachTick key={s.id} label={s.name} detail={`${whoseIn(s, mine)}${r.more?.spaces.includes(s.id) ? '. For an hour' : ''}`} on={on(s.id)} onChange={(v) => onChange(spaced(r, s.id, v, spaces))} />)}</Rows>}
    {all && of.data && <Text size={2} tone="mut">It would see any space you join later, too. Once you press Done, it’s only these.</Text>}{of.data && !spaces.length && <Text size={2} tone="mut">You don’t share a space with anyone yet.</Text>}
    {busy && <><Rows><ReachTick glyph="clock" label="Know when I’m busy" detail="Times only, never what or who with" on={!!r.busy} onChange={(v) => onChange({ ...r, busy: v })} /></Rows><Text size={2} tone="mut">So it doesn’t plan over something it can’t see.{!r.busy && ' With it off, InFlite tells you alone when a plan runs into something. If you let InFlite move your rides by itself, it still goes round what’s shared, so an assistant could guess that something’s there.'}</Text></>}<Wrong error={error} /></Sheet>;
}
function Acts({ of: r, asked, known = false, onChange, onClose, error }: OfSheet) {
  const { may, own, why } = actsIn(r, asked), can = asked.length > 0 && r.scopes.some((s) => s === 'plans:write');
  return <Sheet of="" title="Changes" onClose={onClose} footer={<Foot onClose={onClose} />}>
    {may ? <><ReachPick label="Changes" value={can ? r.acts : undefined} onChange={(id) => onChange(acting(r, id === 'own' || id === 'chat' ? id : 'ask', asked))} options={[{ id: 'ask', label: 'Ask me first', detail: 'Every change waits for your yes' }, ...(known ? [{ id: 'chat', label: 'Ask me in the chat', detail: 'For new things of my own. Anything else is in InFlite', disabled: !chatIn(r, asked, known) }] : []), { id: 'own', label: 'Do my own at once', detail: 'Each has an Undo. Anything shared still waits for you', disabled: !own }]} />
      {why && <Heed>{why}</Heed>}{r.acts === 'chat' && <Text size={2} tone="mut">InFlite takes the app’s word that it was you who said yes there.</Text>}<Text size={2} tone="mut">Whatever you choose, it can’t remove anything or send a message without your yes.</Text></> : <Text>It didn’t ask to change anything, so it can’t.</Text>}<Wrong error={error} /></Sheet>;
}
function Lasts({ of: r, now, zone, onChange, onClose, error }: OfSheet) {
  const all = lasting(now), is = lengthOf(r.until, now), own = is ? [] : [{ id: 'now', label: said(r, [], { now, zone }).time }];
  return <Sheet of="" title="It lasts" onClose={onClose} footer={<Foot onClose={onClose} />}><ReachPick label="It lasts" value={is ?? 'now'} options={[...own, ...all.map(({ id, label, detail }) => ({ id, label, detail }))]} onChange={(id) => { const to = all.find((x) => x.id === id); if (to) onChange({ ...r, until: to.until }); }} /><Wrong error={error} /></Sheet>;
}
