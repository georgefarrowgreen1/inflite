# InFlite 6.4.1

Pair the Today and Mail release with the companion Chats 2.19.1 and Fitness 4.1.1 changes. Calendar, Notes and People share the immutable 4.38.1 graph. The shell includes the 6.3.2 fixes for resuming interrupted work and opening a forecast from a ride.

## Using the update

- In Mail, choose **Summarise unread**. In Chats, use the **Unread** filter. Up to eight readable conversation previews contribute to a review. Open a message and choose **Review locally** to check for a follow-up, draft a reply or plan an event. Check dates against the original, especially for relative dates in old messages.
- In **Settings → Hive**, enable **Automatic day brief** for Today. Enable **Replies to review** separately to include starred threads where the last message was incoming. These are candidates for review. They may already have been answered elsewhere. Changes and background notices do not store or display subjects. Expand the brief to see them.
- Try “unread mail from Alex Morris with PDFs”, “meetings next week” or “GPX files” in Search. Supported phrases limit the lookup to the relevant app. Ordinary searches still use the existing providers. Preview actions depend on the source.
- In People, open a contact to see linked items, upcoming events, notes and past events. **Recent mail** requests conversations for that exact address from an unlocked mailbox. Sharing a display name is insufficient.
- In Notes and Files, **Topics** groups up to 500 titles or filenames in the current collection without reading file contents or moving anything.
- Open **Plan a ride** from a message review or Today. The next seven local dates can be checked. Compare weather, training and a saved route. Calendar availability alone cannot confirm suitable riding conditions. Pending Calendar changes, all-day events or a partial calendar block time suggestions. Review the date and time before saving. Adding text to a reply leaves sending to you.

## Local processing

App data still comes from the account services the user has enabled. A ride lookup sends the day and the required range or weather options. The invitation text stays out of those requests.

With Search & highlights installed, Hive Local can select original lines and group ambiguous titles on the device. Writing can prioritise a preview if it is the only pack installed. Without a suitable pack, simple rules highlight original lines and group familiar titles. Opening a review never downloads a model. Generated reply drafts require Writing. Suggestions cannot send messages or publish events.

The review modules have an 8 KiB compressed limit. Their integration adds a further 2 KiB to the optional shell allowance. The search phrase parser is loaded on the first typed query and has a separate 1.25 KiB limit. Existing first-open limits are unchanged.

## Verification

Run the shell and app release checks, framework tests, Hive tests and web tests in the InFlite checkout. Keep the companion checkout beside it when running the unified shell and OS integration tests. The browser tests use synthetic mailboxes, calendars, conversations and training plans. A real-device check should include locking Mail during a review, returning to the app after suspension and opening the Calendar draft from a ride on a real account.
