// Jobs: what an assistant does for someone at a time of its own, with nobody there. InFlite never starts one. It keeps the
// words, holds back everything that's done while one runs, and shows what was left. A person's own routes have no
// permission, so no app or key can ask for any of them. What an app does with a job is a tool of the front door's.
import { z } from 'zod';
import { ScopeName } from './actor.ts';
import { Id, Instant, Zone } from './items.ts';
import { route } from './route.ts';

const O = z.object, S = z.string, none = O({ ok: z.literal(true) }), idP = O({ id: Id }), core = 'core' as const, inside = 'internal' as const;
/** The most of each: jobs someone may have, letters in what one says and in what it's called, and in the note that's left. */
export const JOBS = 12, JOB_SAYS = 1000, JOB_NAME = 60, JOB_NOTE = 500;
/** Monday is 1 and Sunday is 7. */
export const JobDays = z.array(z.int().min(1).max(7)).min(1).max(7).refine((d) => new Set(d).size === d.length, 'each day once').describe('the days it’s for: Monday is 1, Sunday is 7');
export const JobAt = S().regex(/^([01]\d|2[0-3]):[0-5]\d$/).describe('HH:MM, on its own clock');
const words = { name: S().trim().min(1).max(JOB_NAME).describe('what it’s called: Plan my week'), say: S().trim().min(1).max(JOB_SAYS).describe('what to do, in words. They read all of it before it’s theirs'), days: JobDays, at: JobAt };
export const JobWords = O(words);
/** One time it ran. `put` and `kept` are how many things were left, and how many of those the person kept. */
export const JobRun = O({ id: Id, started: Instant, ended: Instant.nullable().describe('null while it’s running'), put: z.int(), kept: z.int(), note: S().max(JOB_NOTE).optional().describe('the assistant’s own words') });
export type JobRun = z.infer<typeof JobRun>;
export const Job = O({
  id: Id, ...words, zone: Zone.describe('whose clock it goes by: where they were when it was made'), made: Instant,
  state: z.enum(['waiting', 'on', 'stopped']).describe('waiting: an assistant suggested it, and nothing happens until they say yes. stopped: no assistant is doing it'),
  app: O({ id: S().max(200), name: S().max(80), known: z.boolean() }).nullable().describe('the assistant it’s given to, by its access'),
  back: z.boolean().describe('stopped, and the same app has connected again since'),
  by: O({ name: S().max(80), known: z.boolean(), mailed: z.boolean().describe('it has been able to read Mail, so the words could have come from an email') }).optional().describe('the assistant that wrote the words'),
  missed: Instant.optional().describe('the last time it should have run and didn’t, if it hasn’t run since'), runs: z.array(JobRun).max(10).describe('newest first'),
});
export type Job = z.infer<typeof Job>;
export const JobChange = O({ id: Id, title: S().max(500), what: z.enum(['added', 'changed', 'done', 'removed']) });
const oneJob = O({ job: Job }), reach = O({ access: S().min(1).max(200) });

export const jobRoutes = {
  'jobs.list': route({ method: 'GET', path: '/v2/jobs', service: core, access: 'member', guests: false, summary: 'What your assistants do while you’re away', output: O({ jobs: z.array(Job) }) }),
  'jobs.set': route({ method: 'PUT', path: '/v2/jobs/{id}', service: core, access: 'member', guests: false, limit: 30, summary: 'Write a job, or change one. A new one does nothing until it’s given to an assistant', params: idP, body: JobWords, output: oneJob }),
  'jobs.answer': route({ method: 'POST', path: '/v2/jobs/{id}/answer', service: core, access: 'member', guests: false, limit: 30, summary: 'Say yes or no to a job an assistant suggested', params: idP, body: O({ yes: z.boolean(), say: words.say.optional().describe('the words as they were read, with anything that was changed') }), output: O({ job: Job.nullable().describe('null: it was turned down, and has gone') }) }),
  'jobs.give': route({ method: 'POST', path: '/v2/jobs/{id}/give', service: 'web', access: 'member', guests: false, limit: 30, summary: 'Give a job to one of your assistants', params: idP, body: reach, output: oneJob }),
  'jobs.end': route({ method: 'DELETE', path: '/v2/jobs/{id}', service: core, access: 'member', guests: false, summary: 'Stop a job, and take it off the list', params: idP, output: none }),
  'jobs.given': route({ method: 'POST', path: '/internal/jobs/given', service: core, access: inside, summary: 'A job was given to this app, which the front door has seen is theirs and still connected', body: O({ id: Id, access: S().min(1).max(200), name: S().max(80), known: z.boolean(), client: S().max(500).nullable() }), output: oneJob }),
  'jobs.suggest': route({ method: 'POST', path: '/internal/jobs/suggest', service: core, access: inside, summary: 'An app wrote a job, which is nothing until its person says yes', body: O({ ...words, client: S().max(500).nullable(), mailed: z.boolean().describe('it can read Mail, or ever could') }), output: O({ id: Id }) }),
  'jobs.start': route({ method: 'POST', path: '/internal/jobs/start', service: core, access: inside, summary: 'An app is starting a job of its own: from here on everything it does waits', body: O({ name: S().min(1).max(200), scopes: z.array(ScopeName).describe('what the app may see, which holds what it’s told') }), output: O({ run: Id, name: S(), say: S(), since: z.array(JobChange).max(50), kept: O({ of: z.int(), kept: z.int() }).nullable() }) }),
  'jobs.finish': route({ method: 'POST', path: '/internal/jobs/finish', service: core, access: inside, summary: 'An app has finished a job. What it does goes on waiting for an hour', body: O({ run: Id, note: S().max(4000).default('') }), output: O({ put: z.int().describe('how many things it left') }) }),
  'jobs.now': route({ method: 'POST', path: '/internal/jobs/now', service: core, access: inside, summary: 'Whether what an app does now has to wait, and the job it’s doing', body: reach, output: O({ waits: z.boolean(), run: Id.nullable().describe('null once it’s finished: what it does goes on waiting for a while') }) }),
  'jobs.stop': route({ method: 'POST', path: '/internal/jobs/stop', service: core, access: inside, summary: 'A connection has ended, so its jobs stop, and are kept', body: O({ access: S().max(200).optional().describe('left out: every one of theirs') }), output: O({ stopped: z.int() }) }),
  'jobs.back': route({ method: 'POST', path: '/internal/jobs/back', service: core, access: inside, summary: 'The same app is connected again: its jobs that stopped are offered to it, and none starts', body: O({ access: S().min(1).max(200), client: S().min(1).max(500), name: S().max(80), known: z.boolean() }), output: O({ jobs: z.int() }) }),
  'jobs.due': route({ method: 'POST', path: '/internal/jobs/due', service: core, access: inside, summary: 'Ends what never finished, sees which didn’t run, and says which connections to look at', output: O({ jobs: z.array(O({ account: Id, access: S() })).max(200) }) }),
};
