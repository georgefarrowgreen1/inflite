// Ready: how ready they are, what that's made of, and two weeks of nights beside what's usual for them. The score and each of its parts are the server's, with their words: nothing's worked out again here. Pure.
import { minutesShort } from '@inflite/ui/more/written.ts';
import { addDays, count, dateName, daysFrom, weekdayName } from '../parts/words.ts';
import { list, quietly } from './bits.ts';
import { changesOf, sayOf, titleOf } from './fits-all.ts';
import type { FitsAsk, FitsMade, FitsPress } from './fits-paper.ts';
import { aloud, shorter } from './fits-week.ts';
import { NIGHTS, dotsOf } from './heart-paper.ts';
import { acts } from './page-bits.ts';
import type { Part } from './paper.ts';
import type { FitsReady } from './parts-fits.ts';

type Night = NonNullable<FitsReady['nights']>[number]; const LABELS = { sleep: 'Sleep', body: 'Body', legs: 'Legs' } as const;
/** What the score's made of, where the server has it apart and it comes to what the score is. */
function madeOf(o: FitsAsk): FitsReady['made'] {
  const r = o.a.f.today.ready, all = r?.parts, items = (['sleep', 'body', 'legs'] as const).flatMap((id) => { const p = all?.find((x) => x.what === id); return p ? [{ id, label: LABELS[id], got: p.got, of: p.of, value: `${p.got} of ${p.of}`, text: p.say }] : []; });
  return r && items.length === 3 && items.reduce((n, x) => n + x.got, 0) === r.score && items.every((x) => x.got >= 0 && x.got <= x.of && x.text) ? { title: `What made ${r.score}`, items } : undefined;
}
/** The two weeks of one thing, and which night its figure's of where that isn't last night. What's usual takes a week of them to say. */
function nightOf(o: FitsAsk, id: Night['id'], what: 'minutes' | 'rest' | 'hrv', label: string): Night[] {
  const { a, nights } = o, sleep = a.f.today.why.find((w) => w.what === 'sleep'), usual = what === 'minutes' ? nights?.usual.minutes ?? (sleep && [sleep.low, sleep.high] as [number, number]) : nights?.usual[what], from = addDays(a.today, 1 - NIGHTS), its = nights && { ...nights, nights: nights.nights.filter((n) => n.day >= from && n.day <= a.today) };
  const dots = dotsOf(id, what, label, { nights: its, today: a.today }, usual, 1)[0]; if (!dots || !its) return []; const known = its.nights.filter((n) => typeof n[what] === 'number'), last = known.reduce((x, n) => n.day > x.day ? n : x), was = addDays(last.day, -1), away = daysFrom(last.day, a.today), v = Math.round(last[what]!);
  const when = !away ? undefined : away < 6 ? `${weekdayName(was)} night` : `The night of ${dateName(was, a.today)}`, band = usual && known.length >= 7 && dots.low !== undefined && dots.high !== undefined && dots.low < dots.high ? { band: [dots.low, dots.high] as [number, number] } : {}, on = when ? away < 6 ? ` on ${when}` : `, ${when.charAt(0).toLowerCase()}${when.slice(1)}` : what === 'minutes' ? ' last night' : '';
  const says = [`${what === 'minutes' ? aloud(v, true) : what === 'rest' ? `${count(v, 'beat')} a minute` : count(v, 'millisecond')}${on}`, 'band' in band && (what === 'minutes' ? `You usually sleep ${minutesShort(usual![0])} to ${minutesShort(usual![1])}` : `Usually ${Math.round(usual![0])} to ${Math.round(usual![1])}`)].filter(Boolean).join('. ');
  return [{ id, label, value: dots.value ?? String(v), ...(when ? { when } : {}), dots: dots.items.map((x) => x.part), ...band, says, href: '/fitness/heart' }];
}
export function readyPageOf(o: FitsAsk): FitsMade {
  const { a, day } = o, { ready, night, check } = a.f.today, title = titleOf(o), base = { id: 'ready', k: 'fitsReady' as const, label: 'Ready' }, does: Record<string, FitsPress> = {}, say = changesOf(day).some((x) => x.id === 'say') ? undefined : sayOf(day);
  // (the same row as All's, pressed by names of its own)
  const off = day.off.flatMap((p): Part[] => p.k !== 'list' ? [] : [{ ...p, id: 'off:ready', rows: p.rows.map((r) => ({ ...r, id: `${r.id}:ready`, ...(r.acts ? { acts: r.acts.map((x) => { const is = day.does[x.id]; if (is) does[`${x.id}:ready`] = is; return { ...x, id: `${x.id}:ready` }; }) } : {}) })) }]), asked = day.asks ? day.are : [];
  // (what InFlite last knew is of another day, so there's nothing it can say of this one yet)
  if (!a.fresh) return { does, part: { ...base, says: 'Ready, not here yet', waits: true, ...(off.length ? { now: off } : {}) } };
  const all = ([['asleep', 'minutes', 'Asleep'], ['rest', 'rest', 'Resting heart'], ['hrv', 'hrv', 'HRV']] as const).flatMap(([id, what, label]) => nightOf(o, id, what, label));
  if (!ready) { const say = !asked.length && day.tells ? { id: 'say:ready', label: 'Say how you feel' } : undefined; if (say) does['say:ready'] = 'ask'; const now = [...off, ...asked.filter((p) => p.id !== 'ask'), ...(a.online ? [] : quietly('ask:off', asked.length ? 'Saving it needs a connection.' : undefined))]; return { does, part: { ...base, says: 'Ready, not known yet', none: say || asked.length ? { title: 'How are you today?', text: 'Say how you are, and InFlite can say how ready you are.', ...(say ? { acts: [say] } : {}) } : a.online ? { title: 'Not enough to go on yet', text: 'It’s here once there’s a little more to go by.' } : { title: 'Not known yet', text: 'Saying how you are needs a connection.' }, ...(now.length ? { now } : {}) } }; }
  const made = madeOf(o), text = night || check ? shorter(ready.say) : 'Going by your training alone.', on = { sleep: 'asleep', rest: 'rest', hrv: 'hrv' } as Record<string, string>;
  // (why, where it can't be come apart: what's drawn under it already isn't said again, but for what's out of the ordinary)
  const why = made ? [] : day.why.filter((r) => r.tone === 'late' || !all.some((x) => x.id === on[r.id.slice(4)])), parts = [...list('why', why, { title: 'Why' }), ...(all.length ? [] : o.nights ? list('nights', [{ id: 'nights', title: 'Connect a watch', detail: 'And your nights are here too.', glyph: 'link', href: '/fitness/sources' }]) : quietly('nights', !a.online ? 'Your nights need a connection the first time.' : o.nightsLost && 'Your nights couldn’t be opened.')), ...acts('ready:say', [say])], now = [...off, ...asked];
  return { does, part: { ...base, says: `Ready, ${ready.score} out of 100`, got: { title, ...(text ? { text } : {}), score: { value: String(ready.score), at: Math.round(ready.score) / 100, says: `${ready.score} out of 100. ${title}` }, ...(made ? { made } : {}), ...(all.length ? { nights: all } : {}) }, ...(now.length ? { now } : {}), ...(parts.length ? { parts } : {}) } };
}
