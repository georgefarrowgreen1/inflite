// Every part in every state, for the gallery and for the tests that photograph them. One file for each file of parts: whoever makes a part shows
// it there, by a name and what draws it, and neither this file nor what reads it is opened again.
import type { ComponentType } from 'preact';
import { views as ground } from './ground.tsx';
import { views as chart } from './chart.tsx';
import { views as view } from './view.tsx';
import { views as week } from './week.tsx';
import { views as find } from './find.tsx';
import { views as talk } from './talk.tsx';
import { views as mail } from './mail.tsx';
import { views as coming } from './coming.tsx';
import { views as pen } from './pen.tsx';
import { views as money } from './money.tsx';
import { views as map } from './map.tsx';
import { views as routes } from './routes.tsx';
import { views as training } from './training.tsx';
import { views as ride } from './ride.tsx';
import { views as ways } from './ways.tsx';
import { views as effort } from './effort.tsx';
import { views as follow } from './follow.tsx';
import { views as status } from './status.tsx';
import { views as invest } from './invest.tsx';
import { views as outing } from './outing.tsx';
import { views as orb } from './orb.tsx';
import { views as today } from './today.tsx';
import { views as lakeside } from './lakeside.tsx';
import { views as worth } from './worth.tsx';
import { views as ask } from './ask.tsx';
import { views as reach } from './reach.tsx';
import { views as likes } from './likes.tsx';
import { views as store } from './store.tsx';
import { views as options } from './options.tsx';
import { views as shots } from './shots.tsx';
import { views as drawn } from './drawn.tsx';
import { views as season } from './season.tsx';
import { views as icons } from './icons.tsx';

export type Views = Record<string, ComponentType>;
export const all: Record<string, Views> = { ground, chart, view, week, find, talk, mail, pen, coming, money, map, routes, training, effort, ride, ways, follow, status, invest, outing, orb, today, lakeside, worth, ask, reach, likes, store, options, shots, drawn, season, icons };
