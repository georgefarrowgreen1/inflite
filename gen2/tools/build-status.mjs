// Makes what the status page serves, services/status/public. (Its stylesheet, script and icons come with the page itself.)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path';

export function build(to = resolve(import.meta.dirname, '../services/status/public')) { rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true }); writeFileSync(join(to, 'robots.txt'), 'User-agent: *\nDisallow: /owner\n'); return to; }
if (import.meta.main) build();
