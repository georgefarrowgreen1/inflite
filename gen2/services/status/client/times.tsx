// The chart on a part's page, drawn again here so that it can be moved along.
import { render } from 'preact';
import { Times, type Quarter } from '../src/times.tsx';

const done = new WeakSet<Element>();
export function draw(at: HTMLElement): void { if (done.has(at)) return; done.add(at); const quarters = JSON.parse(at.dataset.times!) as Quarter[]; at.replaceChildren(); render(<Times quarters={quarters} summary={at.dataset.summary ?? ''} />, at); }
