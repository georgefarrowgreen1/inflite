// (can.native 14) What the makers of Settings' pages share that isn't pure: what's said over every one of them, a passkey added where there's nothing to confirm with, and the page being somebody's own.
import type { ComponentType } from 'preact';
import { useEffect } from 'preact/hooks';
import { say as pass } from '@inflite/ui';
import { load, me, online, refresh, type CallFailed, type Me } from '../data.ts';
import { deep14 } from './here.ts';
import type { Does, Maker, MakerProps } from './made.ts';
import { hello } from '../native.ts';
import { go } from '../router.ts';
import { openOut } from './out.ts';
import { UP, type Over } from './settled-bits.ts';
import { Not, tried, usePaper, useShellSaid } from './wires.tsx';
/** An older app, and "Look at it" over a change that couldn't be kept, are given what's read. `may`: whose page it is. */
export const settledAs = (Page: ComponentType<MakerProps>, may?: (who: Me) => boolean): Maker => (p) => !me.value || !deep14() || 'whole' in p.query ? <Not say={p.say} wait={false} /> : may && !may(me.value) ? <Gone {...p} /> : <Page {...p} />;
/** One that isn't a setting, or isn't for them: the web says the same of both. */
function Gone({ say }: MakerProps) { usePaper(say, { title: 'Settings', look: 'plain', up: UP, parts: [{ id: 'stand:gone', k: 'say', text: 'That setting isn’t here. They’re all in the list.' }, { id: 'stand:to', k: 'acts', acts: [{ id: 'see', label: 'Go to Settings', href: '/settings' }] }] }); return null; }
export const Absent = settledAs(Gone), notGuest = (who: Me): boolean => who.role !== 'guest', runsIt = (who: Me): boolean => who.role === 'owner';
/** The web has one of them after a ? on the list's own address. Here it's a page by itself, that Back goes from to the list. */
export function Onward({ say, to }: Pick<MakerProps, 'say'> & { to: string }) { usePaper(say, undefined); useEffect(() => { go(to, { replace: true }); }, [to]); return null; }
/** Somewhere outside InFlite, as a link there would go. */
export const away = (href: string): void => openOut(href);
/** Whether this iPhone sends its Health. Undefined where it has none to send. */
export const usePhoneHealth = (): 'on' | 'off' | undefined => !hello.value?.can.health ? undefined : hello.value.health === 'on' ? 'on' : 'off';
/** What's asked for hasn't come, and hasn't failed to either. */
export const coming = (r: { data?: unknown; error: unknown; waiting: boolean }): boolean => r.data === undefined && (!r.error || r.waiting);
/** What's over it all, and the first of `errors` there is. */
export function useOver(at: string, ...errors: (CallFailed | null | undefined | false)[]): Over { const notes = useShellSaid(at), bad = errors.find((e) => !!e); return { notes, off: !online.value, wrong: bad || null }; }
/** As the web's own does where somebody has nothing to confirm with (../parts/doing.tsx): then they press what they'd pressed again. */
export const FIRST: Does = { 'first:add': () => tried(async () => { await (await load(() => import('../session.ts'))).addPasskey(); pass('Your passkey is added. Now try that again.'); void refresh((n) => n === 'access.list' || n === 'me.get'); }) };
