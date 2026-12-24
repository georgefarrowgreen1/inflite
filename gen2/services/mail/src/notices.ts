// Emails InFlite sends about someone's account, to an address of theirs elsewhere: a code, a way back, what's about to
// go. All of the words are here; whoever asks says only which it is, and what goes in it:
//
//   email-code      { code } six digits, or { taken: 'yes' } when the address is on another account already
//   email-changed   { code } for the way back. It's written to the address they had
//   invited         nothing
//   leaving         { leaves, zone }: when it goes, and where they are. Or { title, body }, as their devices were told
//   leaving-soon    the same. With { by: 'owner' } as well, whoever runs InFlite removed it, and only they can keep it
//   back-code       { code } six digits, to get back in with
//   back-link       { code, stop, ready, expires, zone, held? }: the way in from whoever runs InFlite, to an address that was proved
//   back-made       { stop, ready, expires, zone, held? }: that there is one. Never the way in, or whose it is: the address may be somebody else's
//                   With { key: 'yes' }, somebody who's back in wants to start the account with a new key
//   left            nothing
//   security        { title, body, url }, as their devices would have been told. `url` only chooses one of PAGES
//   running         { title, body }, for whoever runs InFlite
//
// What's given can hold what somebody typed (a device's name, a friend's), so it's one line, cut short, and never a link.
import { Refused, type BodyOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { broke, domainOf, type Env } from './env.ts';
import { flat } from './mime.ts';

type Letter = BodyOf<'mail.notice'>; type Values = Letter['values'];
/** One of them, before it's laid out. `code`: shown large, by itself. `go`: its one button, and where in InFlite that leads. `foot`: why it came. */
interface Words { subject: string; title?: string; code?: string; say: string[]; go?: readonly [label: string, path: string]; /** a second, smaller one */ also?: readonly [label: string, path: string]; foot: string }

/** Where a link in one leads: InFlite itself, and never an address that came with what was asked. */
export function linkTo(env: Pick<Env, 'ORIGIN'>, path: string): string { const own = new URL(env.ORIGIN ?? 'https://2.inflite.ai'), to = new URL(path, own); return to.origin === own.origin ? to.href : own.href; }

/** This InFlite, at the address it's at as a letter goes: what asked says, if that's one of its own, and otherwise the one it always has. */
const sentFrom = (env: Env, at: string): Env => at && (env.ORIGINS ?? '').split(',').some((o) => o.trim() === at) ? { ...env, ORIGIN: at } : env;

/* ---- what goes in one ---- */
/** Something given, as one line of plain words. (Marks that turn writing round could make one thing look like another.) */
function said(s: string | undefined, most = 200): string {
  const all = flat((s ?? '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi, '(a link)'), 2000); return all.length <= most ? all : `${flat(all, most - 1).replace(/\s+\S*$/, '')}…`;
}
/** Mail apps make a link of anything like an address, so one in somebody's words is broken by a space that isn't seen. (Some take the full stops of other scripts too.) */
const unlinked = (s: string) => s.replace(/(?<=[\p{L}\p{N}])[.\u3002\uff0e\uff61](?=\p{L}{2})/gu, '$&\u200b');
/** The day it goes, on the calendar where they are. */
function dayOf(v: Values): string | null {
  const at = Date.parse(v.leaves ?? ''); if (!Number.isFinite(at)) return null;
  const on = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(at).replace(',', ''); try { return on(v.zone || 'Europe/London'); } catch { return on('Europe/London'); }
}

/** “Friday at 14:02”, where they are. */
function timeOf(iso: string | undefined, zone: string | undefined): string | null {
  const at = Date.parse(iso ?? ''); if (!Number.isFinite(at)) return null;
  const on = (timeZone: string) => { const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone }).format(at); return `${f({ weekday: 'long' })} at ${f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`; }; try { return on(zone || 'Europe/London'); } catch { return on('Europe/London'); }
}
/** What goes after the # in a link that gets somebody in, or stops one. */
const partOf = (s: string | undefined, name: string) => { if (!/^bk_[\w-]{4,80}\.[\w-]{8,200}$/.test(s ?? '')) throw new Refused('bad_request', 'A letter about a way back in needs its link.', { field: `values.${name}` }); return s!; };

/* ---- the words ---- */
const PAGES = new Map([['/settings/access', 'See what can get in'], ['/settings/recovery', 'See your ways back in']]), ACCESS = ['See what can get in', '/settings/access'] as const;
const YOURS = 'InFlite writes to this address only about your account.', STRANGER = 'If this wasn’t you, you can ignore this email. Nothing of yours has changed.';
const LAST = 'Everything in it will be deleted too, for good.';
const going = (v: Values, say: string[]): Words => {
  const on = dayOf(v), title = said(v.title), body = said(v.body);
  if (on && v.by === 'owner') return { subject: `Your InFlite account will be deleted on ${on}`, title: `Your account will be deleted on ${on.replace(/(\d) /, '$1\u00a0')}`, say: ['Whoever runs this InFlite has removed it. Only they can keep it, so ask them if you think it’s a mistake.', `${LAST} Until then you can open it and take a copy.`], go: ['Open InFlite', '/'], foot: YOURS };
  return { ...(on ? { subject: `Your InFlite account will be deleted on ${on}`, title: `Your account will be deleted on ${on.replace(/(\d) /, '$1\u00a0')}` } : { subject: title || 'Your InFlite account is going to be deleted' }), say: !on && body ? [body, `${LAST} Until then you can take a copy of it in InFlite.`] : say, go: ['Open InFlite to keep it', '/'], foot: YOURS };
};
const WORDS: Record<Letter['kind'], (v: Values) => Words> = {
  'email-code'(v) {
    // (it's only said here: on the page it would tell anyone who asked whose addresses these are)
    if (v.taken) return { subject: 'Somebody asked to use this address with InFlite', say: ['It’s already on another InFlite account, so nothing has changed.', 'If it was you, sign in to the account that has it, or choose a different address.'], foot: STRANGER };
    if (!/^\d{6}$/.test(v.code ?? '')) throw new Refused('bad_request', 'A letter with a code needs its code.', { field: 'values.code' });
    return { subject: `Your InFlite code is ${v.code}`, title: 'Your InFlite code', code: v.code, say: ['Type it in InFlite to use this address for your account. It works for 30 minutes.', 'Don’t give it to anyone else. Nobody from InFlite will ever ask you for it.'], foot: STRANGER };
  },
  'email-changed'(v) {
    const back = /^[\w.-]{8,200}$/.test(v.code ?? ''), say = ['InFlite now writes to a different address about your account. If you changed it, there’s nothing to do.'];
    // (the code goes after the #, which a browser never sends, so no log can have it)
    return { subject: 'Your InFlite email address was changed', say: [...say, back ? 'If it wasn’t you, put this address back. That signs out every device too. The link works once, for seven days.' : 'If it wasn’t you, see what can get in, and end what isn’t yours.'], go: back ? ['Put this address back', `/undo#${v.code}`] : ACCESS, foot: 'This came here because it was the address on your account until now.' };
  },
  'invited': () => ({ subject: 'Somebody opened an invitation sent to you', say: ['You already have an InFlite account, so there’s no need to make another. Sign in, then open the invitation again to use it.', 'If it wasn’t you, nothing of yours was shown or changed. An invitation opens for anyone who has its link.'], go: ['Sign in', '/signin'], foot: YOURS }),
  'leaving': (v) => going(v, ['Nothing’s been deleted yet. Until then you can open InFlite and keep it, or take a copy of what’s in it.', 'After that everything in it is gone for good.', 'If you didn’t ask for this, keep your account, then see what can get in.']),
  'leaving-soon': (v) => going(v, [`${LAST} If you’ve changed your mind, open InFlite before then and keep it. You can take a copy there too.`]),
  'left': () => ({ subject: 'Your InFlite account has been deleted', say: ['Everything in it has gone, and can’t be brought back.', 'InFlite won’t write to you about it again.'], foot: 'This came here because it was the address on your account.' }),
  'back-code'(v) {
    if (!/^\d{6}$/.test(v.code ?? '')) throw new Refused('bad_request', 'A letter with a code needs its code.', { field: 'values.code' });
    return { subject: `Your InFlite code is ${v.code}`, title: 'Your code to get back in', code: v.code, say: ['Type it in InFlite to get back into your account. It works once, for 15 minutes.', 'Don’t give it to anyone else. Nobody from InFlite will ever ask you for it.'], foot: 'If you didn’t ask for this, you can ignore it. Nobody can get in without the code.' };
  },
  'back-link'(v) {
    const code = partOf(v.code, 'code'), stop = partOf(v.stop, 'stop'), from = v.held ? timeOf(v.ready, v.zone) : null, to = timeOf(v.expires, v.zone);
    return { subject: 'Your way back into InFlite', say: [`Whoever runs InFlite made this for you. ${from ? `It starts working on ${from}, and` : 'It'} works once${to ? `, until ${to}` : ''}.`, 'Don’t send it to anyone else. It opens your account.'], go: ['Get back in', `/welcome/back#${code}`], also: ['If you didn’t ask for it, stop it', `/welcome/stop#${stop}`], foot: YOURS };
  },
  'back-made'(v) {
    const stop = partOf(v.stop, 'stop'), from = v.held ? timeOf(v.ready, v.zone) : null;
    if (v.key) return { subject: 'Someone wants to start your account with a new key', say: [`They’ve been let back in, and have nothing that opens the key your account has. ${from ? `They can start with a new one from ${from}.` : 'They can start with a new one now.'}`, 'If it’s you, there’s nothing to do. If it isn’t, stop them. That signs them out too.'], go: ['Stop it', `/welcome/stop#${stop}`], foot: 'This came here because the account has this address on it.' };
    return { subject: 'Someone made a way into an InFlite account', say: [`Someone who runs InFlite has made a way into the InFlite account with this address. ${from ? `It starts working on ${from}.` : 'It works now.'}`, 'If you asked for it, there’s nothing to do. If you didn’t, stop it.'], go: ['Stop it', `/welcome/stop#${stop}`], foot: 'This came here because the account has this address on it.' };
  },
  'security'(v) {
    // (a notification says "open this", and here that would be the email)
    const body = said(v.body).replace(/\b(open) this\b/gi, '$1 InFlite'), page = PAGES.get(v.url ?? '');
    return { subject: said(v.title) || 'Something about getting in to your InFlite account changed', say: [body || 'If you don’t know why, see what can get in, and end what isn’t yours.'], go: page ? [page, v.url!] : ACCESS, foot: YOURS };
  },
  'running': (v) => ({ subject: said(v.title) || 'Something needs you in InFlite', say: [said(v.body) || 'What it is, and what to do, is in Settings.'], go: ['See how InFlite is running', '/settings/running'], foot: 'This came to you because you run this InFlite.' }),
};

/* ---- laid out ---- */
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// (the app's own colours, from packages/ui/src/tokens.css, written out: a mail app has no stylesheet of ours. Those that
// can't follow a dark screen show the light ones. No pictures, so nothing's fetched and nobody's told it was read)
const DARK = '@media (prefers-color-scheme:dark){.g{background:#0d1020!important}.c{background:#1d2240!important}.i{color:#eef0f7!important}.m{color:#a9afc6!important}.b{background:#2b3154!important}}';
const FONT = 'font-family:Inter,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif';
/** A letter in full, as plain words and as a page. */
function laid(env: Pick<Env, 'ORIGIN'>, w: Words): { subject: string; text: string; html: string } {
  const title = unlinked(w.title ?? w.subject), say = w.say.map(unlinked), url = w.go && linkTo(env, w.go[1]);
  const text = [title, w.code, ...say, w.go && `${w.go[0]}:\n${url}`, w.also && `${w.also[0]}:\n${linkTo(env, w.also[1])}`, w.foot].filter((x) => x).join('\n\n');
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(w.subject)}</title><style>${DARK}</style></head>
<body class="g" style="margin:0;padding:0;background:#f3f1ee"><table role="presentation" class="g" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f1ee"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;text-align:left"><tr><td class="c" style="background:#ffffff;border-radius:20px;padding:32px 28px;${FONT}">
<h1 class="i" style="margin:0 0 16px;font-size:21px;line-height:1.3;font-weight:650;color:#171a18">${esc(title)}</h1>
${w.code ? `<p class="i b" style="margin:0 0 20px;padding:16px;border-radius:14px;background:#f0f0ec;color:#171a18;text-align:center;font:650 32px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:6px">${esc(w.code)}</p>\n` : ''}${say.map((s, i) => `<p class="i" style="margin:0${i < say.length - 1 ? ' 0 12px' : ''};font-size:16px;line-height:1.5;color:#171a18">${esc(s)}</p>`).join('\n')}${w.go ? `
<p style="margin:24px 0 0"><a href="${esc(url!)}" style="display:inline-block;padding:12px 22px;border-radius:99px;background:#b0e52f;color:#10150d;font-size:16px;line-height:1.25;font-weight:650;text-decoration:none">${esc(w.go[0])}</a></p>` : ''}${w.also ? `
<p class="m" style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#5d6460"><a class="m" href="${esc(linkTo(env, w.also[1]))}" style="color:#5d6460">${esc(w.also[0])}</a></p>` : ''}
</td></tr><tr><td class="m" style="padding:16px 28px 0;font-size:13px;line-height:1.5;color:#5d6460;${FONT}">${esc(w.foot)}</td></tr></table>
</td></tr></table></body></html>`;
  return { subject: w.subject, text: `${text}\n`, html };
}

/* ---- its going ---- */
const ONE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/, SOON = 'InFlite is sending too much email just now. Try again in a few minutes.';
const UNSET = new Set(['E_SENDER_NOT_VERIFIED', 'E_SENDER_DOMAIN_NOT_AVAILABLE', 'E_SENDER_DOMAIN_NOT_CONFIGURED', 'E_EMAIL_SENDING_NOT_READY', 'E_RECIPIENT_PLAN_RESTRICTED', 'E_ACCOUNT_SUSPENDED']), NOBODY = new Set(['E_RECIPIENT_SUPPRESSED', 'E_RECIPIENT_NOT_ALLOWED', 'E_DELIVERY_FAILED', 'E_VALIDATION_ERROR']);
/** What to say of one that wasn't sent, for whoever has to tell someone. `source_down`: this InFlite can't send any. */
const why = (code: string): Refused => UNSET.has(code) ? new Refused('source_down', 'InFlite can’t send email yet.') : NOBODY.has(code) ? new Refused('cannot', 'Email can’t reach that address. Check it, or use another.', { field: 'to' })
  : code === 'E_DAILY_LIMIT_EXCEEDED' ? new Refused('slow_down', 'InFlite can’t send any more email today. Try again tomorrow.', { retry: 3600 }) : code === 'E_RATE_LIMIT_EXCEEDED' ? new Refused('slow_down', SOON, { retry: 300 }) : new Refused('busy', 'The email couldn’t be sent just now. Try again in a few minutes.', { retry: 60 });
/** Sends one, or refuses with what went wrong. What might only be a moment's trouble is tried again, since hearing twice is better than not hearing; all of it is done well within the 30 seconds the front door waits. */
export async function posted(env: Env, l: Letter, { waits = [400, 2000], most = 8000 }: { waits?: number[]; most?: number } = {}): Promise<void> {
  if (l.to.length > 320 || !ONE.test(l.to)) throw new Refused('bad_request', 'That isn’t an email address.', { field: 'to' });
  const m = { from: { email: `noreply@${domainOf(env)}`, name: 'InFlite' }, to: l.to, ...laid(env, WORDS[l.kind](l.values)) };
  for (let i = 0; ; i++) {
    let t: ReturnType<typeof setTimeout> | undefined; if (!env.EMAIL) { broke(`notice:${l.kind}`, { name: 'NoEmail' }); throw why('E_EMAIL_SENDING_NOT_READY'); }
    try { await Promise.race([env.EMAIL.send(m), new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('no answer')), most); })]); return; } catch (e) {
      const no = why(String((e as { code?: unknown } | null)?.code ?? '')); if (i < waits.length && (no.code === 'busy' || no.message === SOON)) { await new Promise((f) => setTimeout(f, waits[i])); continue; }
      broke(`notice:${l.kind}`, e); throw no;
    } finally { clearTimeout(t); }
  }
}
export const noticeViews: Pick<Handlers<'mail', Env>, 'mail.notice'> = { 'mail.notice': async (c) => { await posted(sentFrom(c.env, c.origin), c.body); return { ok: true }; } };
