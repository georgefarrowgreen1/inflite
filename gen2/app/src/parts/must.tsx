// The one page that somebody with things in the older InFlite meets before anything else, once what they have there has to come here: that it's coming, what of it, and
// on into InFlite. It holds nobody up. It has begun by the time they read this (live begins it as they come in) and goes on without them, so going on waits for no
// answer; and with no connection, or when it can't be told in a moment, they're in without it, and meet it the next time. Its words are in must.ts.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { AnswerOf, MoveId } from '@inflite/contract';
import { Button, Checklist, Stack, Text } from '@inflite/ui';
import { answer, call, kept, me, online, refresh, useRoute } from '../data.ts';
import { useTitle } from '../router.ts';
import { Notified, SignIn } from './bring-all.tsx';
import { RULE } from './bring-all.ts';
import { canSignIn } from './coming-in.ts';
import { holding } from './hold.ts';
import { plainly } from './moved.ts';
import { meetOf, toMeet } from './must.ts';
import { Page } from './page.tsx';

/** On this device: what they've gone on from, until InFlite has it; and when it was last asked. */
const TOLD = 'must-told', ASKED = 'must-asked', DAY = 86_400_000, SLOW = 4000;
const told = () => kept.get<MoveId[]>(TOLD).catch(() => null).then((x) => x ?? []);
/** They've gone on. It's written down here first, so that whatever becomes of the connection they aren't told again, and it's sent until InFlite has it. */
async function goOn(areas: MoveId[]): Promise<void> { await kept.set(TOLD, areas).catch(() => {}); await call('moves.go', { body: { areas } }); await kept.set(TOLD, null).catch(() => {}); await refresh((n) => n === 'moves.list'); }

/** What InFlite says now. One that didn't come, or that something changed as it did, as live does when it begins the move, is asked for again: they're told on this visit, not on some other. Null when it can't be had. */
async function newest(): Promise<AnswerOf<'moves.list'> | null> {
  for (let i = 0; i < 5; i++) { if (i > 1) await new Promise((ok) => setTimeout(ok, 1000 * (i - 1))); if (!online.peek()) break; const a = await answer('moves.list', {}).catch(() => null); if (a && !a.old) return a.data; } return null;
}

export type Met = ComponentType<{ onDone(): void }>;
/** Whether they're to be told, for the shell: the page, or null for straight on. Somebody who's been here in the last day isn't kept waiting for the answer, and nobody is for long. When it comes after that, the page comes only if they've nothing in hand, and are who they were. */
export async function meet(who: string, tell: (page: Met | null) => void): Promise<void> {
  const give = (page: Met | null) => { if (me.peek()?.account === who) tell(page); }; if (!online.peek()) return give(null); let gone = false; const on = () => { if (!gone) { gone = true; give(null); } }, late = setTimeout(on, SLOW);
  try {
    const asked = await kept.get<number>(ASKED).catch(() => null); if (asked && Date.now() - asked < DAY) on();
    const before = await told(), data = await newest(); if (!data) return; void kept.set(ASKED, Date.now()).catch(() => {}); if (before.length) void goOn(before).catch(() => {});
    const has = me.peek()?.has, busy = gone && (!!holding.peek() || !!document.querySelector('dialog[open], :is(input, textarea, [contenteditable]):focus')); if (has && toMeet(data, has, before) && !busy) { gone = true; give(Must); }
  } catch { /* it's told the next time */ } finally { clearTimeout(late); on(); }
}

/** Where they are now has the cursor, unless something on it does already, so that it's read from its beginning. */
const settle = (at: string) => { scrollTo(0, 0); const on = document.activeElement; if (!on || on === document.body) document.querySelector<HTMLElement>(at)?.focus({ preventScroll: true }); };

export default function Must({ onDone }: { onDone(): void }) {
  const { data } = useRoute('moves.list', {}), [first] = useState(data), got = data?.must ? data : first, came = me.value?.has.older === 'here', site = canSignIn(), l = got?.must && plainly(got, site, came), s = l?.must && meetOf(l), title = s ? s.title : 'Your things are moving here'; useTitle(title); useEffect(() => settle('#main h1'), []);
  const on = () => { if (l?.must) void goOn(l.must.areas).catch(() => {}); onDone(); setTimeout(settle, 50, '#main'); }; if (!s) return <Page title={title} actions={<Button kind="go" wide onClick={on}>Go on</Button>} />;
  // (nobody could sign them in there from here, and InFlite keeps trying)
  const away = came && !!got!.must!.sign && !site, mail = s.rows.some((r) => r.id === 'mail' && r.state !== 'done');
  return <Page title={title} lead={s.says[0]} actions={<Button kind={s.sign ? undefined : 'go'} wide onClick={on}>Go on</Button>}>
    <Stack gap={5}>{(s.sign || away) && <SignIn />}{s.rows.length > 0 && <Checklist title={s.over ? 'What came' : 'What’s coming'} items={s.rows} />}{s.rings && <Notified />}{mail && <Text tone="mut">{RULE}</Text>}{(away ? ['You can go on meanwhile.'] : s.says.slice(1)).map((x) => <Text key={x} tone="mut">{x}</Text>)}{!online.value && !s.over && <Text tone="mut" live>{s.sign ? 'Signing in needs a connection.' : 'You’re offline. It carries on without you.'}</Text>}</Stack></Page>;
}
