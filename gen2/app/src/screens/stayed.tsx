// Something that stayed in the older InFlite, at /stayed/pigeons, /stayed/hive and /stayed/desktop: what a link from before opens when there's
// nothing like it here. `params.what` says which. Someone who isn't signed in sees it too, so it says nothing of anyone's.
import { Button, Empty, Stack, Title } from '@inflite/ui';
import { useTitle, type ScreenProps } from '../router.ts';
import NotFound from './not-found.tsx';

const STAYED: Record<string, { title: string; say: string; now: string; to: string; go: string }> = {
  pigeons: { title: 'Pigeons', say: 'Pigeons in flight aren’t part of the new InFlite', now: 'Nor are the flight log and the passport. The chats themselves are in People.', to: '/people', go: 'Go to People' },
  hive: { title: 'Hive', say: 'Your old Hive conversations stayed in the older InFlite', now: 'Hive is Ask now, and it starts afresh.', to: '/ask', go: 'Open Ask' },
  desktop: { title: 'Your desktop', say: 'The old desktop isn’t part of the new InFlite', now: 'InFlite opens on your day instead, and everything else is one press from there.', to: '/', go: 'Go to your day' },
};
export default function Stayed({ params }: ScreenProps) {
  const s = Object.hasOwn(STAYED, params.what ?? '') ? STAYED[params.what!] : undefined; useTitle(s?.title); if (!s) return <NotFound />;
  return <Stack><Title title={s.title} /><Empty title={s.say} action={<Button href={s.to}>{s.go}</Button>}>{s.now}</Empty></Stack>;
}
