// People who chose this person and are locked out: what to do, and the two words they should have.
import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Loud, Stack, Text, say } from '@inflite/ui';
import { refresh, useRoute } from '../data.ts';
import { Trouble, useDoing } from './doing.tsx';
import { left } from './getting-in.ts';
import { useNow } from './now.ts';
import type { asksForHelp } from '../session.ts';

type Ask = Awaited<ReturnType<typeof asksForHelp>>[number];
/** Nothing at all when nobody's asking. Asks again now and then, since someone may be on the phone waiting. */
export function HelpAsked() {
  const { data } = useRoute('recover.asks', {}, { keep: false, every: 10e3 }), ids = data?.asks.map((a) => a.id).join() ?? '', [asks, set] = useState<Ask[]>([]);
  // (the words are worked out on this device, from what the one asking sent: InFlite's own word for them isn't taken)
  useEffect(() => { let on = true; if (!ids) set([]); else void import('../session.ts').then((s) => s.asksForHelp()).then((x) => { if (on) set(x); }, () => {}); return () => { on = false; }; }, [ids]);
  return <>{asks.map((a) => <One key={a.id} of={a} />)}</>;
}
function One({ of: a }: { of: Ask }) {
  const doing = useDoing(), { now } = useNow();
  const answer = async (yes: boolean) => { const r = await doing.run(async () => { const s = await import('../session.ts'); if (yes) await s.openKey(); await s.helpThem(a, yes); }); if (!r.ok) return; await refresh((n) => n === 'recover.asks'); say(yes ? `${a.name} can get back in now` : 'They haven’t been let in'); };
  return <Card title={`Someone says they’re ${a.name}, and is locked out`} actions={<><Button kind="go" disabled={!!doing.busy} onClick={() => { void answer(true); }}>They said both words</Button><Button disabled={!!doing.busy} onClick={() => { void answer(false); }}>It isn’t them</Button></>}><Stack gap={3}><Text size={2}>{`Call ${a.name} on a number you know, or see them. Ask for their two words. Don’t say them first. They have ${left(a.expires, now)}.`}</Text><Loud label="They should say">{a.words}</Loud><Trouble of={doing.error} /></Stack></Card>;
}
