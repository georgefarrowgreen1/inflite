import {mountApp} from "/organise/releases/4.38.1/app.js";
export const CONTRACT=1;
export const BUILD='4.38.1';
export const NEWS="Browse topics and resume pending edits when you return.";
export const SECTIONS=[["all", "All notes"]];
export const mount=(root,F)=>mountApp(root,F,'notes');
