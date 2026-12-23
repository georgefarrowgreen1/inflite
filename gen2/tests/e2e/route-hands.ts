// The app with a hold on it for tests, and on a session's route, which other screens put in themselves: globalThis.showUsed(id).
import './hands.ts'; import { h, render } from 'preact';

const showUsed = async (by: string) => { const { Used } = await import('../../app/src/screens/fitness/routes/used.tsx'); document.getElementById('used')?.remove(); const box = document.createElement('div'); box.id = 'used'; document.querySelector('main')!.appendChild(box); render(Used && h(Used, { by }), box); };
declare global { var showUsed: (by: string) => Promise<void> } globalThis.showUsed = showUsed;
