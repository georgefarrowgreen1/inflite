// You, at the end of every place's title: the way to Settings, and the same wherever you are.
import { You } from '@inflite/ui';
import { me } from '../data.ts';
import { faceOf } from './faces.ts';

export const Me = () => { const who = me.value; return who && <You id={who.account} name={who.name} src={faceOf(who.account)} />; };
