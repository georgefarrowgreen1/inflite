// The page in the order someone wants it: each part up or down, or off. The weather now, official warnings and their places are always there.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Hidden, Label, RoundButton, Row, Rows, Sheet, Stack, Switch, Text } from '@inflite/ui';
import type { Read } from '../../data.ts';
import { Trouble, useLatest } from '../../parts/doing.tsx';
import { NeedsConnection, Ready } from '../../parts/state.tsx';
import { PARTS, arranged, moved, placed, turned, type Page, type PartId } from '../../parts/weather/page.ts';
import { keep } from './keep.ts';

/** `read`: what the account has, which is waited for, so that nothing's moved from how it isn't. None with nobody signed in. */
export function ArrangeSheet({ page, read, onClose }: { page: Page | null; read?: Read<unknown>; onClose: () => void }) {
  const save = useLatest((p: { is: Page }) => keep({ page: p.is })), now = save.shown ? save.shown.is : page, { main, side } = placed(now), off = now?.off ?? [], [said, tell] = useState(''), box = useRef<HTMLDivElement>(null), went = useRef<string | null>(null);
  // (what was pressed goes with its part, and so does the focus. At an end it's the other way that can still be pressed)
  useEffect(() => { const to = went.current; if (!to) return; went.current = null; const all = [...box.current!.querySelectorAll<HTMLButtonElement>('button[aria-label]')], own = all.find((x) => x.ariaLabel === to); (own?.disabled ? all.find((x) => x.ariaLabel === to.replace(/ (up|down)$/, (w) => w === ' up' ? ' down' : ' up')) : own)?.focus(); });
  const move = (x: PartId, by: -1 | 1) => { const next = moved(now, x, by), of = placed(next), all = [of.main, of.side].find((c) => c.includes(x))!.filter((y) => !off.includes(y)); went.current = `Move ${PARTS[x]} ${by < 0 ? 'up' : 'down'}`; save.put({ is: next }); tell(`${PARTS[x]} is ${all.indexOf(x) + 1} of ${all.length}`); };
  // (the iPhone app says where one was put down, instead of a place at a time: `to` is among those that are shown)
  const put = (x: PartId, to: number) => { let p = now; for (let n = 0; n < 20; n++) { const { main, side } = arranged(p), i = (main.includes(x) ? main : side).indexOf(x); if (i < 0 || i === to) break; p = moved(p, x, to > i ? 1 : -1); } if (p && p !== now) save.put({ is: p }); };
  const list = (ids: PartId[]) => { const on = ids.filter((x) => !off.includes(x)); return <Rows>{ids.map((x) => <Row key={x} wrap title={PARTS[x]} end={<>{!off.includes(x) && <><RoundButton glyph="up" kind="plain" label={`Move ${PARTS[x]} up`} disabled={on[0] === x} onClick={() => move(x, -1)} /><RoundButton glyph="down" kind="plain" label={`Move ${PARTS[x]} down`} disabled={on.at(-1) === x} onClick={() => move(x, 1)} /></>}<Switch label={`Show ${PARTS[x]}`} on={!off.includes(x)} onChange={(yes) => save.put({ is: turned(now, x, yes) })} /></>} />)}</Rows>; };
  return <Sheet title="Arrange this page" onClose={onClose}>{read && read.data === undefined ? <Ready of={read} what="How it’s arranged" lines={6}>{() => null}</Ready> : <div ref={box}><Stack><Text>Move what you look at most to the top, and turn off what you don’t want. The weather now and official warnings are always first.</Text><NeedsConnection>Changing these needs a connection.</NeedsConnection><Trouble of={save.error} />
    {list(main)}<div><Label>Beside those on a computer, after them on a phone</Label>{list(side)}</div>{!!(now?.order.length || off.length) && <Button onClick={() => { save.put({ is: { order: [], off: [] } }); tell('It’s as it usually is'); }}>Put it back as it was</Button>}<Hidden live>{said}</Hidden><span hidden data-order onInput={(e) => { const [x, to] = (e.currentTarget.dataset.to ?? '').split(':'); put(x as PartId, Number(to)); }}></span></Stack></div>}</Sheet>;
}
