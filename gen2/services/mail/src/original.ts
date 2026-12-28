// A message exactly as it came, to keep: always as a download, and never shown.
import { isSecret, outsider } from './secret.ts';
import { Refused } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import { attachmentDisposition } from '../reader/attachment-export.js';
import { isGen1 } from './gen1box.ts';
import { usesGen1 } from './old/index.ts';
import { messageOf } from './store.ts';
import { keyOf, type Env } from './env.ts';

/** What it's about, as a file's name on any computer. */
const nameOf = (subject: string) => `${subject.replace(/[\x00-\x1f\x7f\\/:*?"<>|]/g, '_').slice(0, 120).replace(/^[.\s]+|[.\s]+$/g, '') || 'Message'}.eml`;
export const originalViews: Pick<Handlers<'mail', Env>, 'mail.original'> = {
  'mail.original': async (c) => {
    const { env, params: { id } } = c, m = await messageOf(env.DB, c.mine, id);
    if (!m && isGen1(id) && await usesGen1(env, c.actor)) throw new Refused('cannot', 'That one’s still in the older InFlite. Save it from there.');
    if (m && outsider(c.actor) && isSecret(m.subject)) throw new Refused('not_found');
    const got = m?.raw ? await env.MAIL.get(keyOf.raw(c.mine, id)) : null; if (!m || !got) throw new Refused('not_found');
    return new Response(got.body, { headers: { 'content-type': 'message/rfc822', 'content-length': String(got.size), 'content-disposition': attachmentDisposition(nameOf(m.subject), 'attachment'), 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-resource-policy': 'same-origin', 'content-security-policy': "default-src 'none'; sandbox" } });
  },
};
