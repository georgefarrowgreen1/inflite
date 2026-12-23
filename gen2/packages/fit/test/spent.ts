// How long something took to work out, in ms of the processor's own time. A test that asks a clock on the wall instead fails when the machine's busy with something else.
export const spent = (): (() => number) => { const from = process.cpuUsage(); return () => { const { user, system } = process.cpuUsage(from); return Math.round((user + system) / 1000); }; };
