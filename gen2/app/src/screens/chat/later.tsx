// Sending later: choosing when, and what's waiting to go.
import type { Later } from '../../chat/index.ts';

export function PickWhen(_: { /** when it's being changed */ was?: number; onPick(due: number): void; onClose(): void }) { return null; }
/** Over the box: "1 to be sent later", and then each one. Nothing when there are none. */
export function Waiting(_: { all: Later[]; onChange(of: Later): void }) { return null; }
