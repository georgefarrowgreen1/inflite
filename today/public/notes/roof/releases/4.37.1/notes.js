import {mountApp} from "/organise/releases/4.37.1/app.js";
export const CONTRACT=1;
export const BUILD='4.37.1';
export const NEWS="Track open items, paste lists and hide completed tasks.";
export const SECTIONS=[["all", "All notes"]];
export const mount=(root,F)=>mountApp(root,F,'notes');
