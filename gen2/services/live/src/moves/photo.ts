// Someone's photo, copied by core (services/core/src/carry/photo.ts). It goes both ways for as long as the older one's Chat shows it.
import { copied } from '../carry.ts';
import type { Mover } from '../moving.ts';
import { bareOf } from './look.ts';

export const photo: Mover = { ...copied('photo', [{ id: 'photo', name: 'Your photo' }], { name: 'photo', both: true }), bare: bareOf('photo') };
