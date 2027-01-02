// One of the web's sheets, opened from a page the app draws, and shut when something in it leads somewhere else: on the web it goes with its page, and here it would stay over the next one.
import type { ComponentChildren } from 'preact'; import { useEffect, useRef } from 'preact/hooks';
import { at as where } from '../router.ts';
import { sheet as open } from './wires.tsx';

export function Till({ shut, children }: { shut: () => void; children: ComponentChildren }) { const now = where.value.path.split('?')[0], from = useRef(now); useEffect(() => { if (now !== from.current) shut(); }, [now]); return <>{children}</>; }
export const sheet = (made: (shut: () => void) => ComponentChildren) => open((shut) => <Till shut={shut}>{made(shut)}</Till>);
