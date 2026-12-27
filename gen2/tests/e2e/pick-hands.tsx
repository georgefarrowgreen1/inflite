// Choosing a file (app/src/parts/pick.tsx) over the app as it is, in each of the ways it's asked for. It's hands.ts with one thing more:
// choosing({ kinds: ['.fit'], several: true }), and `chose` is what was given. It never ships.
import './hands.ts';
import { render } from 'preact';
import { FilePick } from '../../app/src/parts/pick.tsx';

interface Asked { accept?: string; several?: boolean; most?: number; kinds?: string[]; own?: boolean; reads?: boolean; space?: string }
const at = document.body.appendChild(document.createElement('div')), close = () => render(null, at);
function choosing({ several, ...asked }: Asked) { globalThis.chose = null; const given = (all: { title: string }[]) => { globalThis.chose = all.map((x) => x.title); close(); }; close(); render(several ? <FilePick {...asked} several={given} onClose={close} /> : <FilePick {...asked} onPick={(f) => given([f])} onClose={close} />, at); }
declare global { var choosing: (asked: Asked) => void; var chose: string[] | null }
globalThis.choosing = choosing;
