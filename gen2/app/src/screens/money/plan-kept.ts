// What's chosen for looking ahead: it shows at once, and is kept on this device until InFlite has it. It goes whenever this has been loaded and there's a
// connection, whatever's on the screen: the shell looks for it wherever InFlite is opened, and it's sent before signing out. ahead.tsx shows it.
import { effect, signal } from '@preact/signals';
import { say } from '@inflite/ui';
import { call, failed, kept, lock, me, online, onFlush, refresh, same, writing, type CallFailed } from '../../data.ts'; import type { Plan } from './earn.ts';

export type Chosen = Partial<Plan>;
const NAME = 'money.plan', /** no use sending again as it is */ REFUSED = ['bad_request', 'too_big', 'cannot', 'not_allowed'], /** it may well go in a minute */ LATER = ['busy', 'slow_down', 'source_down', 'broken'];
/** What's been chosen here that InFlite hasn't got. */
export const waiting = signal<Chosen | null>(null);
/** What InFlite last said it has, until the page's own answer says it too. */
export const got = signal<Plan | null>(null);
/** Why it hasn't gone, when that isn't the connection or how busy InFlite is. */
export const trouble = signal<CallFailed | null>(null);

/** Chosen since it was last written down, and all there is when it can't be. */
let who: string | undefined, fresh: Chosen = {}, timer: ReturnType<typeof setTimeout> | undefined, going: Promise<void> | null = null, more = false;
/** All but what's still as it was in `than`. */
const less = (all: Chosen, than: Chosen): Chosen => Object.fromEntries(Object.entries(all).filter(([k, v]) => than[k as keyof Plan] !== v));
const some = (x: Chosen) => Object.keys(x).length > 0;
/** Puts what's new with what's kept, whichever tab that came from, and takes out what's `gone`, unless it's been changed since. */
const tidy = (gone: Chosen = {}) => lock('inflite:money-plan', async () => {
  const mine = who; if (!mine) return; const had = await kept.get<Chosen>(NAME).catch(() => undefined) ?? {}; if (mine !== who) return;
  const now = fresh = less(fresh, gone), all = less({ ...had, ...now }, gone); if (some(now) || some(gone)) await kept.set(NAME, some(all) ? all : undefined).then(() => { fresh = less(fresh, now); }, () => {}); if (mine !== who) return;
  const is = { ...all, ...fresh }; waiting.value = some(is) ? is : null;
});
/** A moment after the last change, as a stepper's pressed many times. */
export function choose(p: Chosen): void { fresh = { ...fresh, ...p }; waiting.value = { ...waiting.peek(), ...p }; trouble.value = null; void writing(tidy()); later(700); }
const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { timer = undefined; void sendAll(); }, ms); };
/** All of it, from one tab at a time. It's done once it's gone, or won't for now. */
export function sendAll(): Promise<void> { more = true; clearTimeout(timer); timer = undefined; return going ??= lock('inflite:money-plan-out', send).catch(() => { more = false; }).then(() => { going = null; if (more) return sendAll(); }); }
/** Asked for by hand. */
export const again = () => { trouble.value = null; void sendAll(); };
async function send(): Promise<void> {
  more = false; const mine = who;
  // (still being changed, and what's chosen in the end goes in a moment. A few times at most: where nothing more can be written down it'd never be done)
  for (let i = 0; i < 5 && !timer; i++) {
    // (another tab may have sent it since. And somebody else may be signed in by now: it isn't theirs)
    await tidy(); const now = waiting.peek(); if (!now || !online.peek() || mine !== who || !await same()) return;
    try { const is = await call('money.plan', { body: now }); if (mine !== who) return; got.value = is; trouble.value = null; await tidy(now); void refresh((n) => n === 'money.get'); }
    catch (e) {
      const f = failed(e); if (mine !== who) return; if (f.field !== 'leaving' && REFUSED.includes(f.code)) { say(`What you chose for looking ahead couldn’t be kept. ${f.message}`); await tidy(now); continue; }
      if (!['offline', 'busy', 'slow_down'].includes(f.code)) trouble.value = f; if (LATER.includes(f.code) && !timer) later((f.retry ?? 60) * 1000); return;
    }
  }
}
effect(() => { const now = me.value?.account, on = online.value; if (now !== who) { who = now; fresh = {}; clearTimeout(timer); timer = undefined; waiting.value = got.value = trouble.value = null; } if (now) void (on ? sendAll() : tidy()).catch(() => {}); });
onFlush(sendAll);
