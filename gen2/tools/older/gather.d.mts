import type { Area } from './index.mjs';
export function areas(at?: string): Promise<Record<string, Area>>; export function mark(at?: string): string; export function listed(names: string[], made: string): string;
