// Where files are kept (../src/more/store.tsx), from empty to full.
import { Button, Line, Stack, Well, Wells } from '../src/index.ts';
import type { Views } from './all.ts';

export const views: Views = {
  stores: () => <Stack><Wells><Well name="InFlite" used="912 MB" of="of 1 GB" share={.91} on /><Well name="Google Drive" of="Not connected" share={0} off /></Wells>
    <Wells><Well name="InFlite" used="520 MB" of="of 1 GB" share={.52} /><Well name="Google Drive" used="6.6 GB" of="of 15 GB" share={.44} warm on /></Wells>
    <Wells><Well name="InFlite" used="18 MB" of="of 1 GB" share={.02} /><Well name="Google Drive" used="14.9 GB" of="of 15 GB" share={.99} warm on /></Wells>
    <Wells><Well name="InFlite" used="0 MB" of="of 1 GB" share={0} on /><Well name="Google Drive" used="3.1 GB" of="of 15 GB" share={.21} warm /></Wells></Stack>,
  'store-wide': () => <Stack><Well wide warm on name="maya@example.com" used="8.8 GB" of="free" share={.41} /><Well wide name="InFlite" used="180 MB" of="of 1 GB" share={.18} on /></Stack>,
  'button-sun': () => <Line><Button kind="sun">Connect Google Drive</Button><Button kind="sun" disabled>Opening Google</Button></Line>,
};
