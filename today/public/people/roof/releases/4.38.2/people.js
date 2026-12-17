import {mountApp} from "/organise/releases/4.38.2/app.js";
export const CONTRACT=1;
export const BUILD='4.38.2';
export const NEWS="Review invalid phone numbers before saving or importing contacts.";
export const SECTIONS=[["contacts", "Contacts"]];
export const mount=(root,F)=>mountApp(root,F,'people');
