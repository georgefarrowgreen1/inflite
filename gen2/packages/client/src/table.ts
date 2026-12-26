// The list of routes the browser carries, which is a good part of the first load, written so that nothing's said twice. A line is a service and its
// routes, in the contract's order, each a name and an address:  core|items.list items .get /: .make +/ .change ~/:
//   a name that starts with "." begins as the one before does
//   an address: how it's asked (nothing for GET), "*" when it needs no sign-in, "<" or ">" for bytes in or out, and the path after /v2/. There, one that starts
//   with "/" begins as the one before does, ":" is {id} and ":code" is {code}, and a "." at the end is the rest of the route's own name
import type { Service } from '@inflite/contract';
export interface Fact { method: string; path: string; service: Service; open: boolean; raw?: 'in' | 'out' }
const ASKED: Record<string, string> = { '': 'GET', '+': 'POST', '=': 'PUT', '~': 'PATCH', '-': 'DELETE' };

export function unpacked(table: string): Map<string, Fact> {
  const all = new Map<string, Fact>();
  for (const line of table.split('\n')) {
    const [service, rest] = line.split('|') as [Service, string]; let head = '', first = '';
    for (const [, called, how, open, bytes, at] of rest.matchAll(/(\S+) ([+=~-]?)(\*?)([<>]?)(\S*)/g)) {
      const name = called![0] === '.' ? head + (called === '.' ? '' : called) : called!; head = name.split('.')[0]!;
      let path = at!.replace(/\.$/, `/${name.slice(head.length + 1).replaceAll('.', '/')}`); if (path[0] === '/') path = first + (path === '/' ? '' : path); first = path.split('/')[0]!;
      all.set(name, { method: ASKED[how!]!, path: `/v2/${path.replace(/:(\w*)/g, (_, k: string) => `{${k || 'id'}}`)}`, service, open: !!open, raw: bytes ? bytes === '<' ? 'in' : 'out' : undefined });
    }
  } return all;
}
/** Only as the app's built (facts.ts). It's read back there and then, so what can't be written this way stops the build. */
export function packed(routes: [name: string, fact: Fact][]): string {
  const table = [...new Set(routes.map(([, f]) => f.service))].map((service) => {
    let last = '', first = ''; return `${service}|${routes.filter(([, f]) => f.service === service).map(([name, f]) => {
      const head = name.split('.')[0]!, rest = name.slice(head.length), path = f.path.slice(4).replace(/\{(\w+)\}/g, (_, k: string) => k === 'id' ? ':' : `:${k}`), begins = path.split('/')[0]!, tail = rest.replaceAll('.', '/');
      let at = begins === first ? path.slice(begins.length) || '/' : path; if (tail && at.endsWith(tail)) at = `${at.slice(0, -tail.length)}.`;
      const said = `${head === last ? rest || '.' : name} ${Object.keys(ASKED).find((k) => ASKED[k] === f.method)}${f.open ? '*' : ''}${f.raw ? f.raw === 'in' ? '<' : '>' : ''}${at}`; last = head; first = begins; return said;
    }).join(' ')}`;
  }).join('\n'), back = unpacked(table);
  for (const [name, f] of routes) if (JSON.stringify(back.get(name)) !== JSON.stringify({ method: f.method, path: f.path, service: f.service, open: f.open, raw: f.raw })) throw new Error(`${name}, at ${f.path}, can’t be written in packages/client/src/table.ts.`);
  return table;
}
