// The one key that finds or does anything: Ctrl and K, and Command and K on a Mac, where Ctrl+K belongs to whatever's being written in.
export const MAC = /Mac|iP/.test(navigator.platform);
/** (a letter that's being written has it already, for a link) */
export const finds = (e: KeyboardEvent) => /^k$/i.test(e.key) && (MAC ? e.metaKey : e.ctrlKey) && !e.altKey && !e.shiftKey && !e.defaultPrevented;
