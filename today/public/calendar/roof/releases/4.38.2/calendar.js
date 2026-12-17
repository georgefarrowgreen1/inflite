import {mountApp} from "/organise/releases/4.38.2/app.js";
export const CONTRACT=1;
export const BUILD='4.38.2';
export const NEWS="Keep the right dates when switching between timed and all-day events.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
