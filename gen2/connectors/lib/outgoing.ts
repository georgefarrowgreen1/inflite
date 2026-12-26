// Sending through someone's own mail server, and what to tell them when it won't.
import { Refused, SignedOut, TryLater, type Api } from '@inflite/contract';
import { SmtpError, envelope, smtpSend, type Login } from '@inflite/server/smtp.ts';

/** Port 465 first, where it's private from the start, then 587: some servers only have the one. */
export async function sendBy(api: Api, host: string, login: Login, raw: Uint8Array) {
  const m = envelope(raw); if (!m.from || !m.to.length) throw new Refused('cannot', 'It isn’t addressed to anyone.');
  for (const port of [465, 587]) {
    try {
      const { refused } = await smtpSend(await api.connect(host, port), { login, from: m.from, to: m.to, raw: m.raw });
      if (refused.length) api.log(refused.length === 1 ? 'One address wasn’t accepted. Everyone else was sent it.' : `${refused.length} addresses weren’t accepted. Everyone else was sent it.`); return;
    } catch (e) {
      // (nothing was said on a connection that never opened, so there's no harm in trying the other)
      if (port === 465 && (e instanceof TryLater || (e instanceof SmtpError && e.kind === 'lost' && !e.maybe))) continue;
      if (!(e instanceof SmtpError)) throw e;
      if (e.maybe) throw new Refused('cannot', 'InFlite couldn’t confirm it was sent. Look in your Sent folder before you send it again.');
      if (e.kind === 'signed-out') throw new SignedOut(); if (e.kind !== 'refused') throw new TryLater(120, 'the outgoing mail server isn’t answering');
      throw new Refused('cannot', e.code === 552 ? 'It’s too big for your mail service. Send fewer files, or share them from Files.' : e.code >= 550 ? 'Your mail service wouldn’t send it. Check the addresses.' : 'Your mail service wouldn’t send it.');
    }
  }
}
