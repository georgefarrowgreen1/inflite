// Signing in, for the app to draw. It asks for what the web's own page does (../screens/settings/recovery.tsx), and everything's done, asked and warned of by the web's own sheets.
// While anything's out of the usual (the key's locked or was never made, somebody's asking to be let in, a key they may not have kept), that page itself is read instead.
import { useEffect, useState } from 'preact/hooks';
import { Sheet, say as pass } from '@inflite/ui';
import { me, online, refresh, useRoute } from '../data.ts';
import { useCame } from '../parts/came-back.ts';
import { Ender } from '../parts/ender.tsx';
import { OldMessages } from '../parts/locked.tsx';
import { useNow } from '../parts/now.ts';
import { useUnwritten } from '../parts/unwritten.ts';
import { ChooseTrusted, MakeRecovery, useWhich } from '../parts/ways-back.tsx';
import * as session from '../session.ts';
import { older } from './bits.ts';
import { asksMore } from './here.ts'; import type { Maker, MakerProps } from './made.ts';
import { AGAIN, lost } from './page-bits.ts';
import { signingPaper, type Pressed } from './signing-paper.ts';
import { UP } from './tune-bits.ts';
import { Not, sheet, tried, usePaper, useShellSaid } from './wires.tsx';

const Page: Maker = (p) => !me.value || asksMore(p.query) ? <Not say={p.say} wait={false} /> : <All {...p} />;
export default Page;
function All({ at, say }: MakerProps) {
  const r = useRoute('access.list', {}), asks = useRoute('recover.asks', {}, { keep: false, every: 10e3 }).data?.asks, clock = useNow(), shell = useShellSaid(at), which = useWhich(), came = useCame(), unwritten = useUnwritten(), key = session.keyState.value, who = me.value!, [busy, set] = useState(false), [words, know] = useState(''), [old, isOld] = useState(false);
  useEffect(() => { let on = true; if (key === 'open') { void session.isOlderKey().then((is) => { if (on) isOld(is); }, () => {}); void session.myWords().then((w) => { if (on) know(w); }, () => {}); } return () => { on = false; }; }, [key, who.epoch]);
  const all = r.data, odd = key === 'locked' || key === 'none' || unwritten || who.has.earlier || !!came || !!asks?.length || !!all?.held?.length, off = !online.value;
  const got = all && key === 'open' && !odd ? signingPaper({ ways: all.access, which, now: clock.now, zone: clock.zone, off, busy, notes: [...shell, ...older(r, online.value, clock)], key: !!who.epoch, renew: !!who.has.renew, older: old, words, bring: !!(who.has.oldKey || who.has.gen1) && who.has.password }) : undefined;
  const again = () => refresh((n) => n === 'access.list' || n === 'me.get' || n === 'recover.asks');
  const add = async (replaces?: string) => { if (busy) return; set(true); await tried(async () => { const { opens } = await session.addPasskey(replaces); await again(); pass(replaces ? 'Your passkey is replaced' : opens ? 'Your passkey is added' : 'Your passkey is added. It can sign you in, but it can’t open sealed notes by itself.'); }); set(false); };
  const press = (p: Pressed) => () => {
    switch (p.does) {
      case 'add': return add(); case 'replace': return add(p.id);
      case 'end': { const w = all?.access.find((x) => x.id === p.id); return w && sheet((shut) => <Ender of={w} older={all!.access.some((x) => x.id === 'gen1')} onClose={shut} />); }
      case 'recovery': return sheet((shut) => <Sheet title="A recovery key" onClose={shut}><MakeRecovery onBack={shut} onDone={() => { shut(); pass('Your recovery key is ready'); }} /></Sheet>);
      case 'trusted': return sheet((shut) => <Sheet title="Someone you trust" onClose={shut}><ChooseTrusted not={[]} onBack={shut} onDone={(name) => { shut(); pass(`${name} can help you back in`); }} /></Sheet>);
      case 'chats': return sheet((shut) => <OldMessages onClose={shut} />);
    }
  };
  usePaper(say, odd ? null : got ? got.paper : r.error && !r.waiting ? off ? null : lost('Your keys', r.error, online.value, { up: UP }) : undefined, { [AGAIN]: () => r.refresh(), ...Object.fromEntries(Object.entries(got?.does ?? {}).map(([k, p]) => [k, press(p)])) }); return null;
}
