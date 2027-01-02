import { test } from 'node:test'; import assert from 'node:assert/strict';
import { lastWorking, num, str, workingBy, works } from '../src/working.ts';
const UK = 'Europe/London', off = (year: number, zone = UK) => { const all: string[] = []; for (let n = num(`${year}-01-01`); n <= num(`${year}-12-31`); n++) if (!works(n, zone) && works(n, 'Europe/Paris')) all.push(str(n)); return all; }, last = (month: string, zone = UK) => str(lastWorking(Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1, zone));
test('England and Wales’s bank holidays, by rule, each with its day in lieu', () => {
  assert.deepEqual(off(2026), ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28']); assert.deepEqual(off(2027), ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28']);
  assert.deepEqual(off(2022).filter((d) => !/-0[56]-/.test(d)), ['2022-01-03', '2022-04-15', '2022-04-18', '2022-08-29', '2022-12-26', '2022-12-27']); assert.deepEqual(off(2028).slice(0, 3), ['2028-01-03', '2028-04-14', '2028-04-17']); assert.deepEqual(off(2026, 'America/New_York'), [], 'elsewhere it’s weekends alone');
});
test('the last working day of each month, and the one before a day', () => {
  assert.deepEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02'].map((m) => last(m)), ['2026-08-28', '2026-09-30', '2026-10-30', '2026-11-30', '2026-12-31', '2027-01-29', '2027-02-26']); assert.equal(last('2026-08', 'Europe/Paris'), '2026-08-31', '31 August 2026 is a holiday here alone');
  assert.equal(str(workingBy(num('2026-10-25'), UK)), '2026-10-23', 'the 25th on a Sunday'); assert.equal(str(workingBy(num('2026-08-01'), UK)), '2026-07-31', 'the 1st on a Saturday'); assert.equal(str(workingBy(num('2026-12-28'), UK)), '2026-12-24'); assert.equal(str(workingBy(num('2026-12-31'), UK)), '2026-12-31');
});
