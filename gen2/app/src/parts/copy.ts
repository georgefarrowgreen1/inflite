// A copy of everything InFlite holds about someone, saved with their downloads. From Settings, and from the page an account that's on its way out has.
import { useState } from 'preact/hooks';
import { sifted } from '@inflite/client';
import { call, confirmThen, me, type CallFailed } from '../data.ts';
import { useDoing } from './doing.tsx';
import { dayAt, sizeName, zoneOr } from './words.ts';

/** Hands the browser a file it can save. */
export function keep(file: Blob, name: string) { const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60e3); }
/** `label` is for its button, and `said` goes in a `<Text live>` near it. */
export function useCopy(label = 'Make a copy'): { busy: boolean; label: string; said: string; error: CallFailed | null; get(): void } {
  const doing = useDoing(), [size, set] = useState(0), busy = !!doing.busy;
  const get = async () => { set(0); const r = await doing.run(async () => { /* (not while something's locked on this iPhone: said before they're asked for a passkey) */ sifted('me.export', null); const file = await (await confirmThen(() => call('me.export'))).blob(); keep(file, `inflite-${dayAt(zoneOr(me.peek()?.zone), Date.now())}.json`); return file.size; }); if (r.ok) set(r.got); };
  return { busy, label: busy ? 'Gathering it. This can take a minute' : label, said: size ? `Your copy is saved with your downloads: ${sizeName(size)}.` : '', error: doing.error, get: () => { void get(); } };
}
