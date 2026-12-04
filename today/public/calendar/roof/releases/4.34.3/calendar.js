import {mountApp} from "/organise/releases/4.34.3/app.js";
export const CONTRACT=1;
export const BUILD='4.34.3';
export const NEWS="Calendar switches days faster. Offline edits and deletions are easier to recover in Calendar, Notes and People.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
