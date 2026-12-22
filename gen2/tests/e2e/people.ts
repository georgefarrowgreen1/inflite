// People at their own devices: a browser of their own, with a passkey in it that can open an account key.
import type { Browser, BrowserContext, CDPSession, Page } from 'playwright';
import type { Stack } from './stack.ts'; import type {} from './hands.ts';

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } as const, WIDE = { viewport: { width: 1280, height: 800 } } as const;
/** SHOTS_SCALE=2 makes every photograph twice as sharp. */
const SCALE = Number(process.env.SHOTS_SCALE) || undefined;
/** `prf`: whether its passkeys can hold a key. */
export interface Device { context: BrowserContext; page: Page; errors: string[]; tab(path?: string): Promise<Page>; passkeys(page: Page, prf?: boolean): Promise<{ cdp: CDPSession; id: string }>; close(): Promise<void> }
export async function device(b: Browser, s: Stack, o: { prf?: boolean; path?: string } & Parameters<Browser['newContext']>[0] = {}): Promise<Device> {
  const { prf = true, path = '/', ...rest } = o, context = await b.newContext({ ...WIDE, deviceScaleFactor: SCALE, locale: 'en-GB', timezoneId: 'Europe/London', ...rest, baseURL: s.url }), errors: string[] = [];
  const passkeys = async (page: Page, can = prf) => {
    const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable'); const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: can } }); return { cdp, id: authenticatorId };
  };
  const tab = async (at = path) => {
    const page = await context.newPage(); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket connection/.test(m.text())) errors.push(m.text()); });
    await passkeys(page); await page.goto(at); await page.waitForFunction(() => !!globalThis.hands && hands.data.state.value !== 'opening'); return page;
  };
  return { context, page: await tab(), errors, tab, passkeys, close: () => context.close() };
}
/** Joins by a link, and gives the recovery key if this device's passkey can't hold one. */
export async function join(d: Device, link: string, name: string): Promise<{ account: string; recovery?: string }> {
  const r = await d.page.evaluate(async ({ invite, name }) => { const r = await hands.session.join({ invite, name }); return { account: r.me.account, recovery: r.recovery, key: r.key }; }, { invite: link.split('#')[1]!, name });
  if (r.key !== 'open') throw new Error(`the account key is ${r.key}`); return r;
}
