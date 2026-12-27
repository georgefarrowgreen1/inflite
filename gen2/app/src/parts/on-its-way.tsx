// What a place with nothing in it says while what goes there is still on its way from the older InFlite. It's drawn where there's nothing, or as a line over
// what's there already, and its words are fetched only once some of it hasn't come, so nobody else is slowed by it.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { MoveId } from '@inflite/contract';
import { Banner, Button, Empty } from '@inflite/ui';
import { load, me, useRoute } from '../data.ts';
import { canSignIn } from './coming-in.ts';

/** `name`: what's looked for there, where that isn't all of the area, and which part of it that is. `line`: there's something in the place already, so it's a line over that. */
export function OnItsWay({ of, name, part, line, children }: { of: MoveId; name?: string; part?: string; line?: boolean; children?: ComponentChildren }) {
  const has = me.value?.has, { data } = useRoute('moves.list', has?.gen1 ? {} : null, { fresh: 60e3 }), some = !!data?.moves.some((m) => m.id === of && m.state !== 'offered' && m.state !== 'moved') || !!data?.must?.areas.includes(of);
  const [words, got] = useState<typeof import('./must.ts') | null>(null); useEffect(() => { if (!INFLITE_ALONE && some && !words) void load.quietly(() => import('./must.ts')).then(got, () => {}); }, [some]);
  const on = some && words && words.onItsWay(data, of, has?.older === 'here', name, part, canSignIn()); if (!on) return <>{children}</>;
  const see = <Button href="/settings/bring">See how it’s going</Button>; return line ? <Banner action={see}>{`${on.title}. ${on.says}`}</Banner> : <Empty title={on.title} action={see}>{on.says}</Empty>;
}
/** Whether that part of it is still to come, for a place that says there's nothing. `on`: it may be asked. */
export function useComing(of: MoveId, part: string, on = true): boolean {
  const has = me.value?.has, { data } = useRoute('moves.list', on && has?.gen1 ? {} : null, { fresh: 60e3 }), m = data?.moves.find((x) => x.id === of);
  return m && m.state !== 'offered' ? ['moving', 'waiting', 'stuck'].includes(m.state) && m.parts.find((p) => p.id === part)?.state !== 'moved' : has?.older === 'here' && !!data?.must?.areas.includes(of);
}
