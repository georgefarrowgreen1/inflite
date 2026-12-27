// Chat's part of the table. What's said is locked on people's devices, so a body or a box here is letters that the service
// passes on and can't open (packages/crypto/src/chat.ts makes them). Nothing private is ever in an address: no code, no
// handle, no name. None of it has a permission, so no key, app or assistant can ask for any of it.
import { z } from 'zod';
import { Id, Instant } from './items.ts';
import { Standing } from './older.ts';
import { route } from './route.ts';

const O = z.object, S = z.string, none = O({ ok: z.literal(true) }), a = 'member' as const, chat = 'chat' as const;
const id = (p: string) => S().regex(new RegExp(`^${p}_[A-Za-z0-9_-]{1,80}$`)), locked = (most: number) => S().regex(/^[A-Za-z0-9_-]+$/).max(most);
export const ChatId = id('cht'), MsgId = id('msg'), MarkId = id('mrk'), ChatFileId = id('cfl'), AskId = id('ask');
/** Someone's public Chat key: 65 bytes. The one brought from the first generation, or `box` (docs/keys.md). */
export const ChatKey = S().regex(/^[A-Za-z0-9_-]{87}$/);
/** The public half of their second key, ML-KEM-768's: 1,184 bytes. */
export const ChatSecond = S().regex(/^[A-Za-z0-9_-]{1579}$/);
/** The most people in a group, the one who made it included. */
export const GROUP_MOST = 50;
/** How long anything said is kept, for everyone: this many days after it was sent it goes, from InFlite and from every device. The one place it's said: services/chat goes by it as it is, and the app by way of
 *  packages/client/src/facts.ts. */
export const CHAT_DAYS = 30;
/** The key to one body, locked to each person who may open it: exactly who's in the chat now, the writer too. */
export const Wraps = z.record(Id, locked(1600)).refine((w) => { const n = Object.keys(w).length; return n > 0 && n <= GROUP_MOST; }, 'one for each person, and at most 50');
export const SealedBody = locked(64_000), SealedMark = locked(4_000);
/** A group's own list of who's in it, sealed by whoever changes it: `n` is one more than the list there is now. */
export const ChatJoin = O({ id: MsgId, n: z.int().min(1), key: ChatKey, body: SealedBody, wraps: Wraps });
export type ChatJoin = z.infer<typeof ChatJoin>;
export const FadeDays = z.literal([1, 7, 30]).describe('days after it’s been read by everyone');
/** Which InFlite chats live in now. One answer for everyone: a chat has two ends, so it can't move for one of them. */
export const ChatHome = z.enum(['gen1', 'here']);

/* ---- what comes out. A `body` and a `wrap` are plain letters there: the first generation's are JSON ---- */
export const ChatPerson = O({ account: Id, name: S(), handle: S().optional(), key: ChatKey.nullable(), kem: ChatSecond.optional().describe('their second key, once they have one: what’s locked to them then takes both'), seen: Instant.optional(), came: z.boolean().describe('false: still only in the older InFlite'), gen1: S().optional().describe('their first-generation id, when they had one') });
export type ChatPerson = z.infer<typeof ChatPerson>;
export const ChatMine = O({ read: Instant.describe('up to here'), unread: z.int(), again: z.boolean().describe('marked unread'), pinned: z.boolean(), quiet: z.union([Instant, z.literal('always')]).optional(), only: z.enum(['named', 'none']).optional() });
export const ChatRow = O({
  id: ChatId, kind: z.enum(['pair', 'group']), name: S().optional(), picture: S().optional(), runs: Id.optional(), list: z.int().describe('the number of the group’s own list now; 0 for two people, and once you’ve left'),
  people: z.array(O({ account: Id, joined: Instant, read: Instant.optional(), readOn: Instant.optional(), got: Instant.optional() })).describe('who’s in it now, or was when you left. `read` and `got`, how far they’ve read and been sent, and `readOn`, when they’d read that far, only where neither of you hides them'),
  fade: FadeDays.optional(), ended: z.boolean(), left: Instant.optional().describe('you’re not in it any more: what you had is yours to read, it’s shown as it was then, and nothing new comes'), was: S().optional().describe('a first-generation group’s id'), mine: ChatMine, last: Instant.optional(),
});
export type ChatRow = z.infer<typeof ChatRow>;
/** How something from the first generation is opened: what it was locked with there. */
export const ChatWas = O({ id: S().max(80), from: S().max(80), to: S().max(80).optional(), group: S().max(80).optional(), key: S().max(2000).optional(), type: S().max(40), sentAt: z.int(), landed: z.int().optional().describe('when it arrived, if that was later: it’s kept from then') });
export type ChatWas = z.infer<typeof ChatWas>;
/** Something that happened in a chat rather than something said. `n`: the group's list from here on, sealed in the body if there is one. */
export const ChatNote = O({ is: z.enum(['joined', 'left', 'out', 'key', 'named', 'fades']), who: z.array(Id).optional().describe('whom it’s about, when that isn’t who did it'), name: S().optional(), days: FadeDays.nullable().optional(), n: z.int().optional() });
export type ChatNote = z.infer<typeof ChatNote>;
export const SaidFile = O({ id: ChatFileId, size: z.int(), once: z.boolean().describe('to be seen once'), opened: z.array(Id), gone: z.boolean() });
export const Said = O({
  id: MsgId, chat: ChatId, by: Id, at: Instant.describe('its place in the chat, too'), form: z.literal([1, 2, 3]).describe('2: said here. 3: locked to go later. 1: from the first generation, and `was` says how to open it'),
  key: ChatKey.optional().describe('the writer’s, that it was locked with'), n: z.int().describe('how many times it’s been edited'), body: S().optional(), wrap: S().optional().describe('yours'), edited: Instant.optional(), back: z.literal(true).optional().describe('taken back'),
  fade: FadeDays.optional(), readOn: Instant.optional().describe('someone else’s: when you read it. Yours: when the last of the others had, if they let you see'), named: z.array(Id).optional(), was: ChatWas.optional(), note: ChatNote.optional(), files: z.array(SaidFile),
});
export type Said = z.infer<typeof Said>;
export const MarkRow = O({ msg: MsgId, chat: ChatId, by: Id, id: MarkId, form: z.literal([1, 2]), key: ChatKey.optional(), body: S().describe('empty: taken off'), wrap: S().optional(), was: ChatWas.optional(), at: Instant });
export type MarkRow = z.infer<typeof MarkRow>;
export const LaterRow = O({ id: MsgId, chat: ChatId, due: Instant, key: ChatKey, body: S(), wrap: S(), files: z.array(ChatFileId), stuck: z.enum(['keys', 'people', 'ended', 'back', 'missed']).optional().describe('it didn’t go: someone’s key changed, nobody’s left, the chat ended, or it was due while everyone was back in the older InFlite'), version: z.int() });
export type LaterRow = z.infer<typeof LaterRow>;
export const ChatAsk = O({ id: AskId, who: ChatPerson, at: Instant, dir: z.enum(['in', 'out']) });
export type ChatAsk = z.infer<typeof ChatAsk>;
export const ChatNotices = O({ marks: z.boolean().describe('someone’s mark on what you said'), asks: z.boolean(), names: z.boolean().describe('who it’s from, on the notice itself') });
/** You, in Chat, and what you've chosen there. */
export const ChatMe = O({ account: Id, name: S(), handle: S().optional(), key: ChatKey.nullable(), kem: ChatSecond.optional().describe('their second key, as others are given it: a device with another is behind'), receipts: z.boolean(), about: z.boolean().describe('whether friends see when you were last here'), typing: z.boolean(), notices: ChatNotices });
export type ChatMe = z.infer<typeof ChatMe>;

/* ---- kept for oneself: the keys someone trusts, each group's list, and what they were writing ---- */
export const KeptName = S().regex(/^(keys|(list|draft):cht_[A-Za-z0-9_-]{1,80})$/);
const letters = (kb: number) => Math.ceil(kb * 1024 * 4 / 3);
/** The most letters each may be: 128 KB, 16 KB and 32 KB, locked. */
export const keptMost = (name: string) => letters(name === 'keys' ? 128 : name.startsWith('list:') ? 16 : 32);
export const ChatKept = O({ name: KeptName, box: S().describe('empty: put away'), version: z.int() });

/* ---- from the first generation ---- */
/** What a device had of the older Chat that its server hasn't any more, still sealed. */
export const HeldSaid = O({ was: ChatWas, body: S().min(1).max(100_000), box: S().max(2000).optional().describe('in a group, your own key to it') });
export const HeldMark = HeldSaid.extend({ msg: S().max(80).describe('the first-generation message it’s on') });
/** What there is of someone's, on one side or the other. */
export const ChatCounts = O({ friends: z.int(), asks: z.int(), blocked: z.int(), groups: z.int(), people: z.int(), messages: z.int(), marks: z.int(), files: z.int(), unread: z.int() });
/** Why the two sides may differ and nothing's lost: still in the air, a photo that had gone, one to see once, faded, held back there at 300, from someone who isn't in the group here. */
export const ChatApart = O({ why: z.enum(['air', 'gone', 'once', 'faded', 'held', 'outside']), n: z.int() });
export const ChatMoving = z.enum(['new', 'copying', 'checked', 'failed']);

const C = '/v2/chats/{id}', inC = O({ id: ChatId }), onC = O({ id: ChatId, msg: MsgId }), fileC = O({ id: ChatId, file: ChatFileId }), sealed = { key: ChatKey, list: z.int().min(0).optional().describe('groups: the number of the list it was sealed for'), wraps: Wraps };
const files = z.array(ChatFileId).max(10).default([]), named = z.array(Id).max(GROUP_MOST).optional().describe('whose names are in it, so that they’re told');
const code = S().min(20).max(80), handle = S().trim().min(1).max(80), Tie = { account: Id, other: Id };
export const chatRoutes = {
  /* ---- chat: conversations, that only the people in them can read ---- */
  'chat.start': route({ method: 'PUT', path: '/v2/chats/me', service: chat, access: a, summary: 'Begin: which InFlite chats live in now, and what you’ve chosen', output: O({ home: ChatHome, me: ChatMe }) }),
  'chat.set': route({ method: 'PATCH', path: '/v2/chats/me', service: chat, access: a, limit: 30, summary: 'Change the name you go by, or what others see of you', body: O({ handle: S().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/).describe('3 to 20 letters, numbers or underscores'), receipts: z.boolean(), about: z.boolean(), typing: z.boolean(), notices: ChatNotices.partial() }).partial(), output: ChatMe }),
  'chat.sync': route({ method: 'GET', path: '/v2/chats/sync', service: chat, access: a, summary: 'What’s changed since. With no `since`, every chat and the newest of what was said', query: O({ since: z.coerce.number().int().min(0).optional(), limit: z.coerce.number().int().min(1).max(500).default(200) }),
    output: O({ home: ChatHome, seq: z.int(), more: z.boolean(), again: z.literal(true).optional().describe('too far behind: let go of what’s kept, and ask with no `since`'), me: ChatMe.optional(), chats: z.array(ChatRow), people: z.array(ChatPerson), said: z.array(Said), marks: z.array(MarkRow), asks: z.array(ChatAsk), later: z.array(LaterRow), kept: z.array(ChatKept),
      out: O({ chats: z.array(ChatId), said: z.array(MsgId), asks: z.array(AskId), later: z.array(MsgId) }).describe('what isn’t there for you any more') }) }),
  'chat.older': route({ method: 'GET', path: `${C}/said`, service: chat, access: a, summary: 'What was said before, or since', params: inC, query: O({ before: Instant.optional(), after: Instant.optional(), limit: z.coerce.number().int().min(1).max(200).default(50) }), output: O({ said: z.array(Said), marks: z.array(MarkRow), more: z.boolean() }) }),
  'chat.say': route({ method: 'PUT', path: `${C}/said/{msg}`, service: chat, access: a, limit: 120, summary: 'Say something. The device makes its id, so it may be sent again', params: onC, body: O({ ...sealed, body: SealedBody, files, named, answers: MsgId.optional().describe('what it answers, so that whoever said that is told') }), output: O({ said: Said }) }),
  'chat.edit': route({ method: 'PATCH', path: `${C}/said/{msg}`, service: chat, access: a, limit: 30, summary: 'Change what you said, for a day', params: onC, body: O({ n: z.int().min(1), ...sealed, body: SealedBody, settle: z.literal(true).optional().describe('settling some times that were asked about, which can be done for as long as it’s there') }), output: O({ said: Said }) }),
  'chat.back': route({ method: 'DELETE', path: `${C}/said/{msg}`, service: chat, access: a, summary: 'Take back what you said, for a day', params: onC, output: none }),
  'chat.hide': route({ method: 'POST', path: `${C}/said/{msg}/hide`, service: chat, access: a, summary: 'Delete it for yourself only', params: onC, output: none }),
  'chat.mark': route({ method: 'PUT', path: `${C}/said/{msg}/mark`, service: chat, access: a, limit: 120, summary: 'Put a mark on something, or an answer to it, or take yours off', params: onC, body: z.union([O({ none: z.literal(true) }), O({ id: MarkId, ...sealed, body: SealedMark, answer: z.literal(true).optional().describe('it answers a plan or some times, so that whoever asked is told') })]), output: none }),
  'chat.read': route({ method: 'PUT', path: `${C}/read`, service: chat, access: a, limit: 120, summary: 'You’ve read up to here, or it’s reached you', params: inC, body: O({ upto: Instant.optional(), got: Instant.optional() }), output: none }),
  'chat.here': route({ method: 'POST', path: `${C}/here`, service: chat, access: a, limit: 120, summary: 'You’re looking at it, or typing', params: inC, body: O({ open: z.boolean(), typing: z.boolean().optional() }), output: none }),
  'chat.mine': route({ method: 'PATCH', path: `${C}/mine`, service: chat, access: a, limit: 120, summary: 'Pin it, quieten it, or mark it unread', params: inC, body: O({ pinned: z.boolean(), quiet: z.union([Instant, z.literal('always')]).nullable(), only: z.enum(['named', 'none']).nullable(), again: z.boolean() }).partial(), output: none }),
  'chat.fade': route({ method: 'PUT', path: `${C}/fade`, service: chat, access: a, limit: 30, summary: 'Whether what’s said from now on goes sooner than the 30 days that everything’s kept', params: inC, body: O({ days: FadeDays.nullable() }), output: O({ chat: ChatRow }) }),
  'chat.file.put': route({ method: 'PUT', path: `${C}/files/{file}`, service: chat, access: a, raw: 'in', limit: 30, summary: 'Send a file up, sealed, to go with what you say next', params: fileC, query: O({ once: z.literal('1').optional().describe('to be seen once') }), output: O({ id: ChatFileId, size: z.int() }) }),
  'chat.file.get': route({ method: 'GET', path: `${C}/files/{file}`, service: chat, access: a, raw: 'out', summary: 'A file, sealed', params: fileC, output: z.unknown() }),
  'chat.file.once': route({ method: 'POST', path: `${C}/files/{file}/open`, service: chat, access: a, raw: 'out', limit: 30, summary: 'One to be seen once: this is the once', params: fileC, output: z.unknown() }),
  'chat.later.put': route({ method: 'PUT', path: `${C}/later/{msg}`, service: chat, access: a, limit: 30, summary: 'Say something later', params: onC, body: O({ due: Instant.describe('a minute to a year ahead'), ...sealed, body: SealedBody, files, named, version: z.int().min(1).optional().describe('the one being changed') }), output: O({ later: LaterRow }) }),
  'chat.later.drop': route({ method: 'DELETE', path: `${C}/later/{msg}`, service: chat, access: a, summary: 'Don’t say it after all', params: onC, output: none }),
  'chat.room': route({ method: 'GET', path: '/v2/chats/room', service: chat, access: a, summary: 'How much of your room your chats fill, in bytes', output: O({ words: z.int(), files: z.int(), most: O({ words: z.int(), files: z.int() }) }) }),
  'chat.find': route({ method: 'POST', path: '/v2/chats/find', service: chat, access: a, limit: 10, summary: 'Someone by the exact name they go by', body: O({ handle }), output: O({ account: Id, name: S(), handle: S() }).nullable() }),
  'chat.ask': route({ method: 'POST', path: '/v2/chats/asks', service: chat, access: a, limit: 10, summary: 'Ask someone to chat, or answer the link they sent you', body: O({ account: Id.optional(), handle: handle.optional(), code: code.optional() }).refine((b) => [b.account, b.handle, b.code].filter((x) => x !== undefined).length === 1, 'one way of saying who'), output: O({ state: z.enum(['asked', 'friends']), chat: ChatRow.optional() }) }),
  'chat.answer': route({ method: 'POST', path: '/v2/chats/asks/{id}', service: chat, access: a, summary: 'Say yes or no to someone who asked', params: O({ id: AskId }), body: O({ yes: z.boolean() }), output: O({ chat: ChatRow.optional() }) }),
  'chat.unask': route({ method: 'DELETE', path: '/v2/chats/asks/{id}', service: chat, access: a, summary: 'Take back asking', params: O({ id: AskId }), output: none }),
  'chat.link': route({ method: 'POST', path: '/v2/chats/link', service: chat, access: a, limit: 10, summary: 'A link for one person to chat with you', output: O({ url: S(), until: Instant }) }),
  'chat.link.read': route({ method: 'POST', path: '/v2/chats/link/read', service: chat, access: a, limit: 30, summary: 'Who a link is from', body: O({ code }), output: O({ account: Id, name: S() }) }),
  'chat.group': route({ method: 'POST', path: '/v2/chats', service: chat, access: a, limit: 10, summary: 'Make a group', body: O({ id: ChatId, name: S().trim().min(1).max(60), people: z.array(Id).min(1).max(GROUP_MOST - 1), join: ChatJoin }), output: O({ chat: ChatRow }) }),
  'chat.change': route({ method: 'PATCH', path: C, service: chat, access: a, limit: 30, summary: 'Name a group', params: inC, body: O({ name: S().trim().min(1).max(60) }), output: O({ chat: ChatRow }) }),
  'chat.add': route({ method: 'PUT', path: `${C}/people/{account}`, service: chat, access: a, limit: 30, summary: 'Add someone you chat with to a group', params: O({ id: ChatId, account: Id }), body: O({ join: ChatJoin }), output: O({ chat: ChatRow }) }),
  'chat.out': route({ method: 'POST', path: `${C}/people/{account}/out`, service: chat, access: a, limit: 30, summary: 'Leave a group, or take someone out of one you run', params: O({ id: ChatId, account: Id }), body: O({ join: ChatJoin.optional().describe('needed for taking someone else out') }).default({}), output: none }),
  'chat.picture': route({ method: 'PUT', path: `${C}/picture`, service: chat, access: a, raw: 'in', limit: 10, summary: 'A group’s picture, a JPEG', params: inC, output: O({ picture: S() }) }),
  'chat.picture.get': route({ method: 'GET', path: '/v2/chats/pictures/{id}/{hash}', service: chat, access: a, raw: 'out', summary: 'A group’s picture', params: O({ id: ChatId, hash: S().regex(/^[A-Za-z0-9_-]{8,64}$/) }), output: z.unknown() }),
  'chat.end': route({ method: 'DELETE', path: C, service: chat, access: a, limit: 30, summary: 'Stop chatting with someone. You both keep what was said', params: inC, output: none }),
  'chat.blocks': route({ method: 'GET', path: '/v2/chats/blocks', service: chat, access: a, summary: 'Whom you’ve blocked', output: O({ blocked: z.array(O({ account: Id, name: S() })) }) }),
  'chat.block': route({ method: 'PUT', path: '/v2/chats/blocks/{account}', service: chat, access: a, limit: 30, summary: 'Block someone. They aren’t told', params: O({ account: Id }), output: none }),
  'chat.unblock': route({ method: 'DELETE', path: '/v2/chats/blocks/{account}', service: chat, access: a, limit: 30, summary: 'Stop blocking someone', params: O({ account: Id }), output: none }),
  'chat.report': route({ method: 'POST', path: '/v2/chats/reports', service: chat, access: a, limit: 5, summary: 'Tell whoever runs InFlite about someone. Only the messages you choose can be read', body: O({ about: Id, why: z.enum(['spam', 'threats', 'pretending', 'sexual', 'other']), note: S().trim().max(1000).optional(), said: z.array(O({ msg: MsgId, k: locked(64).optional().describe('the key to that one message, to show it’s what was sent'), at: Instant, by: Id, t: S().max(2000) })).max(20).default([]) }), output: none }),
  'chat.reports': route({ method: 'GET', path: '/v2/chats/reports', service: chat, access: 'owner', summary: 'What people have reported', output: O({ reports: z.array(O({ id: S(), by: O({ account: Id, name: S() }), about: O({ account: Id, name: S() }), why: z.enum(['spam', 'threats', 'pretending', 'sexual', 'other']), note: S().optional(), said: z.array(O({ msg: MsgId, by: Id, at: Instant, t: S(), checked: z.boolean().describe('opened here, and it’s what was sent') })), at: Instant, done: Instant.optional() })) }) }),
  'chat.report.done': route({ method: 'POST', path: '/v2/chats/reports/{id}', service: chat, access: 'owner', summary: 'Dealt with', params: O({ id: id('rpt') }), output: none }),
  'chat.keep': route({ method: 'PUT', path: '/v2/chats/kept/{name}', service: chat, access: a, limit: 120, summary: 'Keep something sealed to yourself: the keys you trust, a group’s list, a draft', params: O({ name: KeptName }), body: O({ box: S().regex(/^[A-Za-z0-9_-]*$/).max(keptMost('keys')).describe('empty puts it away'), version: z.int().min(0).describe('the one it’s made from, 0 for the first') }), output: O({ version: z.int() }) }),
  'chat.held': route({ method: 'PUT', path: '/v2/chats/bring/held', service: chat, access: a, limit: 30, summary: 'What this device still had of the older Chat, sealed as it was. Up to a megabyte at a time', body: O({ said: z.array(HeldSaid).max(200).default([]), marks: z.array(HeldMark).max(200).default([]) }), output: O({ kept: z.int(), had: z.int(), turned: z.array(O({ id: S(), why: z.enum(['between', 'big', 'future', 'other']).describe('not between people who chat, over 70 KB, dated ahead, or other words under an id that’s here') })) }) }),

  // …and what only the front door and live ask of it
  'chat.enter': route({ method: 'PUT', path: '/internal/chat/enter', service: chat, access: 'internal', summary: 'Someone’s name and Chat key, as identity has them', body: O({ name: S(), key: ChatKey.nullable(), kem: ChatSecond.optional(), handle: S().optional(), gen1: S().optional() }), output: O({ changed: z.boolean() }) }),
  'chat.pair': route({ method: 'POST', path: '/internal/chat/pair', service: chat, access: 'internal', summary: 'These two can chat: one invited the other', body: O({ other: Id, again: z.boolean().optional().describe('it was accepted before: if they’ve parted since, they stay parted') }), output: O({ chat: ChatId }) }),
  'chat.knows': route({ method: 'GET', path: '/internal/chat/knows/{account}', service: chat, access: 'internal', summary: 'Whether this person may see that one’s photo', params: O({ account: Id }), output: O({ yes: z.boolean() }) }),
  'chat.known': route({ method: 'GET', path: '/internal/chat/known', service: chat, access: 'internal', summary: 'Everyone whose photo this person may see', output: O({ accounts: z.array(Id) }) }),
  'chat.still': route({ method: 'POST', path: '/internal/chat/still', service: chat, access: 'internal', summary: 'Of the notices that have waited to be told, which aren’t so any more: read, taken back, left, quiet or blocked since', body: O({ told: z.array(O({ tag: S().max(80), at: Instant, chat: ChatId.optional() })).max(200) }), output: O({ over: z.array(S()) }) }),
  'chat.ties': route({ method: 'GET', path: '/internal/chat/ties', service: chat, access: 'internal', summary: 'Friendships and blocks that core hasn’t heard of yet', output: O({ ties: z.array(O({ ...Tie, name: S().describe('the other’s'), friends: z.boolean(), blocked: z.boolean(), at: z.int() })).max(100) }) }),
  'chat.ties.told': route({ method: 'POST', path: '/internal/chat/ties', service: chat, access: 'internal', summary: 'Core has heard of these', body: O({ told: z.array(O({ ...Tie, at: z.int() })).max(100) }), output: none }),
  'chat.moving': route({ method: 'GET', path: '/internal/chat/moving', service: chat, access: 'internal', summary: 'How bringing someone’s chats across is going: counts, and nothing said', output: O({ home: ChatHome, since: Instant.optional().describe('when everyone’s came to live here'), state: ChatMoving, there: ChatCounts.nullable(), here: ChatCounts.nullable(), apart: z.array(ChatApart).default([]), trouble: S().optional(), everyone: O({ ready: z.int(), missing: z.array(S()) }).optional().describe('for the owner') }) }),
  'chat.bring': route({ method: 'POST', path: '/internal/chat/bring', service: chat, access: 'internal', summary: 'Copy a little more of someone’s from the older Chat, or what’s new there', output: O({ home: ChatHome, state: ChatMoving, next: Instant.nullable().describe('when to ask again; null: not until asked') }) }),
  'chat.home': route({ method: 'PUT', path: '/internal/chat/home', service: chat, access: 'internal', summary: 'Everyone’s chats live here now, or back in the older InFlite. The owner only', body: O({ home: ChatHome, may: z.enum(['owner', 'all']).describe('whom live is allowed to move'), anyway: z.literal(true).optional().describe('though someone hasn’t come across') }), output: O({ home: ChatHome, accounts: z.array(Id).describe('everyone it changed for') }) }),
  'chat.stands': route({ method: 'POST', path: '/internal/chat/stands', service: chat, access: 'internal', summary: 'Whose chats live here now. Whoever isn’t in the answer is still there', body: O({ accounts: z.array(Id).max(500) }), output: O({ rows: z.array(Standing) }) }),
  'chat.export': route({ method: 'GET', path: '/internal/chat/export', service: chat, access: 'internal', raw: 'out', summary: 'Everything chat holds about an account, as it’s locked, as JSON that’s written as it’s read. A lot comes in parts: `next`, at its end, is null on the last', query: O({ cursor: S().max(400).optional() }), output: z.unknown() }),
  'chat.remove': route({ method: 'POST', path: '/internal/chat/remove', service: chat, access: 'internal', summary: 'Delete it all', body: O({ never: z.literal(true).optional().describe('they never came here themselves: what their friends brought stays with those friends, as theirs whom it’s from is still only in the older InFlite') }).optional(), output: none }),
} as const;
