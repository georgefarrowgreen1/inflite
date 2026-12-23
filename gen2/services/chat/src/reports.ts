// What people report, to whoever runs InFlite. The one place that opens anything: a message whose own key came with the report.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const reportViews: Views<'chat.report' | 'chat.reports' | 'chat.report.done'> = { 'chat.report': notYet, 'chat.reports': notYet, 'chat.report.done': notYet };
