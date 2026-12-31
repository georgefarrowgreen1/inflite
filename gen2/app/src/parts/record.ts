// A recording made on this device: start it, then keep it or throw it away. Nothing is kept anywhere until it's sent.
import { useEffect, useRef, useState } from 'preact/hooks';
import { failed, CallFailed } from '../data.ts';
import { allowedIn } from './allowed.ts';

const KINDS = ['audio/mp4', 'audio/webm', 'audio/ogg'];
/** The type without its codecs, which is all a recording can carry with it. */
export const plainType = (t: string) => { const x = t.split(';')[0]!.trim().toLowerCase(); return /^audio\/[\w.+-]+$/.test(x) ? x : 'audio/mp4'; };
export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
/** `most`: seconds, after which it stops by itself. */
export function useRecorder(onDone: (b: Blob) => void, most = 120): { on: boolean; secs: number; error: string; start(): Promise<void>; stop(keep: boolean): void } {
  const [secs, tick] = useState(-1), [error, no] = useState(''), rec = useRef<MediaRecorder | null>(null), keep = useRef(false), done = useRef(onDone); done.current = onDone;
  const stop = (k: boolean) => { keep.current = k; const r = rec.current; if (r && r.state !== 'inactive') r.stop(); };
  useEffect(() => () => stop(false), []);
  useEffect(() => { if (secs < 0) return; if (secs >= most) return stop(true); const t = setTimeout(() => tick(secs + 1), 1000); return () => clearTimeout(t); }, [secs]);
  const start = async () => {
    if (rec.current) return; no('');
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((e: Error) => { throw new CallFailed('cannot', e.name === 'NotFoundError' ? 'There’s no microphone on this device.' : `InFlite can’t use the microphone. Allow it in ${allowedIn()}.`); });
      const type = KINDS.find((k) => MediaRecorder.isTypeSupported(k)), r = new MediaRecorder(mic, type ? { mimeType: type } : {}), parts: Blob[] = []; rec.current = r;
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; r.onstop = () => { for (const t of mic.getTracks()) t.stop(); rec.current = null; tick(-1); if (keep.current && parts.length) done.current(new Blob(parts, { type: plainType(r.mimeType || type || '') })); };
      r.start(); tick(0);
    } catch (e) { rec.current = null; no(failed(e).message); }
  };
  return { on: secs >= 0, secs: Math.max(0, secs), error, start, stop };
}
