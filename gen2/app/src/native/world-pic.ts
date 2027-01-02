// The picture of Astra's world, which the app puts behind her pages and has to be sent: her front page's, and those before and after a ride. Sent once to an app, by whichever of them comes first.
import { useEffect } from 'preact/hooks';
import { me, online } from '../data.ts';
import { ask } from '../native.ts';
import { files } from '../screens/astra/files.ts';
import { WORLD } from './astra-paper.ts';

let sent = '';
/* (the app keeps nothing of whoever's gone, so it's to be sent again, and to the same person too) */
me.subscribe((now) => { if (!now) sent = ''; });
/** Larger than a face, as it's the whole of what's behind a page, and as good as it can be in what the app takes. */
async function sendWorld(account: string, src: string): Promise<void> {
  if (sent === account) return; sent = account;
  try {
    const all = await createImageBitmap(await (await fetch(src)).blob()), w = Math.min(all.width, all.height * .68), k = Math.min(1, 960 / all.height), c = new OffscreenCanvas(Math.round(w * k), Math.round(all.height * k)); c.getContext('2d')!.drawImage(all, (all.width - w) / 2, 0, w, all.height, 0, 0, c.width, c.height); all.close();
    for (const quality of [.8, .65, .5, .35]) { const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer()); if (b.length > 148_000) continue; let text = ''; for (let i = 0; i < b.length; i += 8192) text += String.fromCharCode(...b.subarray(i, i + 8192)); await ask('native.pic', { key: WORLD, jpeg: btoa(text) }); return; }
  } catch { sent = ''; }
}
/** (one that couldn't be had with no connection is asked for again once there is one) */
export const useWorld = (): void => { const who = me.value?.account, src = files?.coast, on = online.value; useEffect(() => { if (who && src) void sendWorld(who, src); }, [who, src, on]); };
