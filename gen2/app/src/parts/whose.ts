// Whose a mail address is, so that someone has one name, one colour and one page wherever their mail turns up. The list of
// people doesn't say, but their records are on this device.
import { useEffect, useState } from 'preact/hooks';
import type { Item } from '@inflite/contract';
import { items, useRoute } from '../data.ts';
import { faceOf } from './faces.ts';
import { proved, type Listed, type MailRow } from './talk.ts';

export interface Whose { /** a person's id, by address */ emails: Map<string, string>; of(address: string): Listed | undefined; /** by who they are in Chat */ friend(id: string): Listed | undefined; /** their photo, for a letter. A face says it's them, so it's only by one that's proved, from an address in a record of your own:
 *  what someone else wrote in a space isn't proof of whose it is */ face(letter: Pick<MailRow, 'id' | 'address' | 'labels'>): string | undefined }
export function useWhose(on = true): Whose {
  const { data } = useRoute('people.list', on ? {} : null), people = data?.people ?? [], [{ emails, own }, set] = useState({ emails: new Map<string, string>(), own: new Set<string>() });
  // (a person who's two records here is one in the list, under either's id. A name that two in the list have is nobody's, and an address in
  // a record of your own is whose that says, whatever someone else wrote in a space)
  useEffect(() => {
    if (!data) return; let here = true; const ids = new Set(people.map((p) => p.id)), named = new Map<string, string>(); for (const p of people) { const n = p.name.toLowerCase(); named.set(n, named.has(n) ? '' : p.id); }
    void items.all((i) => i.type === 'person').then((found) => { const mine = (i: Item) => i.space === 'me', all = found.toSorted((a, b) => Number(mine(a)) - Number(mine(b))); if (here) set({ emails: new Map(all.flatMap((i) => i.type === 'person' ? i.data.emails.map((e): [string, string] => [e.toLowerCase(), ids.has(i.id) ? i.id : named.get(i.title.toLowerCase()) || i.id]) : [])), own: new Set(all.flatMap((i) => i.type === 'person' && mine(i) ? i.data.emails.map((e) => e.toLowerCase()) : [])) }); }); return () => { here = false; };
  }, [data]);
  const of = (address: string) => { const id = emails.get(address.trim().toLowerCase()); return id ? people.find((p) => p.id === id) : undefined; };
  return { emails, of, friend: (id) => people.find((p) => p.gen1 === id), face: (l) => proved(l) && own.has(l.address.trim().toLowerCase()) ? faceOf(of(l.address)?.account) : undefined };
}
