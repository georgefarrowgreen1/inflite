import {mountApp} from "/organise/releases/4.37.1/app.js";
export const CONTRACT=1;
export const BUILD='4.37.1';
export const NEWS="Find possible duplicates and copy contact details.";
export const SECTIONS=[["contacts", "Contacts"]];
export const mount=(root,F)=>mountApp(root,F,'people');
