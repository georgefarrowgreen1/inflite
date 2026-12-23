// One line for the top of Day, only while something the first generation left here needs a person, and only until they've been to look. Nothing else is
// ever announced: for most people there's nothing.
import { Banner, Button } from '@inflite/ui';
import { needsYou } from './state.ts';

export default function LeftNeedsYou() { return needsYou.value > 0 ? <Banner action={<Button href="/settings/moved">Look</Button>}>Something from the older InFlite needs you</Banner> : null; }
