// The owner's email: what's gone wrong, and what's right again. It goes by Cloudflare's own sending, straight from here, so that it's
// sent when nothing of InFlite's is working.
import { broke, type Env } from './env.ts';
import { within } from './out.ts';
import type { Note } from './tell.ts';

const WAIT = 10e3, FOOT = 'This came to you because you run this InFlite.';
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
// (laid out as InFlite's own letters are, services/mail/src/notices.ts, with the app's colours written out: a mail app has no stylesheet of ours. No pictures, so nothing's fetched)
const DARK = '@media (prefers-color-scheme:dark){.g{background:#0d1020!important}.c{background:#1d2240!important}.i{color:#eef0f7!important}.m{color:#a9afc6!important}}', FONT = 'font-family:Inter,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif';
export function letter(env: Pick<Env, 'OWN'>, n: Pick<Note, 'title' | 'body' | 'at' | 'begun' | 'over'>): { subject: string; text: string; html: string } {
  const say = [n.body, n.begun && 'It’s on the status page now. If you know more, write an update there.'].filter((x): x is string => !!x), url = env.OWN + n.at, go = n.over ? 'See what happened' : n.begun ? 'See what’s happening' : 'Open the status page';
  return { subject: n.title, text: `${[n.title, ...say, `${go}:\n${url}`, FOOT].join('\n\n')}\n`, html: `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(n.title)}</title><style>${DARK}</style></head>
<body class="g" style="margin:0;padding:0;background:#f3f1ee"><table role="presentation" class="g" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f1ee"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;text-align:left"><tr><td class="c" style="background:#ffffff;border-radius:20px;padding:32px 28px;${FONT}">
<h1 class="i" style="margin:0 0 16px;font-size:21px;line-height:1.3;font-weight:650;color:#171a18">${esc(n.title)}</h1>
${say.map((s) => `<p class="i" style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#171a18">${esc(s)}</p>`).join('\n')}
<p style="margin:24px 0 0"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;border-radius:99px;background:#b0e52f;color:#10150d;font-size:16px;line-height:1.25;font-weight:650;text-decoration:none">${go}</a></p>
</td></tr><tr><td class="m" style="padding:16px 28px 0;font-size:13px;line-height:1.5;color:#5d6460;${FONT}">${FOOT}</td></tr></table>
</td></tr></table></body></html>` };
}
/** Sends the owner one, and says whether it went. One that didn't stays in `tell`, which is how the page knows to say so: an email can't. */
export async function post(env: Env, n: Note): Promise<boolean> {
  try { await within(WAIT, () => env.EMAIL.send({ from: { email: env.FROM, name: 'InFlite Status' }, to: env.OWNER_EMAIL, ...letter(env, n) })); return true; } catch (e) { broke('email', e); return false; }
}
