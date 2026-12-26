// Where a workout can be sent, which file each takes, and what to do with it once it's there. Pure (send.tsx is the sheet).
import type { Workout } from '@inflite/contract';

export type To = 'garmin' | 'wahoo' | 'zwift' | 'erg' | 'mrc';
export interface Sent { name: string; as: 'fit' | 'zwo' | 'erg' | 'mrc'; about?: string; /** it's taken from another app on the same phone */ share?: boolean; steps: (hands: boolean) => string[] }
export const TO: Record<To, Sent> = {
  garmin: { name: 'A Garmin', as: 'fit', about: 'Do this on a computer, with its cable.', steps: () => ['Download the file', 'Plug your Garmin in', 'Copy the file into its Garmin › NewFiles folder', 'Unplug it. The workout is under Training › Workouts.'] },
  wahoo: { name: 'A Wahoo', as: 'fit', share: true, about: 'Do this on the phone that has the Wahoo app.', steps: (hands) => [hands ? 'Share the file, and choose the Wahoo app' : 'Download the file, then open it in the Wahoo app', 'The app sends it on to your ELEMNT', 'It’s there under Workouts'] },
  zwift: { name: 'Zwift', as: 'zwo', about: 'Do this on the computer you use Zwift on.', steps: () => ['Download the file', 'Put it in Documents › Zwift › Workouts, in the folder with a number for its name', 'Open Zwift again. It’s under Custom Workouts.'] },
  erg: { name: 'Another app, in watts', as: 'erg', share: true, about: 'An .erg file. Its watts are worked out from your FTP.', steps: (hands) => [hands ? 'Share the file, and choose the app' : 'Download the file', 'Open it from the app, where it says Import'] },
  mrc: { name: 'Another app, as shares of your FTP', as: 'mrc', share: true, about: 'An .mrc file. The app works out the watts.', steps: (hands) => [hands ? 'Share the file, and choose the app' : 'Download the file', 'Open it from the app, where it says Import'] },
};
/** Zwift has rides and runs, and a trainer only rides. */
export const kindsFor = (sport: Workout['sport']): To[] => sport === 'ride' ? ['garmin', 'wahoo', 'zwift', 'erg', 'mrc'] : sport === 'run' ? ['garmin', 'wahoo', 'zwift'] : ['garmin', 'wahoo'];
