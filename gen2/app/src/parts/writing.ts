// What the page for writing works out for itself: whether a file's been forgotten, whose signature goes, and what each of
// this person's addresses is called. Pure, like the rest of Mail's thinking in ./mail.ts.
import type { AnswerOf } from '@inflite/contract';
import { plain, type Who } from './mail.ts';

type Address = AnswerOf<'mail.addresses'>['addresses'][number];

// (theirs, or none at all: "the plan you attached", "thanks for the attachment", "no attachment", "attached to the wall")
const NOT = /\b(?:you(?:[’']ve| have)?|your|their|his|her|no|without(?: an?| the)?) (?:attached|attachments?|enclosed)\b|\bthank(?:s| you)(?: \w+)? for (?:the|your|those|these|that)(?: \w+)? attachments?\b|\b(?:attached|attachment) to (?!this|the (?:e-?mail|message|letter)\b)/gi;
const SAYS = /\b(?:attached|attaching|attachments?|(?:i|we) attach|(?:i|we)(?:[’']ve| have)? enclosed?|(?:find|is|are) enclosed|enclosed (?:is|are|you))\b/i;
/** Whether someone's own words say there's a file with them. What they've quoted from somebody else doesn't. */
export const mentionsFile = (text: string) => SAYS.test(text.split('\n').filter((l) => !/^\s*>/.test(l)).join('\n').replace(NOT, ' '));

/** What goes under the words from an address: its own signature, or the one for all of them. (Mail puts it there itself, by the same rule.) */
export const signatureOf = (a: Pick<Address, 'signature'> | undefined, all: string) => (a?.signature.trim() ? a.signature : all).replace(/\r\n?/g, '\n').trimEnd();
/** It's been typed already, so it isn't put there twice. */
export const signedAlready = (text: string, signature: string) => { const words = text.replace(/\r\n?/g, '\n').trimEnd(); return words === signature || words.endsWith(`\n${signature}`); };
/** One of theirs in a list to send from: by its name too, when they've given it one. */
export const fromName = (a: Pick<Address, 'address' | 'name' | 'state'>) => `${plain(a.name) ? `${plain(a.name)}, ` : ''}${a.address}${a.state === 'signed-out' ? ' (signed out)' : ''}`;

/** The part before the @ of a new address on their own domain, as it'll be; they may have typed all of it. */
export const homeName = (s: string, domain: string) => { const t = s.trim().toLowerCase(); return t.endsWith(`@${domain}`) ? t.slice(0, -domain.length - 1) : t; };
/** Why it can't be one; empty when it can. */
export const homeWrong = (name: string, domain: string, had: string[]) => !name ? 'Type a name first.' : /@/.test(name) ? `It has to be at ${domain}.` : !/^[a-z0-9._-]+$/.test(name) ? 'Use letters, numbers, full stops and dashes.' : name.length > 64 ? 'Use 64 letters at most.' : !/^[a-z0-9](?:.*[a-z0-9])?$/.test(name) ? 'Begin and end with a letter or a number.' : name.includes('..') ? 'Two dots can’t be next to each other.' : had.includes(`${name}@${domain}`) ? `You already have ${name}@${domain}.` : '';
/** Who to offer as someone's name is typed: whoever's name has a word beginning like it, or whose address does. Nobody who's in it already. */
export function offered(known: Who[], typed: string, had: Who[]): Who[] { const s = typed.trim().toLowerCase(), there = new Set(had.map((w) => w.address.toLowerCase())); return !s ? [] : known.filter((w) => !there.has(w.address.toLowerCase()) && (w.address.toLowerCase().startsWith(s) || ` ${w.name.toLowerCase()}`.includes(` ${s}`))).slice(0, 6); }
