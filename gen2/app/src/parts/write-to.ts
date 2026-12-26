// Where somebody's written to: a chat, for a friend, or else their own page, which has every other way. Fetched only once there's somebody to write to, as it brings
// what chats are read with.
import { friends, live } from '../chat.ts';
import { chatHref, isWith } from './talk.ts';
/** Read it while drawing: it's drawn again as friends come and go. */
export function writeTo(person: string, account: string | undefined): string { const f = account && live.value ? friends.value.find((x) => isWith(x, { account }) && !x.blocked) : undefined; return f ? chatHref(f.id) : `/people/${person}`; }
