// Hive uses the same glyph paths as the InFlite header.
const glyphPaths = {
  copy: '<rect x="8" y="8" width="12" height="13" rx="3"/><path d="M15 8V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h2"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4"/><path d="M8 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>',
  speaker: '<path d="M3 9v6h4l5 4V5L7 9ZM16 9q3 3 0 6m3-9q5.5 6 0 12"/>',
  silence: '<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  notes: '<path d="M4 5c0-1 1-2 2-2h12c1 0 2 1 2 2v10l-6 6H6c-1 0-2-1-2-2zM4 8h16M8 12h7m-7 4h3m3 5v-4a2 2 0 0 1 2-2h4"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M10 4v16M6.5 8h.1m-.1 4h.1m-.1 4h.1"/>',
  enter: '<path d="M6 18 18 6M7 6h11v11"/>',
  spark: '<path d="M10 4c.8 6 2 7.2 8 8-6 .8-7.2 2-8 8-.8-6-2-7.2-8-8 6-.8 7.2-2 8-8ZM19 2v5m-2.5-2.5h5"/>',
  mail: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m4 7 6.5 5a2.4 2.4 0 0 0 3 0L20 7"/>',
  bike: '<circle cx="5.5" cy="16" r="4"/><circle cx="18.5" cy="16" r="4"/><path d="m5.5 16 4.2-7h6l-4 7H5.5m6.2 0L9 6H7m11.5 10L15 4h-2"/>',
  memory: '<path d="m3 7 9-4 9 4-9 4-9-4Zm0 5 9 4 9-4M3 17l9 4 9-4"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  repeat: '<path d="M3 11a8.7 8.7 0 0 1 15-5l2 2m-5 0h5V3M21 13a8.7 8.7 0 0 1-15 5l-2-2m5 0H4v5"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>',
  device: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  menu: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  up: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  cloud: '<path d="M6 18a4 4 0 0 1-.6-7.9 6.5 6.5 0 0 1 12.6 0A4 4 0 0 1 18 18Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  activity: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
};
const glyph = name => `<svg class="hive-glyph" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphPaths[name]}</svg>`;

// Static trusted markup, shared by the native module and legacy bootstrap.
const historyLink = `<button type="button" class="quiet-button" data-history aria-label="Conversation history">${glyph("menu")}History</button>`;
const historyToggle = `<button class="history-toggle" type="button" aria-label="Hide history" aria-expanded="true" aria-controls="sidebar-slot">${glyph("sidebar")}</button>`;

// Static prompts only. A selection populates the composer for review.
const starter = (icon, title, prompt) => `
  <button type="button" class="starter" data-starter="${prompt}" aria-label="${title}">
    <span class="starter-icon icon-${icon}">${glyph(icon)}</span>
    <span class="starter-text"><span class="starter-label">${title}</span><span class="starter-prompt" aria-hidden="true">${prompt}</span></span>${glyph("enter")}
  </button>`;
const shortcut = (icon,title,prompt) => `<button type="button" class="quick-prompt" data-prompt="${prompt}">${glyph(icon)}${title}</button>`;

export function hiveMarkup() {
  return `<div class="hive-sky sky" aria-hidden="true"><canvas></canvas></div>
<header class="hive-header">
  <button id="navigation-toggle" class="icon-button" aria-label="Open conversations" aria-haspopup="dialog" aria-controls="navigation-dialog" aria-expanded="false">${glyph("menu")}</button>
  <a class="hive-brand" href="/hive">Hive</a>
  <div class="hive-header-actions">
    <button id="connection-status" class="connection-status" data-open="local"><span class="status-dot" aria-hidden="true"></span><span id="connection-label">Checking Hive</span></button>
    <button id="open-workspace" class="chrome-button" data-open="workspace" aria-haspopup="dialog" aria-label="Workspace tools">${glyph("more")}</button>
    <a class="inflite-link chrome-button" href="/" aria-label="Open InFlite Today"><span>InFlite</span>${glyph("external")}</a>
  </div>
</header>
<div id="session-notice" class="session-notice" role="status">Checking your session…</div>
<div id="hive-private" class="hive-layout">
<aside id="sidebar-slot" class="hive-sidebar" aria-label="Workspace navigation">
  <div id="hive-sidebar" class="conversation-navigation">
    <button id="new-chat" class="primary-button">${glyph("plus")} New conversation</button>
    <label class="sr-only" for="conversation-search">Find a conversation</label>
    <div class="hive-search ifl-field">${glyph("search")}<input id="conversation-search" class="sidebar-search" type="search" placeholder="Search conversations" autocomplete="off" maxlength="200"><button id="clear-conversation-search" class="icon-button ifl-icon-btn" type="button" aria-label="Clear search" hidden>${glyph("x")}</button></div>
    <div class="sidebar-heading"><h2>Conversations</h2><label class="small-toggle"><input id="show-archived" type="checkbox"> Archived</label></div>
    <nav id="conversation-list" class="conversation-list ifl-list" aria-label="Saved conversations"><p class="muted empty-small">Loading conversations…</p></nav>
  </div>
</aside>
<main id="conversation-main" class="conversation-main"><section id="setup-banner" class="notice-card" hidden><div><h2>Finish setting up Hive</h2><p id="setup-message">Prepare storage for conversations and saved work.</p></div><button id="upgrade-storage" class="primary-button">Prepare workspace</button></section><div class="conversation-toolbar"><div class="thread-title">${historyToggle}<h1 id="conversation-title">New conversation</h1>${historyLink}</div><details id="conversation-menu" class="action-menu" hidden><summary aria-label="Conversation actions">${glyph("more")}</summary><div class="hive-glass--window"><button id="rename-conversation">Rename</button><button id="export-conversation">Export conversation</button><button id="archive-conversation">Archive</button><button id="delete-conversation" class="danger-text">Delete</button></div></details></div><div id="older-history" class="older-history" hidden><button id="load-older-messages" class="text-button">Load older messages</button></div><div class="conversation-feed"><section id="messages" class="messages" aria-label="Conversation" tabindex="-1"></section><button id="jump-to-latest" class="jump-to-latest" type="button" title="Jump to latest" aria-label="Jump to latest" aria-controls="messages" hidden>${glyph("up")}<span>Jump to latest</span></button></div><div id="conversation-status" class="conversation-status" role="status" aria-live="polite"></div>
<form id="composer" class="composer hive-glass--control">
  <label class="sr-only" for="prompt">Message Hive</label><textarea id="prompt" rows="1" maxlength="12000" placeholder="Message Hive…" autocomplete="off"></textarea>
  <div class="composer-bottom"><div class="composer-controls">
    <button id="composer-options" type="button" class="quiet-button composer-options" data-open="local" aria-haspopup="dialog" aria-label="On-device tools">${glyph("plus")}<span id="composer-context-label">Tools</span></button>
    <button id="local-photo" type="button" hidden class="quiet-button composer-options" aria-label="Read a photo on device">${glyph("camera")}</button><input id="local-photo-file" type="file" accept="image/*" hidden tabindex="-1" aria-hidden="true">
    <button id="local-dictate" type="button" hidden class="quiet-button composer-options" aria-label="Dictate on device" aria-pressed="false">${glyph("mic")}</button>
  </div><div class="composer-actions"><button id="stop-response" type="button" class="quiet-button" hidden>Stop</button><button id="send" type="submit" class="primary-button send-arrow" disabled>${glyph("up")}<span class="sr-only">Send</span></button></div></div>
  <div class="composer-assistance"><p id="composer-hint" class="field-help"></p></div>
</form></main>
</div>
<template id="answer-icons">
  <span data-symbol="copy">${glyph("copy")}</span>
  <span data-symbol="share">${glyph("share")}</span>
  <span data-symbol="speaker">${glyph("speaker")}</span>
  <span data-symbol="silence">${glyph("silence")}</span>
</template>
<template id="welcome-template">
  <div class="welcome">
    <div class="welcome-bar">
      ${historyToggle}
      <button type="button" class="suggestions-toggle" aria-expanded="false" aria-controls="hive-more">${glyph("spark")}Suggestions${glyph("chevron")}</button>
    </div>
    <div class="welcome-stage">
      <div id="hive-starters" class="starter-grid ifl-list" role="group" aria-label="Start a conversation">
        ${starter("sun","Today’s brief","Brief me on today")}
        ${starter("mail","Review my inbox","Do I have any emails that need attention?")}
        ${starter("bike","Plan a ride","Can I fit my training in tomorrow?")}
      </div>
      <div class="welcome-actions">
        ${shortcut("repeat","Routines","Show my routines")}
        ${shortcut("memory","Memory","Manage my memory")}
        ${historyLink}
      </div>
      <div id="hive-more" class="more-prompts" hidden>
        ${shortcut("clock","Goals &amp; projects","Show my goals")}
        ${shortcut("menu","App actions","What can you do locally?")}
        ${shortcut("clock","Set a reminder","Remind me to ")}
        ${shortcut("sun","Tomorrow’s brief","What does my day look like tomorrow?")}
        ${shortcut("mail","Replies due","Which emails need a reply?")}
        ${shortcut("cloud","Forecast","What’s the weather like tomorrow?")}
        ${shortcut("bike","Compare race times","When should I do my time trial this weekend?")}
        ${shortcut("activity","Training plan","Plan my training week")}
        ${shortcut("doc","Compare files","Compare my files")}
        ${shortcut("activity","Portfolio review","Review my portfolio")}
        ${shortcut("calendar","Calendar clashes","Show calendar conflicts today")}
        ${shortcut("notes","Merge notes","Merge my notes")}
      </div>
    </div>
  </div>
</template>
<div id="toast" class="ifm-say sr-only" role="status" aria-live="polite"></div>
<dialog id="navigation-dialog" class="hive-dialog ifl-sheet" aria-labelledby="navigation-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="navigation-title" tabindex="-1">Conversations</h2><button id="navigation-close" class="ifs-btn icon-button" type="button" data-close aria-label="Close conversations">${glyph("x")}</button></header>
  <div id="navigation-slot" class="ifs-body"></div>
</dialog>
<dialog id="follow-through-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="follow-through-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="follow-through-title" tabindex="-1">Follow-through</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close follow-through">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content" id="follow-through-body"></div>
</dialog>
<dialog id="ride-watch-dialog" class="hive-dialog ifl-sheet" aria-labelledby="ride-watch-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="ride-watch-title" tabindex="-1">Plan and watch my ride</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close ride planner">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content"><div id="ride-watch-body" class="hive-ride"></div></div>
</dialog>
<dialog id="local-dialog" class="hive-dialog ifl-sheet" aria-labelledby="local-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="local-title" tabindex="-1">Hive</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close Hive">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="local-tool" id="local-tool">
      <div id="local-tabs" class="local-modes" role="group" aria-label="Hive views">
        <button type="button" id="local-home" aria-pressed="true">On device</button>
        <button type="button" id="local-manage" aria-pressed="false">Downloads</button>
      </div>
      <section id="local-editor" hidden>
        <div class="local-line">
          <label for="local-mode">Tool</label>
          <select id="local-mode" aria-label="Local tool"></select>
        </div>
        <div id="local-find" hidden>
          <label for="local-query">Find in your text</label>
          <input id="local-query" placeholder="What are you looking for?" maxlength="120" autocomplete="off" spellcheck="false">
        </div>
        <div class="local-card local-input">
          <textarea id="local-text" rows="4" aria-label="Your text" placeholder="Try “Check tone: Thanks for helping today”" autocomplete="off" spellcheck="false" autocorrect="off"></textarea>
          <div class="local-line">
            <button id="local-draft" type="button" class="text-button" hidden>Use draft</button>
            <span id="local-count" class="field-help"></span>
          </div>
        </div>
        <div class="local-examples" id="local-examples" aria-label="Try an example">
          <button type="button" data-example="Check tone: Thanks for making time for me today!">Tone</button>
          <button type="button" data-example="Find dates: The meeting is now Tuesday at 11:30. Bring the notes.">Dates</button>
          <button type="button" data-example="Find rain: Our ride starts at 08:00. The forecast predicts showers after lunch. The route is flat.">Search</button>
        </div>
        <p id="local-route" class="field-help" aria-live="polite"></p>
        <button id="local-run" type="button" class="primary-button" disabled>Run on device</button>
        <div id="local-result" hidden>
          <div class="local-line">
            <label for="local-output" id="local-heading">Suggestion</label>
            <button id="local-reuse" class="quiet-button" type="button" hidden>Edit again</button>
            <button id="local-copy" class="quiet-button" type="button">Copy</button>
          </div>
          <textarea id="local-output" aria-describedby="local-review" rows="3" autocomplete="off" spellcheck="false" autocorrect="off"></textarea>
          <button id="local-open" type="button" class="primary-button" hidden></button>
          <p class="field-help" id="local-review"></p>
        </div>
        <p class="field-help local-privacy">${glyph("device")}<span>Drafts stay in this tab for 30 minutes or until you close this sheet.</span></p>
      </section>
      <section id="local-disabled" hidden><p>On-device tools are off in this browser.</p><button id="local-enable" type="button" class="primary-button">Turn on Hive</button></section>
      <section id="local-library" hidden>
        <div class="local-line"><h3>On this browser</h3><strong id="local-total"></strong></div>
        <div class="local-card local-list" id="local-packs"></div>
        <div class="local-card local-list">
          <label class="local-pref">On-device tools<input type="checkbox" id="local-enabled" role="switch"></label>
          <label class="local-pref"><span>Download Writing in the background<small id="local-background-info">731 MB · Uses mobile data or Wi-Fi while InFlite is open.</small></span><input type="checkbox" id="local-background" role="switch" aria-label="Download Writing in the background" aria-describedby="local-background-info"></label>
          <label class="local-pref"><span>Use Writing automatically<small>Short edits run on this device.</small></span><input type="checkbox" id="local-automatic" role="switch" aria-label="Use Writing automatically"></label>
          <label class="local-pref"><span>Check InFlite data<small>Manage sources in Settings → Hive. Only lookup details leave this device.</small></span><input type="checkbox" id="local-lookups" role="switch" aria-label="Check InFlite data"></label>
          <label class="local-pref"><span>Writing model<small id="local-tier-info">Hive picks the size that runs well here.</small></span><select id="local-tier" aria-describedby="local-tier-info"></select></label>
          <label class="local-pref"><span>Use the graphics processor<small id="local-gpu-info">Faster on recent iPhones. Hive uses the processor if it fails.</small></span><input type="checkbox" id="local-gpu" role="switch" aria-label="Use the graphics processor" aria-describedby="local-gpu-info"></label>
          <label class="local-pref">Remove after 30 days unused<input type="checkbox" id="local-cleanup" role="switch"></label>
          <label class="local-pref"><span>Keep conversations on this device<small id="local-history-info">Encrypted for your account in this browser. Listed in History.</small></span><input type="checkbox" id="local-history" role="switch" aria-label="Keep conversations on this device" aria-describedby="local-history-info"></label>
          <button id="local-history-clear" type="button" class="quiet-button">Delete conversations on this device</button>
          <label class="local-pref"><span>Index Notes, People, Calendar and History<small id="local-index-info">Uses Search &amp; highlights. Read and kept on this device, encrypted, never sent.</small></span><input type="checkbox" id="local-index" role="switch" aria-label="Index Notes, People, Calendar and History" aria-describedby="local-index-info"></label>
          <button id="local-index-clear" type="button" class="quiet-button">Delete the index on this device</button>
        </div>
        <div class="local-card local-sync" id="local-sync">
          <h3 class="local-sync-title">Sync between your devices</h3>
          <p class="field-help" id="local-sync-info" aria-live="polite">Your History and memories on each of your devices, end to end encrypted. Nothing is sent until you turn it on.</p>
          <div id="local-sync-body"></div>
          <div class="local-sync-actions" id="local-sync-checks"><button id="local-sync-check" type="button" class="quiet-button" aria-describedby="local-sync-info">Check this device for sync</button></div>
        </div>
        <p class="field-help" id="local-keep">Downloads are shared across InFlite apps. Your browser may remove them.</p>
        <div class="local-legal">
          <a href="/assets/hive-local/4.0.0/lfm-license.txt" target="_blank" rel="noopener noreferrer">LFM licence</a>
          <a href="/assets/hive-local/4.0.0/licenses.txt" target="_blank" rel="noopener noreferrer">Other licences</a>
        </div>
      </section>
      <section id="local-setup" hidden>
        <div class="local-intro"><img src="/hive.svg" alt="" width="44" height="44"><div><h3 id="local-name" tabindex="-1"></h3><p id="local-source" class="field-help"></p></div></div>
        <div class="local-card"><strong id="local-size"></strong><p id="local-storage" class="field-help"></p></div>
        <button id="local-install" type="button" class="primary-button">Download</button>
        <button id="local-back" type="button" class="quiet-button">Back</button>
      </section>
      <div id="local-progress" hidden><progress id="local-meter" max="100" aria-label="Download progress"></progress></div>
      <p class="field-help" id="local-status" role="status">Checking this browser…</p>
      <button id="local-stop" type="button" class="quiet-button" hidden>Stop</button>
    </div>
  </div>
</dialog>
<dialog id="workspace-dialog" class="hive-dialog ifl-sheet" aria-labelledby="workspace-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="workspace-title" tabindex="-1">Hive tools</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close Hive tools">${glyph("x")}</button></header>
  <div class="ifs-body">
    <nav class="workspace-tools ifl-list" aria-label="Conversation tools">
      <button class="ifl-row" data-open="history" aria-haspopup="dialog">${glyph("menu")}Conversation history</button>
      <button class="ifl-row" data-open="briefs" aria-haspopup="dialog">${glyph("doc")}Saved briefs</button>
      <button type="button" class="ifl-row" data-open="local" aria-haspopup="dialog">${glyph("device")}Hive</button>
      <button class="ifl-row" data-open="follow-through" aria-haspopup="dialog">${glyph("activity")}Follow-through</button>
      <button class="ifl-row" data-open="ride-watch" aria-haspopup="dialog">${glyph("clock")}Plan and watch my ride</button>
    </nav>
  </div>
</dialog>
<dialog id="briefs-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="briefs-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="briefs-title" tabindex="-1">Saved briefs</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close briefs">${glyph("x")}</button></header><div class="ifs-body dialog-content"><button id="briefs-follow-through" class="quiet-button" type="button" data-open="follow-through" aria-haspopup="dialog">Open follow-through</button><div id="briefs-list" class="record-list hive-record-group ifl-list"></div><section id="brief-detail" hidden aria-label="Brief details"></section></div></dialog>
<noscript><p class="notice-card">Hive needs JavaScript to manage conversations.</p></noscript>`;
}
