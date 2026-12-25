// Mail: the list on the left, and whatever's open beside it: a conversation, a draft, or a new message. A conversation
// opened from People is this same screen, beside the people.
import { useEffect } from 'preact/hooks';
import { Button, Empty, Stack, Title } from '@inflite/ui';
import { me } from '../data.ts';
import { listingOf } from '../parts/mail.ts';
import { NoMail, useMailAccess } from '../parts/may-mail.tsx';
import { Me } from '../parts/me.tsx';
import { Ready } from '../parts/state.tsx';
import { useOpened } from '../parts/tip.tsx';
import { go, type ScreenProps } from '../router.ts';
import { Conversation, NewMessage } from './mail/conversation.tsx';
import { Letters } from './mail/list.tsx';
import { useOwn } from './mail/shared.tsx';

export default function Mail({ params, query, pane }: ScreenProps) {
  const { may, of } = useMailAccess(); useOpened('mail', !!params.thread);
  // (the first InFlite's Mail names a conversation after a #, where no server ever sees it)
  useEffect(() => { const old = pane ? null : /^#thread=([\w-]{1,64})$/.exec(location.hash)?.[1]; if (old) go(`/mail/${old.startsWith('g1_') ? old : `g1_${old}`}`, { replace: true }); }, []);
  if (me.value?.role === 'guest') return <Stack>{!pane && <Title title="Mail" end={<Me />} />}<Empty title="Mail is for members">You’re a guest here, so there’s no inbox to show. What’s shared with you is in your Day and your spaces.</Empty></Stack>;
  if (!may) return <Stack>{!pane && <Title title="Mail" end={<Me />} />}{may === false ? <NoMail /> : <Ready of={of} what="Mail" lines={6}>{() => null}</Ready>}</Stack>;
  if (params.new) return <New query={query} />;
  if (params.thread) return <Conversation id={params.thread} />;
  return <Letters list={listingOf(params.box)} at={query.at} find={query.q} />;
}
/** Nothing's written until there's somewhere for it to go from. */
function New({ query }: Pick<ScreenProps, 'query'>) {
  const { route, own, choose } = useOwn(); return !route.data || own.length ? <NewMessage query={query} /> : <Empty title="There’s nowhere to write from yet" action={choose ? <Button kind="go" href="/mail">Choose your address</Button> : <Button kind="go" href="/settings/connections">Connect a mailbox</Button>}>{choose ? 'Choose your address, or connect a mailbox you have, and then you can write from it.' : 'Connect a mailbox you have, and then you can write from it.'}</Empty>;
}
