// The plan a link leads to, what else the same app has waiting, and one yes for several. Pure but for what it's given to do, and for what's locked on this iPhone.
import { sifted } from '@inflite/client';
import type { AnswerOf } from '@inflite/contract';
import type { Plan } from './records.ts';
import { isVote } from './votes.ts';

/** The plan with that id, or the one that was made in its place: a plan never changes, so what an old link leads to is what it has become, to be read again. */
export const planAt = (plans: readonly Plan[], id: string): Plan | undefined => plans.find((p) => p.id === id && p.state !== 'dismissed') ?? plans.find((p) => p.was?.includes(id)) ?? plans.find((p) => p.id === id);
/** What else that app has waiting. (Who a vote's put to is chosen on a page of its own, and never ticked beside something else.) */
export const earlier = (plans: readonly Plan[], p: Plan): Plan[] => p.from ? plans.filter((x) => x.id !== p.id && x.state === 'proposed' && x.from?.id === p.from!.id && !isVote(x)) : [];

/** What came of one of them. `wrong`: what couldn't be done, and why. */
export interface Came { id: string; /** as it was when it was said yes to */ of: Plan; from?: string; plan?: Plan; yeses?: number; /** it's the first that could have been said yes to in the chat */ chat?: true; wrong: string[] }
/** Approves each with what's ticked in it, one after another. One that can't be done stops none of the rest, and one with nothing ticked goes on waiting. */
export async function approveAll(of: readonly Plan[], ticked: (p: Plan, step: string) => boolean, one: (id: string, steps?: string[], mark?: string) => Promise<{ plan: Plan; yeses?: number; chat?: true }>, why = (e: unknown) => (e as Error).message): Promise<Came[]> {
  const out: Came[] = [];
  for (const p of of) {
    const steps = p.steps.map((s) => s.id).filter((s) => ticked(p, s)), from = p.from ? { from: p.from.id } : {}; if (!steps.length) continue;
    try { const { plan, yeses, chat } = await one(p.id, steps.length < p.steps.length ? steps : undefined, p.mark); out.push({ id: p.id, of: p, ...from, plan, ...(yeses ? { yeses } : {}), ...(chat ? { chat } : {}), wrong: plan.results.filter((r) => !r.ok).map((r) => `${p.steps.find((s) => s.id === r.step)?.say ?? p.title} ${r.message ?? 'It couldn’t be done.'}`) }); }
    catch (e) { out.push({ id: p.id, of: p, ...from, wrong: [`${p.title}: ${why(e)}`] }); }
  }
  return out;
}
/** Those of them that may be seen now. A page has these in its own hands, so what's been locked since (packages/client/src/sift.ts) is taken out here, its name and its reason too, and it's all there again once that's open. */
export const inSight = <T extends Pick<Came, 'of'>>(came: T[]): T[] => { const left = came.filter((c) => sifted('plans.list', [c.of]).length > 0); return left.length === came.length ? came : left; };
/** The link's plan as it is now. The list has only the last few that were done, so one that's just been approved here is as that left it. */
export const standing = (plans: readonly Plan[], came: readonly Came[], id: string): Plan | undefined => planAt(plans, id) ?? came.find((x) => x.id === id || x.plan?.was?.includes(id))?.plan;
/** What else has been approved here, as each is now, or as that left it. */
export const receipts = (plans: readonly Plan[], came: readonly Came[], id: string): Plan[] => came.flatMap((x) => x.id === id || !x.plan ? [] : plans.find((p) => p.id === x.id && p.state !== 'proposed') ?? x.plan);

const THREE = 3;
/** Whether to ask, now, if it may do their own things at once: they've just said yes to a third that was all theirs alone, it asks first, and it can't read Mail. Nothing's ever the third twice, so it's asked once. */
export function mayOffer(came: readonly Omit<Came, 'of'>[], app: string, access: AnswerOf<'access.list'>['access']): boolean {
  const r = access.find((a) => a.id === app)?.reach; return !!r && r.acts === 'ask' && ![...r.scopes, ...r.more?.scopes ?? []].includes('mail:read') && came.some((x) => x.from === app && x.yeses === THREE);
}
/** Whether to ask, now, if they'd like to say yes in the chat: this was the first they could have, it still asks here first, InFlite knows whose app it is, and it can't read Mail. */
export function mayChat(came: readonly Omit<Came, 'of'>[], app: string, access: AnswerOf<'access.list'>['access']): boolean {
  const a = access.find((x) => x.id === app), r = a?.reach; return !!r && !!a.known && r.acts === 'ask' && ![...r.scopes, ...r.more?.scopes ?? []].includes('mail:read') && came.some((x) => x.from === app && x.chat);
}
