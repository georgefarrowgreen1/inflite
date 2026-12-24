// The orb, as large as it is anywhere, at rest and while Ask is busy.
import { useState } from 'preact/hooks';
import { Button, Line, Orb, Stack } from '../src/index.ts';
import type { Views } from './all.ts';

function Sizes() { const [busy, set] = useState(false); return <Stack><Orb size="large" busy={busy} /><Line><Orb size="medium" busy={busy} /><Orb /></Line><Button onClick={() => set(!busy)}>{busy ? 'Done' : 'Ask'}</Button></Stack>; }
export const views: Views = { sizes: Sizes };
