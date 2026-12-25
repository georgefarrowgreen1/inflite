// What a screen shows when it hasn't got what it's for: waiting, nothing there, couldn't be read, no connection, or a
// source that's down. In one place, so that each reads the same everywhere.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Banner, Button, Empty, Line, Stack, Text, Waiting } from '@inflite/ui';
import type { AnswerOf } from '@inflite/contract';
import { load, online, state, type CallFailed, type Read } from '../data.ts';
import type { Wrong } from './known.ts';
import { ago } from './words.ts';
import { useNow } from './now.ts';

export type Missing = AnswerOf<'day.get'>['missing'][number];
/** What InFlite's status page says of a failure. It's asked only once there's been one, by a file fetched only then. */
function useWrong(error: CallFailed | null, part?: string): Wrong | null {
  const [is, set] = useState<Wrong | null>(null), code = error?.code;
  useEffect(() => { let on = true; if (!code) set(null); else void load.quietly(() => import('./known.ts')).then((k) => k.wrong(code, location.pathname, part)).then((x) => { if (on) set(x); }, () => {}); return () => { on = false; }; }, [error, part]); return is;
}
/** Under what failed, when InFlite knows about it. */
const Known = () => <><Text size={2} live>InFlite knows about this.</Text><Button kind="plain" href="/status">See what’s happening</Button></>;
/** Why something couldn't be read, and another go at it. `what` begins a sentence: "Your mail". `part`: which of the status page's parts it rests on, when its address doesn't say. */
export function Failed({ error, onRetry, what, part }: { error: CallFailed; onRetry?: () => void; what?: string; part?: string }) {
  const is = useWrong(error, part), out = error.code === 'offline' && !online.value, away = out && !is?.answers, name = what ?? 'This';
  if (error.code === 'not_found') return <Gone what={what} />;
  return <Empty title={away ? 'You’re offline' : `${name} couldn’t be opened`} action={<>{onRetry && <Button onClick={onRetry}>Try again</Button>}{is?.down && <Known />}</>}>{away ? `${name} hasn’t been opened on this device before. Connect once and it’ll be here after that.` : out ? 'InFlite isn’t answering, and this hasn’t been opened on this device before. It’ll be here once InFlite’s back.' : error.message}</Empty>;
}
/** What was asked for isn't there: removed, or never shared with this person. `why`: for what's neither of those. */
export const Gone = ({ what = 'This', href = '/', back = 'Go to Today', why = 'It may have been removed, or it isn’t shared with you any more.' }: { what?: string; href?: string; back?: string; why?: string }) => <Empty title={`${what} isn’t here`} action={<Button href={href}>{back}</Button>}>{why}</Empty>;
/** What someone looked for isn't here, said the same wherever they looked. */
export const NoMatch = ({ words, action, more }: { words: string; action?: ComponentChildren; /** what else may be tried here */ more?: string }) => <Empty title={`Nothing matches “${words.length > 60 ? `${words.slice(0, 60)}…` : words}”`} action={action}>{`Try one word, or the start of a name.${more ? ` ${more}` : ''}`}</Empty>;
/** The screen's whole answer to a question it asked with useRoute. `children` is given the answer, whether it's new or from
 *  before; `empty` says whether there's nothing in it, and `none` is what to show then. */
export function Ready<T>({ of, what, part, lines, empty, none, children }: { of: Read<T>; what?: string; part?: string; lines?: number; empty?: (data: T) => boolean; none?: ComponentChildren; children: (data: T) => ComponentChildren }) {
  const { data, error } = of; if (data === undefined) return error && !of.waiting ? <Failed error={error} what={what} part={part} onRetry={() => { void of.refresh(); }} /> : <Waiting lines={lines} label={what ? `Opening ${what.charAt(0).toLowerCase()}${what.slice(1)}` : undefined} />;
  return <>{error && error.code !== 'offline' && <Older of={of} part={part} />}{none !== undefined && empty?.(data) ? none : children(data)}</>;
}
/** Over an answer from before, when the last try at a newer one failed. (With no connection the shell has said so already.) */
export function Older({ of, part }: { of: Read<unknown>; part?: string }) {
  const { now, zone } = useNow(), is = useWrong(of.error, part), again = <Button onClick={() => { void of.refresh(); }}>Try again</Button>;
  return !of.error || of.error.code === 'offline' && !online.value ? null : <Banner action={is?.down ? <Line>{again}<Button kind="plain" href="/status">See what’s happening</Button></Line> : again}>{`${of.error.message}${of.at ? ` This is from ${inWords(ago(of.at, now, zone))}.` : ''}${is?.down ? ' InFlite knows about this.' : ''}`}</Banner>;
}
const inWords = (s: string) => /^\d\d:\d\d$/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
/** Sources that couldn't be read, so that a short day never looks like an empty one. */
export function MissingSources({ all }: { all: Missing[] | undefined }) {
  if (!all?.length) return null;
  return <Stack gap={2}>{all.map((m) => <Banner key={m.source} action={SIGN.test(m.message) ? <Button href="/settings/connections">Sign in</Button> : undefined}>{m.message.toLowerCase().includes(m.label.toLowerCase()) ? m.message : `${m.label}: ${m.message.charAt(0).toLowerCase()}${m.message.slice(1)}`}</Banner>)}</Stack>;
}
const SIGN = /\bsign(?:ed)? (?:in|out)\b/i;
/** Nothing more to load, or the next page of it. */
export const More = ({ next, busy, onMore }: { next: string | null | undefined; busy?: boolean; onMore: () => void }) => next ? <Button wide disabled={busy} onClick={onMore}>{busy ? 'Loading' : 'Show more'}</Button> : null;
/** For a part of a screen that needs a connection, said before anyone tries it. */
export const NeedsConnection = ({ children = 'This needs a connection.' }: { children?: ComponentChildren }) => online.value || state.value !== 'in' ? null : <Text size={2} tone="mut">{children}</Text>;
