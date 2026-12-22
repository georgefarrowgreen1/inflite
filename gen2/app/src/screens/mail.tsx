// Mail: the list on the left, and whatever's open beside it: a conversation, a draft, or a new message. A conversation
// opened from People is this same screen, beside the people.
import { Empty, Stack, Title } from '@inflite/ui';
import { me } from '../data.ts';
import { boxOf } from '../parts/mail.ts';
import { Me } from '../parts/me.tsx';
import type { ScreenProps } from '../router.ts';
import { Conversation, NewMessage } from './mail/conversation.tsx';
import { Letters } from './mail/list.tsx';

export default function Mail({ params, query, pane }: ScreenProps) {
  if (me.value?.role === 'guest') return <Stack>{!pane && <Title title="Mail" end={<Me />} />}<Empty title="Mail is for members">You’re a guest here, so there’s no inbox to show. What’s shared with you is in your Day and your spaces.</Empty></Stack>;
  if (params.new) return <NewMessage query={query} />;
  if (params.thread) return <Conversation id={params.thread} />;
  return <Letters box={boxOf(params.box)} at={query.at} find={query.q} />;
}
