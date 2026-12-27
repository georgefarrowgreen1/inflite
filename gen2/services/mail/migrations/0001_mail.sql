-- Mail for everyone: every row says whose it is, and that comes first in every key.
-- Who mail knows: enough to read a time in a message when nobody is asking.
CREATE TABLE accounts (account TEXT PRIMARY KEY, name TEXT NOT NULL, zone TEXT NOT NULL, looked TEXT) WITHOUT ROWID;
-- Addresses here. `plain` is the name without its dots and dashes, so nobody gets one that only looks like somebody else's.
CREATE TABLE addresses (address TEXT PRIMARY KEY, plain TEXT NOT NULL UNIQUE, account TEXT NOT NULL UNIQUE, at INTEGER NOT NULL) WITHOUT ROWID;
-- Names of accounts that have gone, as hashes: never given out again, since mail for the last person would come to the next.
CREATE TABLE retired (hash TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
-- Connected mailboxes. Live has how to sign in to them; mail never does.
CREATE TABLE mailboxes (account TEXT NOT NULL, id TEXT NOT NULL, address TEXT NOT NULL, name TEXT, state TEXT NOT NULL, host TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, id)) WITHOUT ROWID;
-- A conversation: where it is, and what a list needs of it. `last` is its newest message, `lead` the newest that came, `sent` the newest that went.
CREATE TABLE threads (
  account TEXT NOT NULL, id TEXT NOT NULL, box TEXT NOT NULL CHECK (box IN ('inbox', 'archive', 'spam', 'bin', 'sent')), at INTEGER NOT NULL, woke INTEGER, later INTEGER, binned INTEGER,
  last TEXT, lead TEXT, sent TEXT, count INTEGER NOT NULL DEFAULT 0, unread INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE INDEX threads_box ON threads (account, box, at);
CREATE INDEX threads_later ON threads (later) WHERE later IS NOT NULL;
CREATE INDEX threads_away ON threads (account, later) WHERE later IS NOT NULL;
CREATE INDEX threads_binned ON threads (binned) WHERE binned IS NOT NULL;
-- `mailbox` is 'inflite', a connected mailbox's id, or 'gen1' (only ever on its way out). `body` is the key of its words in R2. `pass` is a
-- first-generation session, locked, kept only from "send" until it has gone. `word` is its row in `words`.
CREATE TABLE messages (
  account TEXT NOT NULL, id TEXT NOT NULL, thread TEXT NOT NULL, mailbox TEXT NOT NULL, uid TEXT, state TEXT NOT NULL CHECK (state IN ('received', 'sending', 'sent', 'failed', 'draft')),
  message_id TEXT, reply TEXT, refs TEXT, from_name TEXT NOT NULL DEFAULT '', from_address TEXT NOT NULL DEFAULT '', to_json TEXT NOT NULL DEFAULT '[]', cc_json TEXT NOT NULL DEFAULT '[]', bcc_json TEXT NOT NULL DEFAULT '[]', reply_to TEXT,
  people TEXT NOT NULL DEFAULT ' ', subject TEXT NOT NULL DEFAULT '', preview TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, unread INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0, size INTEGER NOT NULL DEFAULT 0,
  bulk INTEGER NOT NULL DEFAULT 0, doubt INTEGER NOT NULL DEFAULT 0, found TEXT, body TEXT, raw INTEGER NOT NULL DEFAULT 0, leaves INTEGER, claimed INTEGER, fetched INTEGER, tries INTEGER NOT NULL DEFAULT 0, problem TEXT, pass TEXT, word INTEGER, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE INDEX messages_thread ON messages (account, thread, at);
CREATE INDEX messages_message_id ON messages (account, message_id) WHERE message_id IS NOT NULL;
CREATE UNIQUE INDEX messages_uid ON messages (account, mailbox, uid) WHERE uid IS NOT NULL;
CREATE INDEX messages_state ON messages (account, state, at) WHERE state <> 'received';
CREATE INDEX messages_leaves ON messages (leaves) WHERE state = 'sending';
-- `message` is null for one put up but not yet with a message; `origin` the file it was copied from; `cid` its name inside the message's HTML.
CREATE TABLE files (account TEXT NOT NULL, id TEXT NOT NULL, message TEXT, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, cid TEXT, origin TEXT, pos INTEGER NOT NULL DEFAULT 0, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, id)) WITHOUT ROWID;
CREATE INDEX files_message ON files (account, message);
CREATE INDEX files_loose ON files (at) WHERE message IS NULL;
-- Senders whose mail goes straight to Spam, because you put it there.
CREATE TABLE unwanted (account TEXT NOT NULL, address TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, address)) WITHOUT ROWID;
-- What was found in it. The ids are made from the booking, parcel or bill itself, so its next email changes it.
CREATE TABLE bookings (
  account TEXT NOT NULL, id TEXT NOT NULL, message TEXT NOT NULL, sender TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, sub TEXT NOT NULL, starts INTEGER NOT NULL, ends INTEGER, zone TEXT, place TEXT, lat REAL, lon REAL, dest_lat REAL, dest_lon REAL,
  ref TEXT, from_place TEXT, to_place TEXT, from_city TEXT, city TEXT, status TEXT NOT NULL, rule TEXT, mailed INTEGER NOT NULL, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE INDEX bookings_starts ON bookings (account, starts);
-- One date of a repeating invite, moved or called off.
CREATE TABLE occasions (account TEXT NOT NULL, series TEXT NOT NULL, was INTEGER NOT NULL, message TEXT NOT NULL, sender TEXT NOT NULL, starts INTEGER, ends INTEGER, off INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL, mailed INTEGER NOT NULL, PRIMARY KEY (account, series, was)) WITHOUT ROWID;
CREATE TABLE parcels (
  account TEXT NOT NULL, id TEXT NOT NULL, message TEXT NOT NULL, sender TEXT NOT NULL, shop TEXT NOT NULL DEFAULT '', carrier TEXT NOT NULL DEFAULT '', carrier_key TEXT, base TEXT NOT NULL DEFAULT '', stage INTEGER NOT NULL, win_from INTEGER, win_to INTEGER, due INTEGER, delivered INTEGER,
  note TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '', mailed INTEGER NOT NULL, PRIMARY KEY (account, id)
) WITHOUT ROWID;
CREATE INDEX parcels_ref ON parcels (account, ref) WHERE ref <> '';
CREATE INDEX parcels_number ON parcels (account, number) WHERE number <> '';
CREATE TABLE bills (account TEXT NOT NULL, id TEXT NOT NULL, message TEXT NOT NULL, sender TEXT NOT NULL, kind TEXT NOT NULL, payee TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL, due INTEGER NOT NULL, auto INTEGER NOT NULL, per TEXT, number TEXT, mailed INTEGER NOT NULL, PRIMARY KEY (account, id)) WITHOUT ROWID;
CREATE INDEX bills_due ON bills (account, due);
-- What core was last told, so that only what's different is sent, and what has gone is taken back. Past `until` it's over: it stays in the calendar.
CREATE TABLE told (account TEXT NOT NULL, ref TEXT NOT NULL, hash TEXT NOT NULL, until INTEGER, PRIMARY KEY (account, ref)) WITHOUT ROWID;
-- The words of each message. `who` is the account, matched with the words, so a search only ever looks at one person's.
CREATE VIRTUAL TABLE words USING fts5 (who, id UNINDEXED, thread UNINDEXED, people, subject, body, tokenize = "unicode61 remove_diacritics 2", prefix = '2 3');
CREATE TABLE once (account TEXT NOT NULL, key TEXT NOT NULL, route TEXT NOT NULL, hash TEXT NOT NULL, reply TEXT, at INTEGER NOT NULL, PRIMARY KEY (account, key)) WITHOUT ROWID;
