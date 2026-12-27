// What's still in the older InFlite can be brought here, said once at the top of Fitness: of the pages from before, and of its front page for
// someone who began here first. How it's going, and everything to press, are Settings' (settings/moved.tsx).
import { Banner, Button, Line } from '@inflite/ui';
import { me, useRoute } from '../../data.ts'; import { useKept } from '../../parts/you.tsx';

/** What has to come does so by itself, and is never offered. Closed, it isn't shown again on this device: Settings goes on offering it. */
export function Offered() {
  const { data } = useRoute('moves.list', me.value?.has.gen1 ? {} : null, { fresh: 60e3 }), [shut, put] = useKept<boolean>('fitness.offered'); if (shut !== null || data?.must?.areas.includes('fitness') || data?.moves.find((m) => m.id === 'fitness')?.state !== 'offered') return null;
  return <Banner action={<Line gap={2}><Button href="/settings/moved">See what comes</Button><Button kind="plain" onClick={() => put(true)}>Close</Button></Line>}>Your training in the older InFlite can be brought here.</Banner>;
}
