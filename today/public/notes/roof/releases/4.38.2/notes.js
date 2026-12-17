import {mountApp} from "/organise/releases/4.38.2/app.js";
export const CONTRACT=1;
export const BUILD='4.38.2';
export const NEWS="Checklist controls now identify the item you are changing.";
export const SECTIONS=[["all", "All notes"]];
export const mount=(root,F)=>mountApp(root,F,'notes');
