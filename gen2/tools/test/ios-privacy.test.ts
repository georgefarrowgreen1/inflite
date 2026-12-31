// Apple turns an app away that uses one of the few things it wants a reason for without saying so in ios/App/PrivacyInfo.xcprivacy, and only once it's been
// sent there. So it's looked for here. The names are from Apple's page for NSPrivacyAccessedAPIType.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { join } from 'node:path';

const IOS = join(import.meta.dirname, '../../ios'), NEEDS: Record<string, RegExp> = {
  FileTimestamp: /\bcreationDate(Key)?\b|\b(contentM|fileM|m)odificationDate(Key)?\b|\bf?getattrlist(bulk|at)?\(|\b[fl]?stat(at)?\(/,
  SystemBootTime: /\bsystemUptime\b|\bmach_absolute_time\b/,
  DiskSpace: /\bvolume(Available|Total)Capacity\w*|\bsystem(Free)?Size\b|\bf?stat(v?fs)\(/,
  ActiveKeyboards: /\bactiveInputModes\b/,
  UserDefaults: /\bUserDefaults\b|@(App|Scene)Storage\b/,
};
/** Which of them these lines use, as they're built: a comment uses nothing. */
const uses = (swift: string) => { const code = swift.replace(/^\s*\/\/.*$/gm, ''); return Object.keys(NEEDS).filter((k) => NEEDS[k]!.test(code)); };

test('what the app uses that Apple wants a reason for, it gives one for', () => {
  const file = readFileSync(join(IOS, 'App/PrivacyInfo.xcprivacy'), 'utf8'), given = (k: string) => new RegExp(`<string>NSPrivacyAccessedAPICategory${k}</string>\\s*<key>NSPrivacyAccessedAPITypeReasons</key>\\s*<array>\\s*<string>[0-9A-Z]{4}\\.\\d</string>`).test(file);
  // (its tests aren't sent)
  const all = readdirSync(IOS, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.swift') && !/^(Tests|Touches)\//.test(f)); assert.ok(all.length > 100);
  const found = all.flatMap((f) => uses(readFileSync(join(IOS, f), 'utf8')).map((k) => ({ k, f }))); assert.ok(found.some((x) => x.k === 'UserDefaults') && found.some((x) => x.k === 'FileTimestamp'), 'it finds what’s known to be there');
  assert.deepEqual(found.filter((x) => !given(x.k)).map((x) => `${x.f} uses ${x.k}`), []);
});
test('each of them is known when it’s seen', () => {
  for (const [line, k] of [['let t = ProcessInfo.processInfo.systemUptime', 'SystemBootTime'], ['let t = mach_absolute_time()', 'SystemBootTime'], ['[.volumeAvailableCapacityForImportantUsageKey]', 'DiskSpace'], ['attributes[.systemFreeSize]', 'DiskSpace'], ['UITextInputMode.activeInputModes', 'ActiveKeyboards'], ['@AppStorage("a") var a = 1', 'UserDefaults'], ['fstat(file, &its)', 'FileTimestamp']] as const) assert.deepEqual(uses(line), [k], line);
  for (const line of ['let t = CACurrentMediaTime()', '  // never systemUptime', 'ContinuousClock.now', 'its.stats(1)']) assert.deepEqual(uses(line), [], line);
});
