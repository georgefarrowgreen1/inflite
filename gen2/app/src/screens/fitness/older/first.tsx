// The first generation's Fitness and Astra, as they are, in a page of their own inside this one (tools/gen1-frame/host.js
// says why, and how the two talk). Nothing of theirs is fetched until one of these is opened.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Banner, Button, Empty, Menu, PageFrame, Stack, Title, Waiting, type MenuItem } from '@inflite/ui';
import { me, online, refresh } from '../../../data.ts'; import { back, go, useTitle } from '../../../router.ts';
import { Me } from '../../../parts/me.tsx'; import { fromHash, toHash } from '../week.ts';

type Said = { t: 'hello' | 'on' | 'shut' } | { t: 'off'; why: 'unlinked' | 'down' | 'broke' } | { t: 'head'; title: string; line: string; acts: string[] } | { t: 'at'; hash: string } | { t: 'out'; to: string };
type Off = Extract<Said, { t: 'off' }>['why'];
const dark = () => document.documentElement.dataset.theme === 'dark' || document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches;
const WHY: Record<Off, (what: string) => [string, string]> = {
  unlinked: (what) => [`${what} isn’t linked yet`, 'It’s part of the older InFlite. Sign in with that account once, and everything you have there opens here. Your week, routes and progress don’t need it.'],
  down: (what) => [`${what} can’t be reached`, 'The older InFlite isn’t answering. Your week, routes and progress are still here. Try again in a minute.'],
  broke: (what) => [`${what} didn’t open`, 'Part of it couldn’t be loaded. Try again, and if it keeps happening, your week, routes and progress are still here.'],
};
export function First({ rest, sections }: { rest: string; sections: MenuItem[] }) {
  const astra = rest === 'astra', name = astra ? 'Astra' : 'All of Fitness', [state, set] = useState<'wait' | 'on' | Off>('wait'), [head, setHead] = useState({ title: name, line: '', acts: [] as string[] }), [turn, setTurn] = useState(0), first = useRef(toHash(rest)).current, at = useRef(first), post = useRef<(m: object) => void>(() => {}), linked = me.value?.has.gen1;
  useTitle(astra ? 'Astra' : head.title); const why: Off | null = state !== 'on' && !online.value ? 'down' : linked === false ? 'unlinked' : state === 'wait' || state === 'on' ? null : state;
  // (the address follows it, without this screen being drawn again; and it follows the address when that's what changed)
  useEffect(() => { const hash = toHash(rest); if (!astra && hash !== at.current) { at.current = hash; post.current({ t: 'go', hash }); } }, [rest]);
  const inner = (el: HTMLIFrameElement) => {
    post.current = (m) => el.contentWindow?.postMessage(m, location.origin); const theme = () => post.current({ t: 'theme', dark: dark() }), late = setTimeout(() => set((s) => s === 'wait' ? 'broke' : s), 45e3);
    // (its page came, but nothing in it has said a word: what it's made of didn't)
    let met = false, begun = false, quiet: ReturnType<typeof setTimeout> | undefined; const loaded = () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!met) set((s) => s === 'wait' ? 'broke' : s); }, 3000); }; el.addEventListener('load', loaded);
    // (it opens at the address this was first drawn with, and hears of no other until it's on. One they've gone to since is where it's sent then)
    const hear = (e: MessageEvent<Said>) => {
      if (e.source !== el.contentWindow || e.origin !== location.origin || !e.data) return; const m = e.data; met = true;
      if (m.t === 'hello') theme(); else if (m.t === 'on') { clearTimeout(late); set('on'); begun = true; if (astra) el.focus(); else if (at.current !== first) post.current({ t: 'go', hash: at.current }); } else if (m.t === 'off') { clearTimeout(late); set(m.why); } else if (m.t === 'head') setHead({ title: m.title || name, line: m.line, acts: m.acts });
      else if (m.t === 'at') { if (!begun && at.current !== first) return; at.current = m.hash || '#today'; history.replaceState(history.state, '', fromHash(m.hash)); } else if (m.t === 'out') go(m.to); else if (m.t === 'shut') back();
    };
    const seen = new MutationObserver(theme), sun = matchMedia('(prefers-color-scheme: dark)'); seen.observe(document.documentElement, { attributeFilter: ['data-theme'] }); sun.addEventListener('change', theme); addEventListener('message', hear);
    // (what was recorded or moved in there is in the week here once it's been read)
    return () => { clearTimeout(late); clearTimeout(quiet); el.removeEventListener('load', loaded); seen.disconnect(); sun.removeEventListener('change', theme); removeEventListener('message', hear); refresh((n) => /^(fitness|day)\./.test(n)); };
  };
  const title = <Title title={state === 'on' ? head.title : name} detail={state === 'on' ? head.line || undefined : undefined} sections={sections} end={<>{state === 'on' && head.acts.length > 0 && <Menu label="More in Fitness" items={head.acts.map((label, n) => ({ label, onPick: () => post.current({ t: 'act', n }) }))} />}<Me /></>} />;
  if (why) { const [t, say] = WHY[why](astra ? 'Astra' : 'The rest of Fitness'); return <Stack gap={4}>{title}<Empty title={online.value ? t : `${astra ? 'Astra' : 'The rest of Fitness'} needs a connection`} action={why === 'unlinked' ? <Button href="/settings/connections">Connections</Button> : <Button onClick={() => { set('wait'); setTurn(turn + 1); }}>Try again</Button>}>{online.value ? say : 'It isn’t kept on this device. Your week is, as InFlite knew it last.'}</Empty></Stack>; }
  return <Stack gap={3}>{!(astra && state === 'on') && title}{state === 'on' && !online.value && <Banner>You’re offline. What’s on the screen is from before.</Banner>}{state === 'wait' && <Waiting lines={4} label={`Opening ${name}`} />}
    <PageFrame key={turn} src={`/frame/fitness${astra ? '?astra' : ''}${astra ? '' : first}`} title={astra ? 'Astra' : 'Fitness'} shown={state === 'on'} whole={astra && state === 'on'} inner={inner} /></Stack>;
}
