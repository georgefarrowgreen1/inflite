// The road with others on it. The engine asks for one thing at a time and also wants a faster way for poses; services/live's world (its frames are there, in world.ts) takes
// both over one socket, a room to each: the open road, or a race. A line that drops is opened again when there's next something to say, and never sooner than is kind.
import { CallFailed, type FailCode } from '@inflite/client';
import type { Asks, SocketLike, World } from '@inflite/astra';

/** As much of a WebSocket as is used. */
export type Line = Pick<WebSocket, 'readyState' | 'bufferedAmount' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose' | 'onerror'>;
export interface WorldDeps { /** a race's room, or the open road */ open(event: string | null): Line; account: string; now(): number; /** gives what calls it off */ later(go: () => void, ms: number): () => void }
type Frame = Record<string, any>;
/** how long a moment's answer is any use, and any other's; the first wait before opening again, and the longest; how long a line nobody's using stays open; and how often it's kept awake */
const MOVE = 3200, WAIT = 6000, FIRST = 1600, LONGEST = 30_000, IDLE = 45_000, AWAKE = 20_000;
/** Only says that the faster way is there: whose line it is was settled when it opened. */
const RELAY = '0'.repeat(96);
const lost = () => new CallFailed('offline', 'The others can’t be reached. Your ride’s still going.');

export function worldOf(d: WorldDeps) {
  let line: Line | null = null, room: string | null = null, n = 0, seq = 0, tries = 0, next = 0, used = 0, over: CallFailed | null = null, shut = false, call = () => {}, beat = () => {}, fast: Fast | null = null, signals: Asks['voice'][1]['signals'] = [];
  const waiting = new Map<number, { ok(f: Frame): void; no(e: unknown): void }>(), ready: (() => void)[] = [], acks = new Map<number, number>();
  interface Fast extends SocketLike { was(state: number): void; got(text: string): void }

  /** The line's gone, and so is all that was on its way. */
  function drop(e: CallFailed = lost()) {
    const was = line; line = null; beat(); if (was) { was.onopen = was.onmessage = was.onclose = was.onerror = null; try { was.close(); } catch { /* it already is */ } }
    for (const w of [...waiting.values()]) w.no(e); waiting.clear(); ready.length = 0; acks.clear(); signals = []; const f = fast; fast = null; f?.was(3);
  }
  function lose() { next = d.now() + Math.min(LONGEST, FIRST * 2 ** tries++); drop(); }
  function heard(text: string) {
    let m: Frame; try { m = JSON.parse(text) as Frame; } catch { return; } if (!m || typeof m !== 'object') return;
    switch (m.t) {
      case 'at': case 'mic': tries = 0; waiting.get(m.n)?.ok(m); return; case 'no': waiting.get(m.n)?.no(new CallFailed(m.code as FailCode, m.message as string)); return;
      case 'p': { const { t: _, ...pose } = m; fast?.got(JSON.stringify(pose)); return; } case 'ack': { const its = acks.get(m.ack); for (const k of acks.keys()) if (k <= m.ack) acks.delete(k); if (its !== undefined) fast?.got(JSON.stringify({ ack: its, now: m.now })); return; }
      case 'sig': signals = [...signals, { id: m.from, type: m.type, sdp: m.sdp }].slice(-24); return;
      // (again: it's been open for half a day. The others are for good, until this is opened afresh)
      case 'bye': if (m.why === 'again') { tries = 0; next = 0; return drop(); } over = m.why === 'signed-out' ? new CallFailed('signed_out') : new CallFailed('not_allowed', m.why === 'over' ? 'This event has finished.' : 'You’re not in this any more.'); return drop(over);
    }
  }
  /** The line to a room, opened if it has to be. One room at a time: nobody's in two. */
  function lineTo(to: string | null): Line {
    used = d.now(); if (shut) throw lost(); if (line && room === to) return line; if (over && (room === to || over.code === 'signed_out')) throw over; if (line) drop(); over = null; if (to !== room) { tries = 0; next = 0; } if (d.now() < next) throw lost();
    room = to; let l: Line; try { l = d.open(to); } catch { lose(); throw lost(); } line = l;
    l.onopen = () => { if (line !== l) return; for (const f of ready.splice(0)) f(); fast?.was(1); keep(l); }; l.onmessage = (e) => { if (line === l && typeof e.data === 'string') heard(e.data); }; l.onclose = l.onerror = () => { if (line === l) lose(); }; return l;
  }
  function keep(l: Line) { beat(); beat = d.later(() => { if (line !== l) return; if (d.now() - used > IDLE && !fast) return drop(); try { l.send('ping'); } catch { return lose(); } keep(l); }, AWAKE); }
  function say(to: string | null, m: Frame, ms: number, signal?: AbortSignal): Promise<Frame> {
    return new Promise<Frame>((ok, no) => {
      if (signal?.aborted) return no(signal.reason); const l = lineTo(to), mine = ++n, stop = () => { waiting.delete(mine); off(); signal?.removeEventListener('abort', gone); }, off = d.later(() => { stop(); no(lost()); }, ms), gone = () => { stop(); no(signal!.reason); };
      waiting.set(mine, { ok: (f) => { stop(); ok(f); }, no: (e) => { stop(); no(e); } }); signal?.addEventListener('abort', gone); const send = () => { if (waiting.has(mine)) try { l.send(JSON.stringify({ ...m, n: mine })); } catch { lose(); } }; if (l.readyState === 1) send(); else ready.push(send);
    });
  }

  return {
    async ask(op: 'join' | 'move' | 'watch' | 'list' | 'leave', body: object, signal?: AbortSignal): Promise<World> {
      const at = (body as { room?: string | null }).room, to = at ?? (op === 'join' || op === 'move' || !line ? null : room);
      const { now, riders, session } = await say(to, { ...body, t: 'at', op }, op === 'move' ? MOVE : WAIT, signal); return { now, riders, ...(session ? { session, relay: RELAY } : {}) };
    },
    /** A socket of the engine's own, as far as it can tell. Its numbers begin again whenever it likes, and InFlite's never do. */
    connect(): SocketLike {
      call(); fast?.was(3); let state = 0; const last = { n: -1 };
      const f: Fast = {
        protocol: 'astra-v1', get readyState() { return state; }, get bufferedAmount() { return line?.bufferedAmount ?? 0; }, onopen: null, onmessage: null, onerror: null, onclose: null,
        send(text) { if (state !== 1 || !line) return; const { seq: its, ...pose } = JSON.parse(text) as Frame; used = d.now(); seq = Math.max(seq, last.n) + 1; acks.set(seq, its); try { line.send(JSON.stringify({ t: 'p', seq, ...pose })); } catch { lose(); } },
        close() { if (state === 3) return; state = 3; if (fast === f) fast = null; }, got(text) { if (state === 1) f.onmessage?.({ data: text }); },
        was(to) { if (state === 3 || state === to) return; state = to; if (to === 1) f.onopen?.(); else f.onclose?.(); },
      };
      // (never before it's been given back, as a real one wouldn't)
      call = d.later(() => { if (state !== 0) return; if (line?.readyState === 1) f.was(1); else if (!line) f.was(3); }, 0); fast = f; return f;
    },
    async voice({ on }: Asks['voice'][0], signal?: AbortSignal): Promise<Asks['voice'][1]> { const { peers } = await say(room, { t: 'mic', on }, WAIT, signal); return { id: d.account, peers, signals: signals.splice(0) }; },
    /** Whoever it's for may have gone, and is offered it again if they haven't. */
    async signal({ to, type, sdp }: Asks['signal'][0]): Promise<void> { const l = lineTo(room); if (l.readyState !== 1) throw lost(); l.send(JSON.stringify({ t: 'sig', n: ++n, to, type, sdp })); },
    close() { shut = true; call(); drop(); },
  };
}
