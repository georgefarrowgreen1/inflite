// "Share" in another app, with InFlite chosen: a form posted to /share (app/public/manifest.webmanifest), which the service worker answers so that nothing in it leaves the device
// (public/sw.js). It's put by for the page to ask about (parts/shared-here.ts, parts/shared.tsx), and the page is opened. Nothing else is done with it.
//
// Any site can post a form here, so what's in one is only ever words and files somebody's shown: it can't choose for them. One from another site's page isn't taken at all where the browser
// says that's where it's from.
import { SHARED, WHAT, fileAt, letGo, type Came, type What } from './parts/shared-here.ts';

export interface ShareDeps { /** whoever's signed in here */ whose(): Promise<string | undefined>; /** how much room there is for InFlite here, in bytes */ room(): Promise<number>; now(): number; own: string }
/** The most that's kept of its words. */
const MOST = { title: 500, text: 100_000, url: 4000, files: 100 };
const words = (x: FormDataEntryValue | null, most: number) => typeof x === 'string' ? x.replaceAll('\u0000', '').trim().slice(0, most) : '';
/** Whether another site's page sent it. (An app is no site: a phone may say which one it was) */
export const elsewhere = (from: string, own: string) => /^https?:/.test(from) && new URL(from).origin !== own;

/** One at a time: a second takes the place of the first. Without `here`, nothing's left. */
export const takeIn = (d: ShareDeps) => async (r: Pick<Request, 'formData' | 'referrer'>): Promise<Came> => {
  if (elsewhere(r.referrer, d.own)) return 'lost'; const who = await d.whose(); if (!who) return 'out';
  let form: FormData; try { form = await r.formData(); } catch { return 'lost'; }
  const files = form.getAll('files').filter((f): f is File => typeof f !== 'string' && f.size > 0).slice(0, MOST.files), title = words(form.get('title'), MOST.title), text = words(form.get('text'), MOST.text), url = words(form.get('url'), MOST.url);
  if (!files.length && !title && !text && !url) return 'none';
  // (what it was, and what's to go up from here, may both be on the device for a moment)
  await letGo(); if (files.reduce((n, f) => n + f.size, 0) * 2 > await d.room()) return 'full';
  try {
    const c = await caches.open(SHARED); for (const [i, f] of files.entries()) await c.put(fileAt(i), new Response(f));
    // (last, so that half of one is never taken for the whole)
    const what: What = { who, at: d.now(), title, text, url, files: files.map((f) => ({ name: f.name || 'File', type: f.type, size: f.size })) }; await c.put(WHAT, new Response(JSON.stringify(what))); return 'here';
  } catch { await letGo().catch(() => {}); return 'full'; }
};
