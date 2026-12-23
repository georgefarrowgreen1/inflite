// Something that would be lost if the page went: being recorded, going up, being sent. The browser asks before it closes the
// page, and InFlite doesn't open itself again (../load.ts), until it's done.
import { useEffect } from 'preact/hooks';

/** While `on`. (Only then: a page that always asks isn't listened to.) */
export function useInHand(on: boolean): void { useEffect(() => { if (!on) return; const stay = (e: Event) => { e.preventDefault(); }; addEventListener('beforeunload', stay); return () => removeEventListener('beforeunload', stay); }, [on]); }
