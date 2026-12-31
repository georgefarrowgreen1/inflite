import { inApp } from './in-app.ts';
/** Where somebody who said no to it can say yes: “Allow it in …”. */
export const allowedIn = () => inApp() ? 'Settings, under InFlite' : 'your browser’s settings';
