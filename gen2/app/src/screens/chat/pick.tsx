// Which chats to send something to: forwarding, and "Send in a chat" from anything else in InFlite.
/** Up to five, the newest first, and a line to add. `onSend` does it; the sheet waits for it, says what went wrong, and shuts when it's done. */
export function ChatPick(_: { title: string; onSend(chats: string[], words: string): Promise<void>; onClose(): void }) { return null; }
