// A plan being made, or changed: the draft on this device, what it would come to, and keeping it in InFlite with a way back. The web's page of it (make-plan.tsx) and the app's own (../../native/make-plan-page.tsx) both go by this, so that what's kept is the same whichever asked.
import { useEffect, useRef, useState } from 'preact/hooks';
import { say } from '@inflite/ui';
import type { AnswerOf, FitSettings, Fitness, Race } from '@inflite/contract';
import { call, failed, kept, newId, online, refresh, type CallFailed } from '../../data.ts';
import { go } from '../../router.ts';
import { useDoing } from '../../parts/doing.tsx';
import { useNow } from '../../parts/now.ts';
import { dateName, dayAt, dayShort, weekdayName } from '../../parts/words.ts';
import { changing, elsewhere, keptDraft, lacking, newDraft, numbersOf, raceAs, raceBody, settingsOf, type PlanDraft, type Step } from './plan-draft.ts';

// (`draft:` is what's counted before signing out, and what waits for them when a sign-in runs out: packages/client/src/store.ts)
const KEPT = 'draft:plan'; export const raceId = () => `rac_${newId('key')}`; export type Preview = AnswerOf<'plan.preview'>;
/** What was begun on this device, if it still is. Undefined until that's known. */
export function useHad(today: string): PlanDraft | null | undefined {
  const [had, set] = useState<PlanDraft | null | undefined>(undefined);
  useEffect(() => { void kept.get(KEPT).then((x) => { const d = keptDraft(x, Date.now(), today); set(d); if (x && !d) void kept.set(KEPT, undefined); }, () => set(null)); }, []); return had;
}
export const leftSaid = (at: number, now: number, zone: string, today: string) => now - at < 36e5 ? 'a little while ago' : dayShort(dayAt(zone, new Date(at).toISOString()), today).replace(/^(?=[A-Z]|\d)/, 'on ');
export function useMaking({ f, races, had, again }: { f: Fitness; races: Race[]; had: PlanDraft | null; again: () => Promise<void> }) {
  const { today, zone, now } = useNow(), [id, another] = useState(raceId), anew = () => newDraft(f, races, { today, now: Date.now(), id }), /* (until something's answered it goes by what InFlite says, which may still be on its way) */ [begun, put] = useState(had), mine = begun ?? anew(), lacks = mine.on === 'see' && lacking(mine, today), d = lacks ? { ...mine, on: lacks } : mine, [old, seen] = useState(!!had), [tried, trying] = useState(false), doing = useDoing(), done = useRef(false), raced = useRef<{ id: string; had: Race | undefined; revision: number } | null>(null), gave = useRef<{ numbers: string[]; clear: boolean }>({ numbers: [], clear: false });
  const hold = (x: PlanDraft | null) => { void kept.set(KEPT, x ?? undefined); }, set = (p: Partial<PlanDraft>) => { const x = { ...d, ...p, at: Date.now() }; put(x); hold(x); }, to = (on: Step, p: Partial<PlanDraft> = {}) => { trying(false); seen(false); doing.clear(); set({ ...p, on, been: d.been || on === 'see' }); };
  const change = changing(f.settings, today), clash = !done.current && elsewhere(d, f.settings), afresh = () => { hold(null); put(null); another(raceId()); seen(false); trying(false); };
  const race = async (x: PlanDraft) => { const r = raceBody(x, races, zone); if (!r) return; const { race: is } = await call('races.set', { params: { id: r.id }, body: r.body }); raced.current = { id: r.id, had: raced.current?.id === r.id ? raced.current.had : races.find((o) => o.id === r.id), revision: is.revision }; };
  /** All of it as it was: their numbers, the plan, and the race it's for. Each is the same done twice, so one that's stopped half way can be pressed again. A first plan leaves nothing: what it put today goes too, unless today had something already. */
  const undo = async () => {
    const { settings: s } = f, r = raced.current, gone = (...codes: string[]) => (e: unknown) => { if (!codes.includes(failed(e).code)) throw e; };
    // (a number they've changed again since stays as they've put it)
    for (const id of gave.current.numbers) await call('journal.undo', { params: { id } }).catch(gone('cannot', 'already_done', 'not_found'));
    const { version } = await call('fitness.get', {}); await call('fitness.set', { body: { version, settings: { plan: s.plan, days: s.days, level: s.level, aim: s.aim, mode: s.mode, run: s.run, swim: s.swim }, ...(gave.current.clear ? { clear: true } : {}) } });
    if (r) await (r.had ? call('races.set', { params: { id: r.id }, body: raceAs(r.had, r.revision) }).then(({ race }) => { r.revision = race.revision; }) : call('races.remove', { params: { id: r.id } }).catch(gone('not_found')));
    void refresh((_, service) => service === 'core'); say(change ? 'Your plan is as it was' : 'Your plan’s been taken out');
  };
  const save = async () => {
    const got = await doing.run(async () => {
      // (looked at before anything's kept: if their plan is another by now they're asked first. Anything else of theirs may have changed)
      let at = await call('fitness.get', {}); if (elsewhere(d, at.settings)) return false; gave.current.clear = !change && !at.today.session;
      for (const { what, value } of numbersOf(d)) { const { journal } = await call('fitness.number.set', { params: { what, day: today }, body: { value } }); if (journal) gave.current.numbers.push(journal); }
      // (a race that has been taken out since goes in again as another, which its old id can't be)
      await race(d).catch((e: unknown) => { if (failed(e).code !== 'not_found') throw e; const x = { ...d, race: { ...d.race, id: raceId() } }; put(x); hold(x); return race(x); });
      const settings = settingsOf(d, today), keep = () => call('fitness.set', { body: { version: at.version, settings } }); try { await keep(); } catch (e) { if (failed(e).code !== 'changed_elsewhere') throw e; at = await call('fitness.get', {}); if (elsewhere(d, at.settings)) return false; await keep(); } return true;
    });
    if (!got.ok || !got.got) { await again(); return; } done.current = true; hold(null); void refresh((_, service) => service === 'core');
    const takeBack = () => { void undo().catch((e: unknown) => say(failed(e).message, takeBack, 'Try again')); }; say(change ? 'Your plan is changed' : d.is === 'follow' && d.follow.from > today ? `Your plan starts on ${weekdayName(d.follow.from)} ${dateName(d.follow.from, today)}` : 'Your plan is ready', takeBack); go('/fitness/plan', { replace: true });
  };
  return { today, zone, now, d, set, to, old, /** what's wrong is said from now on */ tried: tried || !!lacks, trying, doing, change, clash, afresh, save, /** their own answers, over what the plan's become since */ mine: () => { const x = anew(); set({ base: x.base, since: x.since, on: 'see', been: true }); } };
}

export interface Previewed { data: Preview | null; error: CallFailed | null; again: () => void }
/** What the plan would be, asked again when an answer changes and when there's a connection again. Null: not yet wanted. */
export function usePreview(settings: Partial<FitSettings> | null): Previewed {
  const key = settings && JSON.stringify(settings), [got, set] = useState<{ key: string; data?: Preview; error?: CallFailed } | null>(null), [n, more] = useState(0), up = online.value;
  useEffect(() => { if (!key || !up || got?.key === key && got.data) return; let on = true; set(null); void call('plan.preview', { body: { settings: JSON.parse(key) as Partial<FitSettings> } }).then((data) => { if (on) set({ key, data }); }, (e: unknown) => { if (on) set({ key, error: failed(e) }); }); return () => { on = false; }; }, [key, n, up]);
  const mine = got?.key === key ? got : null; return { data: mine?.data ?? null, error: mine?.error ?? null, again: () => { set(null); more(n + 1); } };
}
