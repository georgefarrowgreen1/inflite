import {mountApp} from "/organise/releases/4.37.1/app.js";
export const CONTRACT=1;
export const BUILD='4.37.1';
export const NEWS="See overlapping events and find a gap for your next one.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
