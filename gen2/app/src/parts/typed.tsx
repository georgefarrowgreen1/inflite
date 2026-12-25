// Words in Settings that are kept as they're typed, with no button: at a pause, on leaving the field, and on leaving the
// page, or putting it away. What's been typed is never lost to an answer that comes back meanwhile, or to one that doesn't come.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Field, Stack, say, type FieldProps } from '@inflite/ui';
import { failed, online, type CallFailed } from '../data.ts';
import { Trouble } from './doing.tsx';

export function Typed({ had, save, onType, what, ...field }: Omit<FieldProps, 'value' | 'onInput' | 'onEnter' | 'error'> & { /** begins a sentence, for when it couldn't be kept and the field has gone: "Your signature" */ what: string; /** as it's kept */ had: string; save: (v: string) => Promise<unknown>; /** hears it as it's typed */ onType?: (v: string) => void }) {
  const [v, show] = useState(had), [error, fail] = useState<CallFailed | null>(null), now = useRef(v), kept = useRef(had), going = useRef(false), inIt = useRef(false), here = useRef(true), t = useRef<ReturnType<typeof setTimeout>>(undefined), saving = useRef(save), last = useRef(had); saving.current = save; last.current = had;
  const put = (x: string) => { now.current = x; show(x); onType?.(x); };
  // (as it was tidied when it was kept, once they've left it: that can be before the answer comes)
  const tidy = () => { if (here.current && !inIt.current && now.current === kept.current && kept.current !== last.current) { kept.current = last.current; put(last.current); } };
  // (one at a time and the latest last, however quickly it's typed)
  const flush = async () => {
    clearTimeout(t.current); if (going.current) return; going.current = true;
    try { while (now.current !== kept.current) { const x = now.current; await saving.current(x); kept.current = x; } if (here.current) fail(null); } catch (e) { const f = failed(e); if (here.current) fail(f); else say(`${what} wasn’t changed. ${f.message}`); } finally { going.current = false; tidy(); }
  };
  useEffect(() => { here.current = true; const away = () => { if (document.visibilityState === 'hidden') void flush(); }; document.addEventListener('visibilitychange', away); return () => { here.current = false; document.removeEventListener('visibilitychange', away); void flush(); }; }, []);
  // (changed on another device, or tidied as it was kept: shown, unless it's being typed in or has something that isn't kept)
  useEffect(() => { if (inIt.current || going.current || now.current !== kept.current) return; kept.current = had; if (now.current !== had) put(had); }, [had]);
  useEffect(() => { if (online.value && error?.code === 'offline') void flush(); }, [online.value]);
  return <div onFocusIn={() => { inIt.current = true; }} onFocusOut={() => { inIt.current = false; void flush(); }}><Stack gap={2}>
    <Field {...field} value={v} onInput={(x) => { put(x); clearTimeout(t.current); t.current = setTimeout(() => { void flush(); }, 900); }} /><Trouble of={error} /></Stack></div>;
}
