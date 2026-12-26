// A route to a bike computer, or anything else that reads one: a file made here, given to the device's own Share where it has one that takes
// such a file, and saved where it hasn't. Nothing goes anywhere until they press.
import { useEffect, useState } from 'preact/hooks';
import { Button, Choice, Label, Progress, Sheet, Stack, Text, say } from '@inflite/ui';
import type { Kind } from '@inflite/fit/route/files.ts'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { failed, load } from '../../../data.ts';
import { usePace } from './shown.tsx';

type To = 'garmin' | 'wahoo' | 'other';
/** Whether this device's own Share takes such a file: a phone's often does, and a computer's hardly ever. */
const shares = (f: File) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
const APP = { garmin: ['Choose Garmin Connect. It puts it on your Garmin the next time they sync.', 'Garmin'], wahoo: ['Choose the Wahoo app. It puts it on your computer the next time they sync.', 'Wahoo'] } as const;
export function SendRoute({ way, onClose }: { way: RouteWay; onClose: () => void }) {
  const [to, set] = useState<To>('garmin'), [as, setAs] = useState<Kind>('gpx'), pace = usePace(), kind = to === 'other' ? as : 'fit', [ready, make] = useState<{ file: File; give(): Promise<'shared' | 'saved' | 'stopped'> } | null>(null), [error, fail] = useState(''), [tries, again] = useState(0), [refused, refuse] = useState(false);
  // (made before it's asked for: a browser shares only straight from a press)
  useEffect(() => {
    let on = true; make(null); fail(''); void (async () => { const [{ fileOf }, { giveAway }] = await Promise.all([load(() => import('@inflite/fit/route/files.ts')), load(() => import('../../../parts/fit/picture.ts'))]), f = fileOf(way, kind, pace), file = new File([f.bytes], f.name, { type: f.type }); if (on) make({ file, give: () => giveAway(file, way.title) }); })().catch((e: unknown) => { if (on) fail(failed(e).message); }); return () => { on = false; };
  }, [way, kind, pace?.road, pace?.offroad, tries]);
  // (some say they'll share a file and then won't, as Chrome does on Android with these: it's saved then, so what to do with one that's saved is said)
  const share = !!ready && !refused && shares(ready.file), give = async () => { if (!ready) return; try { const how = await ready.give(); if (how === 'stopped') return; say(how === 'shared' ? `“${way.title}” is on its way` : `${ready.file.name} is in your downloads`); if (how === 'shared') onClose(); else refuse(true); } catch (e) { say(failed(e).message); } };
  return <Sheet title="Send to a bike computer" onClose={onClose} footer={<Button kind="go" glyph={share ? 'share' : undefined} disabled={!ready} onClick={() => { void give(); }}>{share ? 'Share the file' : 'Download the file'}</Button>}><Stack>
    <Choice label="What it’s for" value={to} onChange={set} options={[{ value: 'garmin', label: 'Garmin' }, { value: 'wahoo', label: 'Wahoo' }, { value: 'other', label: 'Another' }]} />
    {to === 'other' && <><Choice label="Which sort of file" value={as} onChange={setAs} options={[{ value: 'fit', label: 'FIT' }, { value: 'gpx', label: 'GPX' }, { value: 'tcx', label: 'TCX' }]} /><Text>Most things read GPX. FIT and TCX also carry turns and stops.</Text></>}
    {!ready ? !error && <Progress label="Making the file" /> : to === 'other' ? null : share ? <Text>{APP[to][0]}</Text> : to === 'garmin' ? <Ways all={[['With a cable', 'Plug your Garmin into a computer and put the file in its folder called GARMIN, then NewFiles.'], ['Without one', 'On Garmin Connect’s website, open Courses and import the file. Then send it to your device from there.']]} /> : <Ways all={[['With your phone', 'Send the file to your phone and open it with the Wahoo app. It puts it on your computer the next time they sync.']]} />}
    {!way.turns?.length && kind !== 'gpx' && <Text size={2} tone="mut">This route has a line to follow and no turns, so it won’t be told to you turn by turn unless your computer works them out.</Text>}{error && <><Text tone="bad" live>{error}</Text><div><Button onClick={() => again(tries + 1)}>Try again</Button></div></>}</Stack></Sheet>;
}
const Ways = ({ all }: { all: [string, string][] }) => <>{all.map(([name, how]) => <div key={name}><Label>{name}</Label><Text>{how}</Text></div>)}</>;
