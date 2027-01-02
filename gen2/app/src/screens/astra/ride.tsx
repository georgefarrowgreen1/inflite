// Riding in Astra, and with `is` garage the garage, with nothing round it. It opens the engine from files.ts.
import { useEffect, useState } from 'preact/hooks';
import { Button, Door, Empty, Line, Progress, Stack, Title } from '@inflite/ui';
import { afresh, failed, me } from '../../data.ts';
import type { ScreenProps } from '../../router.ts';
import { files } from './files.ts';
import { CantOpen, leave, open, openFor, wantOf, type Told } from './host.ts';
import { opening } from './opening.ts';

/** How long nothing may come before it's said. */
const LATE = 20_000, mb = (n: number) => (n / 1e6).toFixed(1);
export default function Ride({ params, query }: ScreenProps) {
  const garage = params.is === 'garage', who = me.value?.account, [told, tell] = useState<Told | null>(null), [wrong, fail] = useState<CantOpen | Error | null>(null), [late, slow] = useState(false), [n, again] = useState(0), up = openFor.value === who;
  useEffect(() => {
    // (the sign-in ran out, and they're back: the ride's been going all along)
    if (!who || openFor.peek() === who) return; const stop = new AbortController(); tell(null); fail(null); slow(false);
    void open(wantOf(query, garage), who, (t) => { if (!stop.signal.aborted) tell(t); }, stop.signal).catch((e: unknown) => { if (!stop.signal.aborted) fail(e instanceof CantOpen ? e : (e as { code?: string }).code === 'engine' || (e as { code?: string }).code === 'gone' ? e as Error : failed(e)); });
    return () => stop.abort(new Error('they’ve gone'));
  }, [who, n]);
  useEffect(() => { if (up || wrong) return; slow(false); const t = setTimeout(() => slow(true), LATE); return () => clearTimeout(t); }, [told, wrong, up, n]);
  useEffect(() => { opening.value = up ? null : { garage, told, wrong, late, again: () => again((x) => x + 1) }; }, [up, garage, told, wrong, late]); useEffect(() => () => { opening.value = null; }, []);
  if (up) return null; const retry = () => again(n + 1), is = wrong instanceof CantOpen ? wrong.why : null, top = <Title title={garage ? 'Your garage' : 'Astra'} />, back = <Button kind="plain" onClick={leave}>{is === 'elsewhere' ? 'Go back' : 'Back'}</Button>;
  if (wrong) return <Stack>{top}<Empty title={is === 'away' ? 'Astra isn’t on this device yet' : is ? wrong.message : garage ? 'Couldn’t open your garage' : 'Couldn’t open Astra'} action={<Line gap={2}>{is === 'updated' ? <Button kind="go" onClick={() => void afresh()}>Open it again</Button> : is === 'elsewhere' || is === 'other' ? null : <Button kind="go" onClick={retry}>Try again</Button>}{back}</Line>}>{is === 'away' ? 'Open it once with a connection, and it’ll work without one after that.' : is === 'updated' ? 'This page has the one before.' : is === 'elsewhere' ? 'Finish it or close it there, then come back to this one.' : is ? undefined : wrong.message}</Empty></Stack>;
  const getting = told?.is === 'getting' ? told : null, label = !told || getting ? 'Getting Astra ready' : garage ? 'Opening your garage' : 'Building the road';
  return <Stack>{top}<Door src={files?.coast} title={late ? 'This is taking a while' : garage ? 'Your rider and your bike' : 'Ready in a moment'} detail={late ? `${told?.is === 'building' ? '' : 'Your connection may be slow. '}Nothing’s lost if you try again.` : undefined} actions={late ? <><Button kind="go" onClick={retry}>Try again</Button><Button onClick={leave}>Back</Button></> : <Button onClick={leave}>Cancel</Button>} />
    <Progress label={label} value={getting?.share} said={getting ? getting.of ? `${mb(getting.got)} of ${mb(getting.of)} MB` : `${mb(getting.got)} MB` : undefined} /></Stack>;
}
