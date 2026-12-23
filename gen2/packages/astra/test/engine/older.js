// Presence as the first generation asked for it, for the tests that came from there and answer in a server's place: one address, and the answer's status. The app's own way is world.ts.
import { liveGroup as group } from '../../engine/alpine.js';

const world = { async ask(op, body, signal) {
  const res = await fetch('/api/fitness/ride-world', { method: 'POST', credentials: 'same-origin', keepalive: op === 'leave', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, ...body }) });
  if (op === 'leave') return; const said = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(said?.error || 'Live ride unavailable.'), { status: res.status }); return said;
} };
export const liveGroup = (owner, active, position, change, how) => group(owner, active, position, change, { world, ...how });
