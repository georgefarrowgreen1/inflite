import {mountApp} from "/organise/releases/4.36.1/app.js";
export const CONTRACT=1;
export const BUILD='4.36.1';
export const NEWS="Customise your view from InFlite Settings.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
