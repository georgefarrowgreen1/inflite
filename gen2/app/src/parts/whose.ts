// Whose a mail address is, so that someone has one name, one colour and one page wherever their mail turns up. The list of
// people doesn't say, but their records are on this device.
import { useEffect, useState } from 'preact/hooks';
import { items, useRoute } from '../data.ts';
import type { Listed } from './talk.ts';

export interface Whose { /** a person's id, by address */ emails: Map<string, string>; of(address: string): Listed | undefined }
export function useWhose(on = true): Whose {
  const { data } = useRoute('people.list', on ? {} : null), people = data?.people ?? [], [emails, set] = useState(new Map<string, string>());
  // (a person who's two records here is one in the list, under either's id)
  useEffect(() => {
    if (!data) return; let here = true; const ids = new Set(people.map((p) => p.id)), named = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
    void items.all((i) => i.type === 'person').then((all) => { if (here) set(new Map(all.flatMap((i) => i.type === 'person' ? i.data.emails.map((e): [string, string] => [e.toLowerCase(), ids.has(i.id) ? i.id : named.get(i.title.toLowerCase()) ?? i.id]) : []))); }); return () => { here = false; };
  }, [data]);
  return { emails, of: (address) => { const id = emails.get(address.trim().toLowerCase()); return id ? people.find((p) => p.id === id) : undefined; } };
}
