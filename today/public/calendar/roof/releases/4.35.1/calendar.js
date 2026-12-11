import {mountApp} from "/organise/releases/4.35.1/app.js";
export const CONTRACT=1;
export const BUILD='4.35.1';
export const NEWS="See scheduled rides in Calendar and turn a note into an event draft. Clearer lists across Calendar, Notes and People.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
