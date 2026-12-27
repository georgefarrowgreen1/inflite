// Every route chat answers. The type is the check that none is missing. Until chats live here most of them say so: store.ts,
// `gated`, has which.
import type { Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { gated } from './store.ts';
import { accountViews } from './account.ts';
import { askViews } from './asks.ts';
import { blockViews } from './blocks.ts';
import { fileViews } from './files.ts';
import { healthViews } from './health.ts';
import { keptViews } from './kept.ts';
import { knowViews } from './knows.ts';
import { laterViews } from './later.ts';
import { markViews } from './marks.ts';
import { meViews } from './me.ts';
import { memberViews } from './members.ts';
import { bringViews } from './move/bring.ts';
import { countViews } from './move/count.ts';
import { heldViews } from './move/held.ts';
import { homeViews } from './move/home.ts';
import { olderViews } from './older-left.ts';
import { pictureViews } from './pictures.ts';
import { readViews } from './reads.ts';
import { reportViews } from './reports.ts';
import { roomViews } from './room.ts';
import { saidViews } from './said.ts';
import { stillViews } from './still.ts';
import { syncViews } from './sync.ts';
import { tieViews } from './ties.ts';

export const handlers: Handlers<'chat', Env> = gated({ ...accountViews, ...askViews, ...blockViews, ...fileViews, ...healthViews, ...keptViews, ...knowViews, ...laterViews, ...markViews, ...meViews, ...memberViews, ...bringViews, ...countViews, ...heldViews, ...homeViews, ...pictureViews, ...readViews, ...reportViews, ...roomViews, ...saidViews, ...stillViews, ...syncViews, ...tieViews, ...olderViews });
