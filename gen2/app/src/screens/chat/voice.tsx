// Recordings: hearing one, with the next after it, and making one in the box's place.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { effect, signal, type Signal } from '@preact/signals';
import { Banner, Button, Line as Across, Stack, Text, VoicePlay, VoiceRecord, playVoice, stopVoice } from '@inflite/ui';
import { fileOf, type Had, type Line, type Put } from '../../chat/index.ts';
import { CallFailed, failed, me, online } from '../../data.ts';
import { allowedIn } from '../../parts/allowed.ts';
import { useInHand } from '../../parts/in-hand.ts';
import { canRecord, plainType } from '../../parts/record.ts';
import { useNear } from './photos.tsx';

/* ---- hearing one ----
   A recording goes on while they look at another chat, so what's playing can't belong to a message that's drawn. Each is a tape, kept for this page alone, and
   which comes after which is remembered from when their chat was on the screen. */
interface Tape { id: string; line: string; at: number; url: Signal<string | null | undefined>; asking?: Promise<void>; drawn: number; /** those of the same chat */ with: Set<Tape> }
const KEPT = 24, tapes = new Map<string, Tape>(), speed = signal(1); let chat = new Set<Tape>(), /** goes up as they begin something else, so that nothing starts up over it */ begun = 0;
const letGo = (t: Tape) => { tapes.delete(t.id); if (t.url.peek()) URL.revokeObjectURL(t.url.peek()!); };
/** The one there is for a file. The tapes drawn together are one chat's: a chat's all go before another's come. */
function tapeOf(of: Line, file: Had): Tape {
  let t = tapes.get(file.id); if (!t) tapes.set(file.id, t = { id: file.id, line: of.id, at: of.at, url: signal(undefined), drawn: 0, with: new Set() });
  t.at = of.at; return t;
}
function drawn(t: Tape): () => void {
  if (![...tapes.values()].some((x) => x.drawn)) chat = t.with.size ? t.with : new Set(); t.drawn++; t.with = chat; chat.add(t); tapes.delete(t.id); tapes.set(t.id, t);
  return () => { t.drawn--; /* (put last, so that the first to go are those seen longest ago) */ if (tapes.delete(t.id)) tapes.set(t.id, t); for (const x of [...tapes.values()]) if (tapes.size > KEPT && !x.drawn) letGo(x); };
}
const opened = (t: Tape): Promise<void> => t.asking ??= (t.url.peek() ? Promise.resolve() : fileOf(t.line, t.id).then((f) => { if (tapes.has(t.id) && !t.url.peek()) t.url.value = URL.createObjectURL(f); }, () => { t.url.value = null; })).finally(() => { t.asking = undefined; });
/** The next in the chat follows by itself, whether or not either can be seen now. It's looked for again first, as it may have been taken back, and then it's the one after. One that takes a
 *  while to come doesn't start up later, nor when they've gone on to something else. */
async function follow(t: Tape): Promise<void> {
  const mine = ++begun, since = Date.now(); for (const next of [...t.with].filter((x) => x.at > t.at || x.at === t.at && x.id > t.id).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) {
    let f: File; try { f = await fileOf(next.line, next.id); } catch (e) { if (['not_found', 'cannot'].includes(failed(e).code)) continue; return; } if (mine !== begun || Date.now() - since > 4000) return;
    if (!tapes.has(next.id)) { next.url.value = undefined; tapes.set(next.id, next); } if (!next.url.peek()) next.url.value = URL.createObjectURL(f); return playVoice(next.url.peek()!, speed.peek(), () => { void follow(next); });
  }
}
// (nothing's left to be heard, or to be found, once they've signed out)
let whose = ''; effect(() => { const now = me.value?.account ?? ''; if (now === whose) return; whose = now; begun++; stopVoice(); for (const t of [...tapes.values()]) letGo(t); chat = new Set(); });

export function Played({ of, file }: { of: Line; file: Had }) {
  const [ref, near] = useNear(), t = tapeOf(of, file), on = online.value, src = t.url.value;
  useLayoutEffect(() => drawn(t), [t]); useEffect(() => { if (near && !t.url.peek()) void opened(t); }, [t, near, on]);
  return <div ref={ref} onClickCapture={() => { begun++; }}><VoicePlay src={src === null && !on ? undefined : src} secs={file.secs ?? 0} peaks={file.peaks} label={of.mine ? 'Your recording' : `Recording from ${of.name.split(' ')[0]}`} speed={speed.value} onSpeed={(x) => { speed.value = x; }} onEnd={() => { void follow(t); }} />
    {src === null && !on && <Text size={2} live={false}>It hasn’t been opened here. It’ll come when you’re back online.</Text>}</div>;
}

/* ---- making one ---- */
const MOST = 300, PEAKS = 48, KINDS = ['audio/mp4', 'audio/webm', 'audio/ogg'], SHORT = 'That was too short to hear anything. Record it again.';
interface Made { file: Blob; secs: number; peaks: number[] }
/** The loudest of each part of it, as so many numbers from 0 to 31. (A quiet voice is drawn as tall as a loud one: it's the shape that's wanted) */
export function peaksOf(levels: number[]): number[] { const n = levels.length, high = Math.max(.05, ...levels); return Array.from({ length: PEAKS }, (_, i) => Math.round(31 * Math.max(0, ...levels.slice(Math.floor(i * n / PEAKS), Math.max(Math.floor(i * n / PEAKS) + 1, Math.ceil((i + 1) * n / PEAKS)))) / high)); }
interface Rec { stop(): Promise<Made | null>; level(): number; secs(): number }
/** Begins at once. `cut`: the microphone's been taken away, by a call or by being unplugged. */
async function begin(cut: () => void): Promise<Rec> {
  if (!canRecord()) throw new CallFailed('cannot', 'This browser can’t record. Try another, or send a file.');
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((e: Error) => { throw new CallFailed('cannot', e.name === 'NotFoundError' ? 'There’s no microphone on this device.' : e.name === 'NotReadableError' ? 'Something else is using the microphone. Try again when it’s finished.' : `InFlite can’t use the microphone. Allow it in ${allowedIn()}.`); });
  const off = () => { for (const t of mic.getTracks()) t.stop(); };
  try {
    const type = KINDS.find((k) => MediaRecorder.isTypeSupported(k)), r = new MediaRecorder(mic, type ? { mimeType: type } : {}), parts: Blob[] = [], levels: number[] = [], ear = new AudioContext(), hears = ear.createAnalyser(), wave = new Float32Array(hears.fftSize = 1024), began = performance.now(); let ended = 0, now = 0;
    ear.createMediaStreamSource(mic).connect(hears); void ear.resume().catch(() => {}); const timer = setInterval(() => { hears.getFloatTimeDomainData(wave); let sum = 0; for (const x of wave) sum += x * x; levels.push(now = Math.min(1, Math.sqrt(sum / wave.length) * 4)); }, 100);
    const done = new Promise<void>((ok) => { r.onstop = () => { ended = performance.now(); clearInterval(timer); off(); void ear.close().catch(() => {}); ok(); }; }); r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; mic.getAudioTracks()[0]!.addEventListener('ended', cut); r.start(1000);
    const secs = () => ((ended || performance.now()) - began) / 1000;
    return { level: () => now, secs, async stop() { if (r.state !== 'inactive') r.stop(); await done; return parts.length && secs() >= .7 ? { file: new Blob(parts, { type: plainType(r.mimeType || type || '') }), secs: Math.round(Math.min(MOST, secs()) * 10) / 10, peaks: peaksOf(levels) } : null; } };
  } catch (e) { off(); throw e; }
}
/** One being made, in the box's place: it starts as this comes, and is heard first or sent as it is. Nothing's kept anywhere until it's sent. */
export function Recording({ onDone, onClose }: { onDone(put: Put): void; onClose(): void }) {
  const [is, set] = useState<'asking' | 'on' | 'made' | 'no'>('asking'), [now, tick] = useState({ secs: 0, level: 0 }), [made, got] = useState<Made & { url: string }>(), [error, no] = useState(''), rec = useRef<Rec>(undefined), here = useRef(true), busy = useRef(false), box = useRef<HTMLDivElement>(null), did = useRef({ onDone, onClose }); did.current = { onDone, onClose };
  useInHand(is === 'on' || is === 'made');
  const start = async () => { set('asking'); no(''); begun++; stopVoice(); try { const r = await begin(() => { void stop(); }); if (!here.current) { void r.stop(); return; } rec.current = r; tick({ secs: 0, level: 0 }); set('on'); } catch (e) { if (here.current) { no(failed(e).message); set('no'); } } };
  /** What there is of it so far, once. Null when there's nothing to hear. */
  const end = async (): Promise<Made | null> => { const r = rec.current; rec.current = undefined; const m = r ? await r.stop() : null; if (here.current && !m) { no(SHORT); set('no'); } return m; };
  const stop = async () => { if (!rec.current || busy.current) return; busy.current = true; const m = await end(); busy.current = false; if (m && here.current) { got({ ...m, url: URL.createObjectURL(m.file) }); set('made'); } };
  // (once they've pressed Send it goes, even if they've left the chat before it's stopped)
  const send = async () => { if (busy.current) return; busy.current = true; stopVoice(); const m = made ?? await end(); busy.current = false; if (!m) return; did.current.onDone({ id: `put_${crypto.randomUUID()}`, file: m.file, kind: 'voice', secs: m.secs, peaks: m.peaks }); if (here.current) did.current.onClose(); };
  const away = () => { stopVoice(); onClose(); };
  useEffect(() => { void start(); return () => { here.current = false; void rec.current?.stop(); }; }, []); useEffect(() => () => { if (made) { stopVoice(); URL.revokeObjectURL(made.url); } }, [made]);
  useEffect(() => { if (is !== 'on') return; const t = setInterval(() => { const r = rec.current; if (!r) return; const secs = r.secs(); if (secs >= MOST) void stop(); else tick({ secs, level: Math.round(r.level() * 50) / 50 }); }, 100); return () => clearInterval(t); }, [is]);
  // (the box and what opened this have gone, and what had the cursor with them. It's come to by name, so that what it is now is read out)
  useLayoutEffect(() => { box.current?.focus({ preventScroll: true }); }, [is]);
  // (Escape never loses what's been said: it stops, and it's thrown away by saying so)
  return <div ref={box} tabIndex={-1} role="group" aria-label={is === 'made' ? 'Your recording' : 'Recording'} onKeyDown={(e) => { if (e.key !== 'Escape') return; e.preventDefault(); if (is === 'on') void stop(); else if (is !== 'made') onClose(); }}>
    {is === 'on' ? <VoiceRecord secs={now.secs} level={now.level} most={MOST} onStop={() => { void stop(); }} onSend={() => { void send(); }} onThrow={away} />
      : is === 'made' && made ? <Stack gap={2}><VoicePlay src={made.url} secs={made.secs} peaks={made.peaks} label="Your recording" speed={speed.value} onSpeed={(x) => { speed.value = x; }} /><Across gap={2}><Button onClick={away}>Throw it away</Button><Button kind="go" onClick={() => { void send(); }}>Send</Button></Across></Stack>
      : is === 'no' ? <Banner tone="bad" action={<Across gap={2}><Button onClick={onClose}>Leave it</Button><Button onClick={() => { void start(); }}>{error === SHORT ? 'Record again' : 'Try again'}</Button></Across>}>{error}</Banner>
      : <Across spread><Text live>Waiting for the microphone</Text><Button onClick={onClose}>Leave it</Button></Across>}</div>;
}
