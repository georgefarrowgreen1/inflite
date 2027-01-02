// One of the web's sheets, opened from a page the app draws, and shut when something in it leads somewhere else: on the web it goes with its page.
import type { ComponentChildren } from 'preact'; import { useEffect, useRef } from 'preact/hooks';
import { at as where } from '../router.ts';
import { sheet as open } from './wires.tsx';

function Till({ shut, children }: { shut: () => void; children: ComponentChildren }) { const from = useRef(where.value.path); useEffect(() => { if (where.value.path !== from.current) shut(); }, [where.value.path]); return <>{children}</>; }
export const sheet = (made: (shut: () => void) => ComponentChildren) => open((shut) => <Till shut={shut}>{made(shut)}</Till>);
