// The first generation's People: a name, one address, one number, where they work and notes. The rest of what InFlite
// knows about someone goes at the end of those notes, a line each, where both can read it.
import { connector, type Found } from '@inflite/contract';
import { fit, linksOf, longTitle, pullAll, save, short, updatedOf, type Rec } from './lib/gen1.ts';
import { clean, clip, emailOf, some, splitExtras, withExtras } from './lib/text.ts';
import { birthdayFrom, changedPerson } from './lib/vcard.ts';

const LABELS = ['Title', 'Email', 'Phone', 'Birthday', 'Address'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2 April 1990", or "2 April" */
const birthdaySaid = (b: string | undefined) => { const m = /^(\d{4}|--)-?(\d\d)-(\d\d)$/.exec(b ?? ''); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${m[1] === '--' ? '' : ` ${m[1]}`}` : ''; };
const birthdayRead = (s: string | undefined) => { const m = /^(\d{1,2}) ([A-Z][a-z]+)(?: (\d{4}))?$/.exec(s ?? ''), n = m ? MONTHS.indexOf(m[2]!) + 1 : 0; return m && n ? birthdayFrom(`${m[3] ?? '--'}${String(n).padStart(2, '0')}${m[1]!.padStart(2, '0')}`) : birthdayFrom(s ?? ''); };
/** (the one number it takes has to look like one) */
const dialled = (s: string) => /^[+\d ()#.*-]{1,40}$/.test(s), mailed = (s: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s) && s.length <= 254;
interface Card { title: string; organisation: string; emails: string[]; phones: string[]; birthday?: string; address: string; notes: string }
function card(r: Rec | null): Card {
  const { notes, extras: x } = splitExtras(String(r?.details ?? ''), LABELS), birthday = birthdayRead(x.Birthday?.[0]);
  return { title: longTitle(r?.title ?? '', x.Title?.[0]), organisation: String(r?.organisation ?? ''), emails: some([r?.email, ...x.Email ?? []].map(emailOf), 20), phones: some([r?.phone, ...x.Phone ?? []].map((p) => clip(p, 40)), 20), ...(birthday ? { birthday } : {}), address: clip(x.Address?.[0], 500), notes };
}
/** Where they work is the last line of what InFlite shows, and is read back from it. */
const shown = (c: Card) => clip(withExtras(c.notes, [['Organisation', c.organisation]]), 5000);
const person = (r: Rec): { found: Found } => { const c = card(r); return { found: { type: 'person', ref: r.id, title: c.title, data: { kind: c.organisation && c.organisation === c.title ? 'business' : 'person', emails: c.emails, phones: c.phones, ...(c.birthday ? { birthday: c.birthday } : {}), address: c.address, notes: shown(c) }, ...(c.birthday ? {} : { clear: ['birthday'] }), links: linksOf(r), updated: updatedOf(r) } }; };

export default connector({
  id: 'gen1-people', name: 'InFlite People', kind: 'inflite', gives: 'The people you keep', label: 'People',
  signIn: { how: 'none' }, reads: ['person'], writes: ['person'], hosts: [], every: 15,
  async pull({ since, api }) { return pullAll(api, 'people', since, person); },
  async push({ change: c, api }) {
    const i = c.item; if (i.type !== 'person') return; if (c.did === 'removed') return save(api, 'people', c, async () => ({}));
    return save(api, 'people', c, async (now) => {
      const old = card(now), what = changedPerson(now ? c : { ...c, did: 'made' }), d = i.data, has = <T>(k: Parameters<typeof what.has>[0], a: T, b: T) => what.has(k) ? a : b;
      const { title, extra } = short(has('title', i.title, old.title)), wrote = what.has('notes') ? splitExtras(d.notes ?? '', ['Organisation']) : null;
      const organisation = d.kind === 'business' ? title : clean(wrote ? wrote.extras.Organisation?.[0] ?? '' : old.organisation).slice(0, 160), emails = has('emails', d.emails, old.emails), phones = has('phones', d.phones, old.phones), email = emails.find(mailed) ?? '', phone = phones.find(dialled) ?? '';
      const more: [string, string][] = [...extra, ...emails.filter((e) => e !== email).map((e): [string, string] => ['Email', e]), ...phones.filter((p) => p !== phone).map((p): [string, string] => ['Phone', p]), ['Birthday', birthdaySaid(has('birthday', d.birthday, old.birthday))], ['Address', has('address', d.address ?? '', old.address)]];
      return { title, email, phone, organisation, details: fit(withExtras(wrote ? wrote.notes : old.notes, more), 4000, 'Someone’s notes in People') };
    });
  },
});
