import {mountApp} from '/organise/app.js';
export const CONTRACT=1;
export const BUILD='4.38.1';
export const NEWS="Review suggested ride times and keep changes in a draft.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
