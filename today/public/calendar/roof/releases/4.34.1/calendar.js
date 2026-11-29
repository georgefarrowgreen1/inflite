import {mountApp} from "/organise/releases/4.34.1/app.js";
export const CONTRACT=1;
export const BUILD='4.34.1';
export const NEWS="Fitness route links open the route planner. Linked Calendar events can open an active Atlas ride plan.";
export const SECTIONS=[["week", "Week"], ["agenda", "Month"]];
export const mount=(root,F)=>mountApp(root,F,'calendar');
