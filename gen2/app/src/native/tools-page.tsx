// Their own tools, for the app to draw: tokens and webhooks. Making one, and what's shown once of it, are the web's own sheets (../screens/settings/tools.tsx).
import { useRoute } from '../data.ts';
import { Ender } from '../parts/ender.tsx';
import { useNow } from '../parts/now.ts';
import { HOOK, MakeHook, MakeToken, RemoveHook, hostOf } from '../screens/settings/tools.tsx';
import { toolsPaper } from './data-paper.ts';
import type { MakerProps } from './made.ts';
import { away, FIRST, notGuest, settledAs, useOver, coming } from './settled.tsx';
import { sheet, usePaper } from './wires.tsx';

function Page({ at, say }: MakerProps) {
  const access = useRoute('access.list', {}), hooks = useRoute('hooks.list', {}), clock = useNow(), tokens = access.data?.access.filter((w) => w.kind === 'token') ?? null, all = hooks.data?.hooks ?? null, said = (r: { data?: unknown; error: { code: string; message: string } | null; waiting: boolean }, what: string) => !r.data && r.error && !r.waiting && r.error.code !== 'offline' ? [`${what} couldn’t be read. ${r.error.message}`] : [];
  usePaper(say, coming(access) || coming(hooks) ? undefined : toolsPaper({ ...useOver(at), ...clock, tokens, hooks: all && all.map((h) => ({ id: h.id, host: hostOf(h.url), says: HOOK[h.state], last: h.last, on: h.state === 'on' })), lost: [...said(access, 'Your tokens'), ...said(hooks, 'Your webhooks')] }),
    { ...FIRST, token: () => sheet((shut) => <MakeToken onClose={shut} />), hook: () => sheet((shut) => <MakeHook onClose={shut} />), api: () => away('/v2/openapi.json'),
      ...Object.fromEntries((tokens ?? []).map((w) => [`end:${w.id}`, () => sheet((shut) => <Ender of={w} onClose={shut} />)])), ...Object.fromEntries((all ?? []).map((h) => [`unhook:${h.id}`, () => sheet((shut) => <RemoveHook of={{ id: h.id, host: hostOf(h.url) }} onClose={shut} />)])) });
  return null;
}
export default settledAs(Page, notGuest);
