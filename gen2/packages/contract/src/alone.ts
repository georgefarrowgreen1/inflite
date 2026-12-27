// An app that also has an address of its own, by itself: weather.inflite.ai. It's this same InFlite with nothing else round it, so an
// address there is either one of these or InFlite's, and the front door and the app have to agree which.
//   staysAlone('weather', '/weather/map')   true      staysAlone('weather', '/people')   false: that opens InFlite
export type Alone = 'weather';
/** Getting in and back in, for anyone who asks for it there. (Joining is InFlite's: there's more to choose than one app has. So are the pages about it.) */
const WITH = ['', 'welcome', 'signin', 'recover', 'undo'];
export const staysAlone = (app: Alone, path: string): boolean => { const first = path.split('/')[1] ?? ''; return first === app || WITH.includes(first); };
