// What any place that keeps rides has to do, for the one in memory and a browser's own. Gives what's wrong, so that it can be run inside a page.
import type { Ride, RideDb, RideWrite, Sending } from '../src/parts/ride/db.ts';

export const ride = (id: string, account: string, started = 1): Ride => ({ id, account, sport: 'ride', indoor: false, name: 'Morning ride', zone: 'Europe/London', started, state: 'on', where: 'page', seen: started, metres: 0, secs: 0, version: 1 });
const sending = (id: string, account: string): Sending => ({ id, account, by: 'recorder', name: 'Morning ride', file: new Uint8Array([1, 2, 3]).buffer, size: 3, sha256: 'x', state: 'waiting', tries: 0, at: 1 });
export async function check(db: RideDb): Promise<string[]> {
  const wrong: string[] = [], is = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); }, row = (n: number): RideWrite => ({ in: 'rows', ride: 'b', n, put: new Uint8Array([n]).buffer }), bytes = async (r: string, from?: number) => (await db.rows(r, from)).map((x) => new Uint8Array(x)[0]);
  await db.write([]); await db.write([{ in: 'rides', put: ride('b', 'acc_maya', 5) }, { in: 'rides', put: ride('a', 'acc_maya', 2) }, { in: 'rides', put: ride('t', 'acc_tom') }, { in: 'marks', ride: 'b', n: 0, put: { at: 5, is: 'start' } }, row(0)]);
  is('hers, oldest first', (await db.rides('acc_maya')).map((r) => r.id), ['a', 'b']); is('his', (await db.rides('acc_tom')).map((r) => r.id), ['t']); is('nobody’s', await db.rides(''), []);
  for (let n = 1; n < 12; n++) await db.write([row(n)]); is('rows in order', await bytes('b'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); is('from one', await bytes('b', 10), [10, 11]); is('another’s rows', await bytes('a'), []);
  // (one of these is there already, so none of them is kept)
  let said = false; await db.write([{ in: 'rides', put: { ...ride('b', 'acc_maya', 5), metres: 99 } }, row(12), row(3)]).catch(() => { said = true; }); is('refused', said, true); is('and none of it kept', [(await bytes('b')).length, (await db.rides('acc_maya'))[1]!.metres], [12, 0]);
  await db.write([{ in: 'rides', put: { ...ride('b', 'acc_maya', 5), metres: 40, state: 'paused' } }, { in: 'marks', ride: 'b', n: 1, put: { at: 9, is: 'pause' } }]); is('the ride itself is kept up', (await db.rides('acc_maya'))[1]!.state, 'paused'); is('marks', (await db.marks('b')).map((m) => m.is), ['start', 'pause']); is('marks from', (await db.marks('b', 1)).length, 1);
  // (a page that hasn't heard yet that the ride's gone, handed over or signed out of: where someone was isn't left here as nobody's)
  let lost = 0; for (const x of [{ in: 'rows', ride: 'gone', n: 0, put: new ArrayBuffer(88) }, { in: 'marks', ride: 'gone', n: 0, put: { at: 1, is: 'lap' } }] as RideWrite[]) await db.write([x, { in: 'sending', put: sending('no', 'acc_maya') }]).catch(() => { lost++; }); is('nothing for a ride that isn’t here', [lost, (await db.rows('gone')).length, (await db.marks('gone')).length, (await db.sending('acc_maya')).length], [2, 0, 0, 0]);
  // (handed over: the file's in, and the ride's gone, in one)
  await db.write([{ in: 'sending', put: sending('b', 'acc_maya') }, { in: 'rides', drop: 'b' }]); is('handed over', [(await db.rides('acc_maya')).length, (await db.rows('b')).length, (await db.marks('b')).length, (await db.sending('acc_maya')).map((s) => [s.id, new Uint8Array(s.file).length])], [1, 0, 0, [['b', 3]]]); is('nobody else’s to send', await db.sending('acc_tom'), []);
  await db.write([{ in: 'sending', drop: 'b' }]); is('sent', await db.sending('acc_maya'), []); is('his is as it was', (await db.rides('acc_tom')).length, 1); return wrong;
}
