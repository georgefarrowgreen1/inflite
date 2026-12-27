// The pictures there are of something they've done, by name. By themselves, so that a sheet can have them before what draws them has come (./shots.ts).
export type Look = 'edge' | 'centre' | 'list' | 'corners' | 'words';
export const LOOKS: readonly { value: Look; label: string }[] = [{ value: 'edge', label: 'Edge' }, { value: 'centre', label: 'Centre' }, { value: 'list', label: 'List' }, { value: 'corners', label: 'Corners' }, { value: 'words', label: 'Words' }];
