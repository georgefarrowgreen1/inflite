// The Library's rows and a file's main button (../src/more/library.tsx), in every state.
import { useState } from 'preact/hooks';
import { FileLink, Line, Rows, Shelf, Stack } from '../src/index.ts';
import type { Views } from './all.ts';

function Picking() {
  const [on, set] = useState(true);
  return <Rows><Shelf glyph="note" name="Boiler engineer" detail="What he said" end="Note" pick={{ on, onChange: set }} /><Shelf glyph="file" name="Boiler warranty" end="File" pick={{ on: false, onChange: () => {} }} /><Shelf glyph="list" name="Club kit" end="List" pick={{ on: false, onChange: () => {}, no: 'You can look at this, but not change it' }} /></Rows>;
}
export const views: Views = {
  shelf: () => <Rows><Shelf glyph="note" name="Boiler engineer" detail="What he said" end="Note" href="#note" /><Shelf glyph="note" name="Present ideas" detail="Only your devices can open this" end="Note" sealed href="#sealed" /><Shelf glyph="folder" name="House" detail="1 thing" end="Folder" href="#folder" on /><Shelf glyph="image" name="A photograph whose name goes on for a good deal longer than there’s room for.jpg" detail="1.2 MB" end="File" href="#file" /></Rows>,
  choosing: Picking,
  opening: () => <Stack><Line><FileLink href="#open">Open it</FileLink></Line><Line><FileLink href="#save" save="Drawings.zip">Download</FileLink></Line><Line><FileLink href="#page" glyph="link">Open it where it’s kept</FileLink></Line></Stack>,
};
