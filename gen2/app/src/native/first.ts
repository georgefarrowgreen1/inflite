// What the first time's last steps say of themselves, for the app's own page of them (welcome.tsx here). What's pressed is still the web page's to do (../screens/welcome.tsx), which has its steps in its own hands. Only once somebody's in: nothing before that is said here.
import { signal } from '@preact/signals'; import { useEffect } from 'preact/hooks';

export type FirstSays = { is: 'back'; device: boolean; key: boolean; trusted: boolean; /** to one of its own steps, or on */ to: (s: 'back-device' | 'back-key' | 'back-trust' | 'day') => void }
  | { is: 'day'; home?: string; /** those that are connected. Undefined: they can't be */ calendars?: string[]; morning?: string; open: (s: 'home' | 'calendar' | 'morning') => void; next: string; go: () => void };
export const firstly = signal<FirstSays | null>(null);
/** Says it for as long as that step's here. */
export function useFirstly(x: FirstSays | null): void { useEffect(() => { firstly.value = x; }); useEffect(() => () => { firstly.value = null; }, []); }
