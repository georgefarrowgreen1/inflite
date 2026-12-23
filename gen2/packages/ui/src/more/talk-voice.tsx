// Recordings in a conversation: playing one, and making one. What's around them is in ./talk.tsx, which passes this on.
import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { Button } from '../base.tsx';
import { Glyph } from '../glyphs.tsx';

/** "0:24", and as it's heard: "24 seconds". */
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const long = (s: number) => { const m = Math.floor(s / 60), r = Math.floor(s % 60); return [m && `${m} minute${m > 1 ? 's' : ''}`, (r || !m) && `${r} second${r === 1 ? '' : 's'}`].filter(Boolean).join(' '); };

/* ---- the one there is to play them with ----
   It belongs to the page and not to a message, so a recording carries on while they look at another chat, starting one stops the last, and the next can follow
   by itself: a phone lets a player go on that a finger once started, but not a new one. */
interface Playing { src: string; on: boolean; at: number; lost?: true }
const playing = signal<Playing | null>(null); let tape: HTMLAudioElement | undefined, after: { src: string; end: () => void } | undefined, mending = false, aim = 0;
function player(): HTMLAudioElement {
  if (tape) return tape; const t = tape = new Audio(), set = (x: Partial<Playing>) => { if (playing.value && !mending) playing.value = { ...playing.value, ...x }; };
  for (const e of ['timeupdate', 'play', 'pause', 'seeked']) t.addEventListener(e, () => set({ on: !t.paused && !t.ended, at: t.currentTime }));
  t.addEventListener('ended', () => { if (mending) return; set({ on: false, at: 0 }); /* (and not when it was another's) */ if (after && after.src === playing.peek()?.src) after.end(); }); t.addEventListener('error', () => { if (t.getAttribute('src')) set({ on: false, lost: true }); }); return t;
}
/** Plays one from where it was, or from the start. For the next one to follow by itself, call it from `onEnd`; `then` is
    that one's own `onEnd`, for when it isn't on the screen. */
export function playVoice(src: string, speed = 1, then?: () => void): void {
  const t = player(); if (playing.peek()?.src !== src) { mending = false; playing.value = { src, on: false, at: 0 }; t.src = src; } if (then) after = { src, end: then }; t.defaultPlaybackRate = t.playbackRate = speed; void t.play().catch(() => {});
}
/** Stops whatever's playing: as a chat's left for good, or a recording's about to be made. */
export const stopVoice = () => { tape?.pause(); };
const once = (t: HTMLAudioElement, ...of: string[]) => new Promise<void>((done) => { const end = () => { for (const e of of) t.removeEventListener(e, end); done(); }; for (const e of of) t.addEventListener(e, end); });
async function seek(src: string, to: number) {
  const t = player(), mine = () => playing.peek()?.src === src; if (!mine()) { mending = false; t.src = src; } aim = to; playing.value = { src, on: !t.paused || mending && !!playing.peek()?.on, at: to }; if (mending) return;
  if (t.readyState < 1) await once(t, 'loadedmetadata', 'error', 'emptied'); if (!mine() || t.error || mending) return;
  // (one that a browser has recorded doesn't say how long it is, and can't be moved about in until it's been to its end)
  if (t.duration === Infinity) { const on = !t.paused; mending = true; t.pause(); t.currentTime = 1e7; await once(t, 'seeked', 'error', 'emptied'); if (!mine()) return; mending = false; t.currentTime = aim; if (on) void t.play().catch(() => {}); } else t.currentTime = aim;
}

/** The shape it's drawn as: the loudest of each few, so that it's as clear on a phone. */
const SHOWN = 24, shapeOf = (peaks: number[]) => Array.from({ length: SHOWN }, (_, i) => { const n = peaks.length; return n ? Math.max(...peaks.slice(Math.floor(i * n / SHOWN), Math.max(Math.floor(i * n / SHOWN) + 1, Math.floor((i + 1) * n / SHOWN)))) : 6; });
export const SPEEDS = [1, 1.5, 2] as const;
/** A recording. `src` undefined: it's being opened; null: it can't be here. `peaks` are 0 to 31. */
export function VoicePlay({ src, secs, peaks, label, speed = 1, onSpeed, onEnd }: { src: string | null | undefined; secs: number; peaks?: number[]; /** "Recording from Maya" */ label: string; speed?: number; onSpeed?: (speed: number) => void; onEnd?: () => void }) {
  const now = playing.value, mine = !!src && now?.src === src, on = mine && now.on, at = mine ? Math.min(now.at, secs) : 0, lost = src === null || (mine && now.lost), end = useRef(onEnd); end.current = onEnd;
  useEffect(() => { if (mine && end.current) after = { src, end: () => end.current?.() }; }, [mine, src]); useEffect(() => { if (mine && tape) tape.defaultPlaybackRate = tape.playbackRate = speed; }, [mine, speed]);
  if (lost) return <span class="i-talk-quiet">This recording can’t be played here</span>;
  const go = (to: number) => { if (src) void seek(src, Math.min(Math.max(0, to), Math.max(0, secs - .05))); }, step = Math.max(1, Math.min(5, secs / 10));
  const key = (e: TargetedKeyboardEvent<HTMLElement>) => { const to = { ArrowRight: at + step, ArrowUp: at + step, ArrowLeft: at - step, ArrowDown: at - step, Home: 0, End: secs }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); go(to); };
  const drag = (e: TargetedPointerEvent<HTMLElement>) => { if (e.type === 'pointerdown') { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); } else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = e.currentTarget.getBoundingClientRect(), f = (e.clientX - r.left) / r.width; go((getComputedStyle(e.currentTarget).direction === 'rtl' ? 1 - f : f) * secs); };
  // (a finger's slide is taken whole, or the browser may think it a flick and drop the next press)
  return <span class="i-talk-voice" role="group" aria-label={`${label}, ${long(secs)}`}>
    <button type="button" class="i-round" aria-label={on ? 'Pause' : 'Play'} disabled={!src} onClick={() => { if (on) stopVoice(); else playVoice(src!, speed); }}><Glyph name={on ? 'pause' : 'play'} /></button>
    <span class="i-talk-wave" role="slider" tabIndex={0} aria-label="Where it’s at" aria-disabled={!src || undefined} aria-valuemin={0} aria-valuemax={Math.round(secs)} aria-valuenow={Math.round(at)} aria-valuetext={`${long(at)} of ${long(secs)}`} onKeyDown={key} onPointerDown={drag} onPointerMove={drag} onTouchMove={(e) => e.preventDefault()}>{shapeOf(peaks ?? []).map((p, i) => <i key={i} style={{ '--v': `${Math.max(12, p / 31 * 100)}%` }} data-on={(i + .5) / SHOWN * secs <= at && at > 0 || undefined} />)}</span>
    <span class="i-talk-time" aria-hidden="true">{clock(at || secs)}</span>{onSpeed && <button type="button" class="i-talk-speed" aria-label={`Speed: ${speed}×`} onClick={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed as 1) + 1) % SPEEDS.length]!)}>{speed}×</button>}{src === undefined && <span class="i-sr">Opening it</span>}</span>;
}

/** One being made, in the box's place. `onStop` keeps it to be listened to first (with VoicePlay); `onSend` sends it as it is. */
export function VoiceRecord({ secs, level, most, onStop, onSend, onThrow }: { secs: number; /** how loud it is now, 0 to 1 */ level: number; /** it stops by itself at this many */ most?: number; onStop: () => void; onSend?: () => void; onThrow: () => void }) {
  const [was, hear] = useState<number[]>([]); useEffect(stopVoice, []); useEffect(() => { hear((x) => [...x, level].slice(-28)); }, [level, secs]); const over = most !== undefined && most - secs <= 30;
  return <div class="i-talk-rec" role="group" aria-label="Recording"><button type="button" class="i-round" data-kind="plain" aria-label="Throw it away" title="Throw it away" onClick={onThrow}><Glyph name="bin" /></button>
    <div><i class="i-talk-red" aria-hidden="true" /><span role="timer" aria-label={`Recording, ${long(secs)}`}>{clock(secs)}</span><span class="i-talk-wave" aria-hidden="true">{was.map((v, i) => <i key={i} style={{ '--v': `${Math.max(8, Math.min(1, v) * 100)}%` }} data-on />)}</span>{over && <small aria-hidden="true">{`${clock(Math.max(0, most - secs))} left`}</small>}<span class="i-sr" role="status">{over ? 'It stops by itself in half a minute' : ''}</span></div>
    {onSend ? <><Button onClick={onStop}>Listen</Button><button type="button" class="i-round" data-kind="go" aria-label="Send" title="Send" onClick={onSend}><Glyph name="send" /></button></> : <Button kind="go" onClick={onStop}>Stop</Button>}</div>;
}
