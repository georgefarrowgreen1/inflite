// Turns for work that's heavy on the machine: no more than `most` at once, across every process on it. A turn is a file that
// says who has it. One left behind, by something that stopped or hasn't said it's alive for a while, is taken over.
import { linkSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const STALE = 60_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), running = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
let nth = 0;
/** Waits for a turn, and resolves to what gives it back. `waiting` is called once if there's a wait. */
export async function turn({ dir = join(tmpdir(), 'inflite2-turns'), most = 2, waiting = () => {}, every = 400, stale = STALE } = {}) {
  mkdirSync(dir, { recursive: true }); const me = `${process.pid} ${++nth} ${Date.now()}`;
  const read = (f) => { try { return { who: readFileSync(f, 'utf8'), at: statSync(f).mtimeMs }; } catch { return null; } };
  const take = (f) => { try { writeFileSync(f, me, { flag: 'wx' }); return true; } catch (e) { if (e.code !== 'EEXIST') throw e; return false; } };
  const clear = (f) => {
    const was = read(f); if (!was || (was.who && running(parseInt(was.who, 10)) && Date.now() - was.at < stale) || (!was.who && Date.now() - was.at < 2000)) return;
    // (moved aside before it's thrown away: if someone took it over in the meantime, it's theirs and goes back)
    const aside = `${f}.${process.pid}.${nth}`; try { renameSync(f, aside); } catch { return; } if (read(aside)?.who !== was.who) try { linkSync(aside, f); } catch { /* taken again already */ } rmSync(aside, { force: true });
  };
  for (let told = false; ; await sleep(every)) {
    for (let i = 1; i <= most; i++) {
      const f = join(dir, `turn-${i}`); clear(f); if (!take(f)) continue;
      const alive = setInterval(() => { const now = new Date(); try { if (read(f)?.who === me) utimesSync(f, now, now); } catch { /* given back */ } }, stale / 6); alive.unref();
      const back = () => { clearInterval(alive); process.off('exit', back); if (read(f)?.who === me) rmSync(f, { force: true }); }; process.on('exit', back); return back;
    }
    if (!told) { told = true; waiting(); }
  }
}
