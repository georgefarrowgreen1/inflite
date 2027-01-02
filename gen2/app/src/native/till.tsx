// One of the web's sheets, shut when something in it leads somewhere else: on the web it goes with its page, and here it would stay over the next one.
import type { ComponentChildren } from 'preact'; import { useEffect, useRef } from 'preact/hooks'; import { at as where } from '../router.ts';
export function Till({ shut, children }: { shut: () => void; children: ComponentChildren }) { const now = where.value.path.split('?')[0], from = useRef(now); useEffect(() => { if (now !== from.current) shut(); }, [now]); return <>{children}</>; }
