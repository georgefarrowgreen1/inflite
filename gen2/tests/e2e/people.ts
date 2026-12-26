// People at their own devices: a browser of their own, with a passkey in it that can open an account key.
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright';
import type { Stack } from './stack.ts'; import type {} from './hands.ts';

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const, WIDE = { viewport: { width: 1280, height: 800 } } as const;
/** SHOTS_SCALE=2 makes every photograph twice as sharp. */
const SCALE = Number(process.env.SHOTS_SCALE) || undefined;
/** `prf`: whether its passkeys can hold a key. */
export interface Device { context: BrowserContext; page: Page; errors: string[]; tab(path?: string): Promise<Page>; /** where each page keeps its passkeys */ keys: Map<Page, { cdp: CDPSession; id: string }>; passkeys(page: Page, prf?: boolean): Promise<{ cdp: CDPSession; id: string }>; close(): Promise<void> }
/** `asks`: it hasn't been asked whether it may show notifications, so signing in ends with that (front.test.ts). Any other has been told no, unless it's been let. */
export async function device(b: Browser, s: Stack, o: { prf?: boolean; path?: string; asks?: boolean } & Parameters<Browser['newContext']>[0] = {}): Promise<Device> {
  const { prf = true, path = '/', asks = false, ...rest } = o, context = await b.newContext({ ...WIDE, deviceScaleFactor: SCALE, locale: 'en-GB', timezoneId: 'Europe/London', ...rest, baseURL: s.url }), errors: string[] = [], keys: Device['keys'] = new Map();
  if (!asks) await context.addInitScript(() => { const p = Object.getOwnPropertyDescriptor(globalThis.Notification ?? {}, 'permission'); if (p?.get) Object.defineProperty(Notification, 'permission', { ...p, get: () => { const is = p.get!.call(Notification) as string; return is === 'default' ? 'denied' : is; } }); });
  const passkeys = async (page: Page, can = prf) => {
    const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable'); const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: can } }); return { cdp, id: authenticatorId };
  };
  const tab = async (at = path) => {
    const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection|^Blocked attempt to show a 'beforeunload'/.test(m.text())) errors.push(m.text()); });
    keys.set(page, await passkeys(page)); await page.goto(at); await page.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); return page;
  };
  return { context, page: await tab(), errors, tab, keys, passkeys, close: () => context.close() };
}
/** Joins by a link, and gives the recovery key if this device's passkey can't hold one. */
export async function join(d: Device, link: string, name: string): Promise<{ account: string; recovery?: string }> {
  const r = await d.page.evaluate(async ({ invite, name }) => { const r = await hands.session.join({ invite, name }); return { account: r.me.account, recovery: r.recovery, key: r.key }; }, { invite: link.split('#')[1]!, name });
  if (r.key !== 'open') throw new Error(`the account key is ${r.key}`); return r;
}
/** The owner has turned Mail on for them, and nothing's moved. */
export async function allowed(s: Stack, account: string): Promise<void> { await (await s.db('mail')).prepare('INSERT INTO allowed (account, mail, at) VALUES (?1, 1, 1)').bind(account).run(); }
/** Mail as it is once the owner's has moved: the domain's theirs, what's sent to it comes straight here, and `can` have been given Mail. `others`: what the owner wants done with names nobody made. */
export async function mailed(s: Stack, owner: string, can: string[] = [], others: 'keep' | 'away' = 'away', domain = 'inflite.ai'): Promise<void> {
  const db = await s.db('mail'); await db.batch([db.prepare('INSERT INTO domains (domain, account, others, at) VALUES (?1, ?2, ?3, 1)').bind(domain, owner, others), db.prepare("INSERT INTO crossings (account, area, state, started, switched, direct, told) VALUES (?1, 'mail', 'on', 1, 2, 3, 1)").bind(owner), ...can.map((a) => db.prepare('INSERT INTO allowed (account, mail, at, by) VALUES (?1, 1, 1, ?2)').bind(a, owner))]);
}
/** What keeps somebody's passkeys in step has brought those of one page to another, on whatever device that's on. A real one counts nothing; the browser's stand-in
 *  does, and one that's counted less than it had is taken for a copy, so each is given a higher `count` to go on from. */
export async function carried(from: Device, p: Page, to: Device, q: Page, count = 100): Promise<void> {
  const a = from.keys.get(p)!, z = to.keys.get(q)!, { credentials } = await a.cdp.send('WebAuthn.getCredentials', { authenticatorId: a.id }); for (const credential of credentials) await z.cdp.send('WebAuthn.addCredential', { authenticatorId: z.id, credential: { ...credential, signCount: count } });
}
