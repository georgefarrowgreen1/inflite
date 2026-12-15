// Hive uses the same glyph paths as the InFlite header.
const glyphPaths = {
  copy: '<rect x="8" y="8" width="12" height="13" rx="3"/><path d="M15 8V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h2"/>',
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
  refresh: '<path d="M20 11a8 8 0 1 0-2 6m2-6V5m0 6h-6"/>',
  menu: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  up: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  cloud: '<path d="M6 18a4 4 0 0 1-.6-7.9 6.5 6.5 0 0 1 12.6 0A4 4 0 0 1 18 18Z"/>',
  code: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-10-2 20"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  activity: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const glyph = name => `<svg class="hive-glyph" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphPaths[name]}</svg>`;

// Static trusted markup, shared by the native module and legacy bootstrap.
const chatModes = `<div class="chat-segments" role="group" aria-label="Chat mode">
  <button type="button" data-chat-mode="auto" aria-pressed="true" title="Use local Writing for short edits and Web for other messages">Auto</button>
  <button type="button" data-chat-mode="local" aria-pressed="false" title="Chat on this device and check InFlite data when asked">Local</button>
  <button type="button" data-chat-mode="web" aria-pressed="false" title="Use the connected provider">Web</button>
</div>`;

const historyToggle = `<button class="history-toggle" type="button" aria-label="Hide history" aria-expanded="true" aria-controls="sidebar-slot">${glyph("sidebar")}</button>`;

// Static prompts only. A selection populates the composer for review.
const starter = (icon, title, detail, prompt, local=false) => `
  <button type="button" class="starter" data-starter="${prompt}" aria-label="${title}"${local?' data-local-starter hidden':''}>
    <span class="starter-icon icon-${icon}">${glyph(icon)}</span>
    <span class="starter-label"><b>${title}</b><small>${detail}</small></span>${glyph("enter")}
  </button>`;
const shortcut = (icon,title,prompt,local=false) => `<button type="button" class="quick-prompt" data-prompt="${prompt}"${local?' data-local-starter hidden':''}>${glyph(icon)}${title}</button>`;

export function hiveMarkup() {
  return `<div class="hive-sky sky" aria-hidden="true"><canvas></canvas></div>
<header class="hive-header">
  <button id="navigation-toggle" class="icon-button" aria-label="Open conversations" aria-haspopup="dialog" aria-controls="navigation-dialog" aria-expanded="false">${glyph("menu")}</button>
  <a class="hive-brand" href="/hive">Hive</a>
  <div class="hive-header-actions">
    <button id="connection-status" class="connection-status" data-open="settings"><span class="status-dot" aria-hidden="true"></span><span id="connection-label">Checking connection</span></button>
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
    <nav id="conversation-list" class="conversation-list ifl-list" aria-label="Saved conversations"><p class="muted empty-small">Your conversations will appear here.</p></nav>
  </div>
</aside>
<main id="conversation-main" class="conversation-main"><section id="setup-banner" class="notice-card" hidden><div><h2>Finish setting up Hive</h2><p id="setup-message">Prepare storage for conversations, sources and saved work.</p></div><button id="upgrade-storage" class="primary-button">Prepare workspace</button></section><div class="conversation-toolbar"><div class="thread-title">${historyToggle}<h1 id="conversation-title">New conversation</h1></div>${chatModes}<details id="conversation-menu" class="action-menu" hidden><summary aria-label="Conversation actions">${glyph("more")}</summary><div class="hive-glass--window"><button id="rename-conversation">Rename</button><button id="summarize-conversation">Summarize older context</button><button id="export-conversation">Export conversation</button><button id="archive-conversation">Archive</button><button id="delete-conversation" class="danger-text">Delete</button></div></details></div><div id="thread-summary" class="thread-summary" hidden><details><summary>Earlier context summary</summary><p id="thread-summary-text"></p></details></div><div id="older-history" class="older-history" hidden><button id="load-older-messages" class="text-button">Load older messages</button></div><div class="conversation-feed"><section id="messages" class="messages" aria-label="Conversation" tabindex="-1"></section><button id="jump-to-latest" class="jump-to-latest" type="button" title="Jump to latest" aria-label="Jump to latest" aria-controls="messages" hidden>${glyph("up")}<span>Jump to latest</span></button></div><div id="conversation-status" class="conversation-status" role="status" aria-live="polite"></div>
<form id="composer" class="composer hive-glass--control">
  <div id="attached-context" class="context-chips" aria-label="Attached context"></div>
  <div id="coding-continue-note" class="coding-continue-note" hidden><span id="coding-continue-label"></span><button id="clear-coding-continuation" type="button" class="text-button">Cancel</button></div>
  <label class="sr-only" for="prompt">Message Hive</label><textarea id="prompt" rows="1" maxlength="12000" placeholder="Message Hive…" autocomplete="off"></textarea>
  <div class="composer-bottom"><div class="composer-controls">
    <button id="composer-options" type="button" class="quiet-button composer-options" data-open="task-options" aria-haspopup="dialog" aria-label="Conversation context">${glyph("plus")}<span id="composer-context-label">Context</span></button>
    <button id="local-dictate" type="button" hidden class="quiet-button composer-options" aria-label="Dictate on device" aria-pressed="false">${glyph("mic")}</button>
  </div><div class="composer-actions"><button id="stop-response" type="button" class="quiet-button" hidden>Stop</button><button id="send" type="submit" class="primary-button" disabled>Send</button></div></div>
  <div class="composer-assistance"><p id="composer-hint" class="field-help"></p><button id="background-answer" class="text-button" type="button" hidden>${glyph("clock")}Run in background</button><button id="parallel-research" class="text-button" type="button" hidden>Research in parallel</button><button id="connect-provider" class="text-button" type="button" data-open="settings" hidden>Connect provider</button><p id="coding-feedback" class="field-feedback" role="status"></p></div>
</form></main>
</div>
<template id="answer-icons">
  <span data-symbol="copy">${glyph("copy")}</span>
  <span data-symbol="speaker">${glyph("speaker")}</span>
  <span data-symbol="silence">${glyph("silence")}</span>
</template>
<template id="welcome-template">
  <div class="welcome">
    <div class="welcome-bar">
      ${historyToggle}
      ${chatModes}
      <button type="button" class="suggestions-toggle" aria-expanded="false" aria-controls="hive-more">${glyph("spark")}Suggestions${glyph("chevron")}</button>
    </div>
    <div class="welcome-stage">
      <div class="welcome-heading">
        <div class="hive-emblem" aria-hidden="true">
          <svg viewBox="0 0 128 112" fill="none" focusable="false">
            <defs>
              <linearGradient id="hive-silk" x1="21" y1="22" x2="104" y2="93" gradientUnits="userSpaceOnUse">
                <stop stop-color="#d2c6ff"/><stop offset=".33" stop-color="#a28cf9"/><stop offset=".67" stop-color="#7556de"/><stop offset="1" stop-color="#cebaff"/>
              </linearGradient>
              <radialGradient id="hive-amber" cx=".72" cy=".32" r=".75"><stop stop-color="#fffbd1"/><stop offset=".5" stop-color="#ffda78"/><stop offset="1" stop-color="#ffa946"/></radialGradient>
            </defs>
            <path d="M44 22H81Q86 22 89 27L105 54Q108 59 105 64L89 91Q86 96 81 96H44Q39 96 36 91L20 64Q17 59 20 54L36 27Q39 22 44 22Z" stroke="url(#hive-silk)" stroke-width="11"/>
            <path d="M44 17H81Q89 17 93 24L109 52M24 56 40 29Q42 26 46 26H73M86 88 101 62" stroke="#fff" stroke-opacity=".52" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="94" cy="25" r="17" fill="url(#hive-amber)"/>
            <path d="M78 22H81Q86 22 89 27L97 40" stroke="#fff" stroke-opacity=".55" stroke-width="10"/>
          </svg>
        </div>
        <h2>What shall we work on?</h2>
        <p class="mode-caption" id="mode-caption"></p>
      </div>
      <div id="hive-starters" class="starter-grid ifl-list">
        ${starter("doc","Research with sources","Compare reliable information","Help me research a question and compare reliable sources.")}
        ${starter("code","Investigate a code issue","Work with a repository","Help me investigate a failure in my repository.")}
        ${starter("clock","Make a practical plan","Break an idea into steps","Help me turn an idea into a practical plan.")}
        ${starter("sun","Today’s brief","Calendar, weather and fitness","Brief me on today",true)}
        ${starter("mail","Review my inbox","Find emails that need attention","Do I have any emails that need attention?",true)}
        ${starter("bike","Plan a ride","Find a window for training","Can I fit my training in tomorrow?",true)}
      </div>
      <div class="welcome-actions">
        ${shortcut("repeat","Routines","Show my routines",true)}
        ${shortcut("memory","Memory","Manage my memory",true)}
        <button type="button" class="quiet-button" data-history aria-label="Conversation history">${glyph("menu")}History</button>
        <button type="button" class="quiet-button" data-open="runs">${glyph("clock")}Recent runs</button>
      </div>
      <div id="hive-more" class="more-prompts" hidden>
        ${shortcut("doc","Draft an email","Help me draft an email about ")}
        ${shortcut("spark","Brainstorm ideas","Help me come up with ideas for ")}
        ${shortcut("menu","Compare options","Help me compare these options: ")}
        ${shortcut("clock","Goals and projects","Show my goals",true)}
        ${shortcut("menu","Explore app actions","What can you do locally?",true)}
        ${shortcut("clock","Set a reminder","Remind me to ",true)}
        ${shortcut("sun","Tomorrow’s brief","What does my day look like tomorrow?",true)}
        ${shortcut("mail","Find replies due","Which emails need a reply?",true)}
        ${shortcut("cloud","Check the forecast","What’s the weather like tomorrow?",true)}
        ${shortcut("bike","Compare race times","When should I do my time trial this weekend?",true)}
        ${shortcut("activity","Training plan","Plan my training week",true)}
        ${shortcut("doc","Compare files","Compare my files",true)}
        ${shortcut("activity","Portfolio review","Review my portfolio",true)}
        ${shortcut("calendar","Calendar clashes","Show calendar conflicts today",true)}
        ${shortcut("notes","Merge notes","Merge my notes",true)}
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
  <header class="ifs-head"><h2 id="local-title" tabindex="-1">Hive Local</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close Hive Local">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="local-tool" id="local-tool">
      <div id="local-tabs" class="local-modes" role="group" aria-label="Hive Local views">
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
        <p class="field-help local-privacy">${glyph("device")}<span>This tab can restore local drafts for 30 minutes. Closing this sheet clears its text. No cloud fallback.</span></p>
      </section>
      <section id="local-disabled" hidden><p>On-device tools are off in this browser.</p><button id="local-enable" type="button" class="primary-button">Turn on Hive Local</button></section>
      <section id="local-library" hidden>
        <div class="local-line"><h3>On this browser</h3><strong id="local-total"></strong></div>
        <div class="local-card local-list" id="local-packs"></div>
        <div class="local-card local-list">
          <label class="local-pref">On-device tools<input type="checkbox" id="local-enabled" role="switch"></label>
          <label class="local-pref"><span>Download Writing in the background<small id="local-background-info">731 MB · Uses mobile data or Wi-Fi while InFlite is open.</small></span><input type="checkbox" id="local-background" role="switch" aria-label="Download Writing in the background" aria-describedby="local-background-info"></label>
          <label class="local-pref"><span>Use Writing automatically<small>Handle short writing requests on this device when installed.</small></span><input type="checkbox" id="local-automatic" role="switch" aria-label="Use Writing automatically"></label>
          <label class="local-pref"><span>Check InFlite data<small>Choose sources and optional Today checks in Settings → Hive. Only lookup details leave your device. Your chat and local drafts stay here until you share them.</small></span><input type="checkbox" id="local-lookups" role="switch" aria-label="Check InFlite data"></label>
          <label class="local-pref">Remove after 30 days unused<input type="checkbox" id="local-cleanup" role="switch"></label>
        </div>
        <p class="field-help">Hive checks for unused downloads when you open it. This browser shares the files across InFlite apps and may reclaim storage.</p>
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
      <button type="button" class="ifl-row" data-open="local" aria-haspopup="dialog">${glyph("device")}Hive Local</button>
      <button class="ifl-row" data-open="follow-through" aria-haspopup="dialog">${glyph("activity")}Follow-through</button>
      <button class="ifl-row" data-open="runs" aria-haspopup="dialog">${glyph("clock")}Recent runs</button>
      <button class="ifl-row" data-open="inbox" aria-haspopup="dialog">${glyph("code")}Tasks</button>
      <button class="ifl-row" data-open="ride-watch" aria-haspopup="dialog">${glyph("clock")}Plan and watch my ride</button>
    </nav>
    <nav class="workspace-tools ifl-list" aria-label="Workspace settings and tools">
      <button class="ifl-row" data-open="patches" aria-haspopup="dialog">${glyph("doc")}Draft changes</button>
      <button class="ifl-row" data-open="environments" aria-haspopup="dialog">${glyph("cloud")}Cloud environments</button>
      <button class="ifl-row" data-open="schedules" aria-haspopup="dialog">${glyph("clock")}Scheduled work</button>
      <button class="ifl-row" data-open="usage" aria-haspopup="dialog">${glyph("activity")}Usage</button>
      <button class="ifl-row" data-open="settings" aria-haspopup="dialog">${glyph("settings")}Settings</button>
    </nav>
  </div>
</dialog>
<dialog id="runs-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="runs-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="runs-title" tabindex="-1">Recent runs</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close recent runs">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="button-row"><button id="refresh-runs" class="quiet-button" type="button">Refresh runs</button></div>
    <p id="runs-feedback" class="field-feedback" role="status"></p>
    <div id="runs-list" class="record-list hive-record-group ifl-list"></div>
  </div>
</dialog>
<dialog id="run-timeline-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="run-timeline-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="run-timeline-title" tabindex="-1">Run timeline</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close run timeline">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="record-card hive-run-state">
      <h3 id="run-heading"></h3>
      <p id="run-state" role="status"></p>
      <p id="run-checkpoint" class="field-help"></p>
      <div id="run-updated"></div>
      <div class="button-row run-actions">
        <button id="run-open-result" class="quiet-button" type="button" hidden>Open conversation</button>
        <button id="run-prepare-draft" class="quiet-button" type="button" aria-haspopup="dialog" hidden>Prepare draft</button>
        <button id="run-resume" class="primary-button" type="button" hidden>Resume from checkpoint</button>
        <button id="run-stop" class="danger-text" type="button" hidden>Stop run</button>
      </div>
    </div>
    <section id="run-subtasks" class="run-subtasks" aria-labelledby="run-subtasks-title" hidden>
      <h3 id="run-subtasks-title">Subtasks</h3>
      <div id="run-subtask-list" class="ifl-list"></div>
    </section>
    <ol id="run-events" class="ifl-list hive-run-events" aria-label="Saved events"></ol>
    <p id="run-feedback" class="field-feedback" role="status"></p>
    <div class="button-row">
      <button id="run-more" class="quiet-button" type="button" hidden>Load more events</button>
      <button id="run-refresh" class="quiet-button" type="button">Refresh timeline</button>
      <button id="run-copy-link" class="text-button" type="button" hidden>Copy run link</button>
    </div>
  </div>
</dialog>
<dialog id="run-draft-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="run-draft-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="run-draft-title" tabindex="-1">Draft from this run</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close draft preview">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="form-grid"><label>Destination<select id="run-draft-target"><option value="notes">Notes</option><option value="mail">Mail</option><option value="calendar">Calendar</option></select></label></div>
    <article id="run-draft-reading" class="record-card run-draft-reading" hidden aria-labelledby="run-draft-heading">
      <h3 id="run-draft-heading"></h3>
      <p id="run-draft-note" class="field-help"></p>
      <div id="run-draft-preview" class="run-draft-preview"></div>
    </article>
    <p id="run-draft-feedback" class="field-feedback" role="status"></p>
    <div class="dialog-sticky-actions run-draft-actions"><button id="run-draft-open" type="button" class="primary-button" disabled>Open draft</button></div>
  </div>
</dialog>
<dialog id="inbox-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="inbox-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="inbox-title" tabindex="-1">Tasks</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close tasks">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="inbox-toolbar">
      <div class="inbox-filter-segments ifl-segs" role="group" aria-label="Filter tasks">
        <button type="button" data-inbox-filter="all" aria-pressed="true">All</button>
        <button type="button" data-inbox-filter="active" aria-pressed="false">In progress</button>
        <button type="button" data-inbox-filter="review" aria-pressed="false">Attention</button>
        <button type="button" data-inbox-filter="finished" aria-pressed="false">Finished</button>
      </div>
      <label class="sr-only" for="inbox-filter">Status</label>
      <select id="inbox-filter"><option value="all">All tasks</option><option value="active">In progress</option><option value="review">Needs attention</option><option value="finished">Finished</option></select>
      <button id="refresh-inbox" class="icon-button ifl-icon-btn" type="button" aria-label="Refresh tasks" title="Refresh tasks">${glyph("refresh")}</button>
    </div>
    <p id="inbox-feedback" class="field-feedback" role="status"></p>
    <div id="inbox-list" class="record-list hive-record-group ifl-list"></div>
    <button id="more-inbox" class="quiet-button" type="button" hidden>Load more tasks</button>
  </div>
</dialog>
<dialog id="task-options-dialog" class="hive-dialog ifl-sheet" aria-labelledby="task-options-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="task-options-title" tabindex="-1">Conversation context</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close conversation context">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content"><div class="conversation-context">
    <button type="button" class="quiet-button" data-open="local" aria-haspopup="dialog">${glyph("device")} Open Hive Local</button>
    <div class="conversation-reuse">
      <label for="conversation-context-consent">Use matching conversations <input id="conversation-context-consent" type="checkbox" aria-describedby="conversation-context-help" checked></label>
      <p id="conversation-context-help" class="field-help">For this reply, Hive may use relevant earlier conversations. It shows the sources with its answer.</p>
    </div>
    <label id="fitness-control" class="fitness-control" hidden><input id="fitness-consent" type="checkbox"> Include my Fitness summary and relevant cycling or synced time trial figures</label>
    <div id="repository-discovery" class="repository-discovery" hidden>
      <p id="repository-discovery-status" class="field-help" role="status"></p>
      <div id="repository-candidates" class="button-row"></div>
    </div>
    <div id="repository-control" class="context-fields" hidden>
      <label>Repository<select id="repository" aria-describedby="repository-note"><option value="">Select repository</option></select></label>
      <label>Cloud environment<select id="coding-environment"><option value="">Default environment</option></select></label>
    </div>
    <div id="coding-options" class="context-settings" hidden>
      <p id="code-review-prompt" class="field-help" hidden></p>
      <p id="repository-note" class="field-help">Name a repository in your message, or choose one here.</p>
      <div class="button-row">
        <button id="attach-context" type="button" class="quiet-button" aria-haspopup="dialog">Add specific sources</button>
        <button id="manage-environments" type="button" class="quiet-button" data-open="environments" aria-haspopup="dialog">Manage environments</button>
      </div>
      <details class="coding-permissions"><summary>Permissions and costs</summary><p class="field-help">During a code task, Hive can inspect this repository, edit files and run checks in an isolated workspace. You review any changes before publishing a draft pull request.</p><p id="coding-allowance" class="field-help">$2 task allowance (best effort). Additional or delayed charges may apply. Sandbox compute is billed separately.</p></details>
      <p id="coding-health" class="field-help" role="status" hidden></p>
      <div class="button-row context-approval">
        <button id="answer-in-chat" type="button" class="quiet-button" hidden>Discuss in chat</button>
        <button id="start-coding" type="button" class="primary-button" aria-describedby="coding-allowance start-coding-feedback" hidden>Start code task</button>
      </div>
      <p id="start-coding-feedback" class="field-feedback" role="status" aria-live="polite"></p>
    </div>
  </div></div>
</dialog>
<dialog id="environments-dialog" class="hive-dialog ifl-sheet wide-dialog environments-dialog" aria-labelledby="environments-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="environments-title" tabindex="-1">Cloud environments</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close cloud environments">${glyph("x")}</button></header><div class="ifs-body dialog-content"><div id="environments-upgrade" class="notice-inline" hidden><p>Enable cloud environment settings to save repository setup and verification commands.</p><button id="upgrade-environments" type="button" class="primary-button">Enable cloud environments</button></div><div class="environments-layout"><section id="environment-directory" class="environment-directory" aria-label="Saved cloud environments" hidden><div id="environment-toolbar" class="section-toolbar"><h3>Your environments</h3><button id="new-environment" type="button" class="quiet-button with-glyph" aria-label="New environment">${glyph("plus")}New</button></div><div id="environments-list" class="environment-list ifl-list"></div></section><section id="environment-detail" class="environment-detail" hidden><div id="environment-empty" class="environment-empty ifl-empty" hidden><div class="environment-illustration">${glyph("cloud")}</div><h3>No environments yet</h3><p>Save a repository, branch and setup commands for future tasks.</p><button id="create-first-environment" type="button" class="primary-button">Create environment</button></div><form id="environment-form" class="form-grid" hidden><div class="section-toolbar"><h3 id="environment-form-title" tabindex="-1">New environment</h3><button id="cancel-environment-edit" type="button" class="text-button">Cancel</button></div><input id="environment-id" type="hidden"><label>Name<input id="environment-name" maxlength="80" required placeholder="InFlite development" autocomplete="off"></label><div class="two-fields"><label>Repository<select id="environment-repository" required><option value="">Select repository</option></select></label><label>Branch<input id="environment-branch" maxlength="200" placeholder="Default branch" autocomplete="off" spellcheck="false"></label></div><label><span>Setup command <span class="optional">optional</span></span><textarea id="environment-setup" rows="3" maxlength="8000" spellcheck="false" placeholder="npm ci --ignore-scripts"></textarea><span class="field-help">Runs before Hive starts the task.</span></label><label><span>Verification command <span class="optional">optional</span></span><textarea id="environment-test" rows="2" maxlength="8000" spellcheck="false" placeholder="npm run test:hive"></textarea><span class="field-help">Hive runs this to check its work.</span></label><details class="environment-advanced"><summary>Compute &amp; network</summary><div class="two-fields"><label>Cloud machine<select id="environment-machine"><option value="small">Small · 1 CPU / 1 GB</option><option value="medium" selected>Medium · 2 CPU / 4 GB</option><option value="large">Large · 4 CPU / 16 GB</option></select></label><label>Network access<select id="environment-network"><option value="dependencies">Package downloads</option><option value="off">Off</option></select></label></div><p class="field-help">Package downloads allow supported registries and browser runtimes. Saved GitHub and OpenAI credentials stay outside the workspace.</p></details><div class="button-row environment-save-actions"><button id="save-environment" type="submit" class="primary-button">Save environment</button><button id="use-environment" type="button" class="quiet-button" hidden>Use for next task</button></div><p id="environment-feedback" class="field-feedback" role="status"></p><div id="environment-editor-actions" class="button-row environment-editor-actions" hidden><button id="duplicate-environment" type="button" class="text-button">Duplicate</button><button id="archive-environment" type="button" class="text-button danger-text">Archive</button></div></form></section></div><p id="environments-feedback" class="field-feedback" role="status"></p></div></dialog>
<dialog id="settings-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="settings-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="settings-title" tabindex="-1">Hive settings</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close settings">${glyph("x")}</button></header><div class="ifs-body dialog-content"><div class="ifl-list workspace-tools"><button type="button" class="ifl-row" data-open="local" aria-haspopup="dialog">${glyph("device")}<span class="ifl-tx">Hive Local</span>${glyph("chevron")}</button></div><section class="settings-section"><h3>OpenAI connection</h3><div id="provider-health" class="health-summary"></div><form id="provider-form" class="form-grid"><label>API key<input id="provider-key" type="password" autocomplete="off" spellcheck="false" placeholder="Enter a key to connect or replace it"></label><label>Model<select id="provider-model"><option value="gpt-6.2-sol">GPT-6.2 Sol</option><option value="custom">Enter a model ID…</option></select></label><label id="custom-model-label" hidden>Model ID<input id="provider-custom-model" autocomplete="off" spellcheck="false" placeholder="Model ID"></label><p id="model-help" class="field-help">Available models are checked against your OpenAI project.</p><div class="button-row"><button class="primary-button" type="submit" id="save-provider">Save connection</button><button id="load-models" type="button">Refresh models</button></div></form><div class="button-row"><button id="test-provider">Test with a short response</button><label class="small-toggle"><input id="test-research" type="checkbox"> Include web search</label></div><p id="provider-feedback" class="field-feedback" role="status"></p><button id="remove-provider" class="text-button danger-text">Remove saved key</button></section><section class="settings-section"><h3>GitHub connection <span class="optional">optional</span></h3><p>Connect to inspect private repositories or publish a reviewed draft pull request.</p><p id="github-health" class="field-feedback"></p><form id="github-form" class="form-grid"><label>GitHub token<input id="github-token" type="password" autocomplete="off" spellcheck="false" placeholder="Fine-grained token for your repositories"></label><div class="button-row"><button type="submit" class="primary-button">Save GitHub connection</button><button id="remove-github" type="button" class="danger-text">Remove</button></div></form><p id="github-feedback" class="field-feedback" role="status"></p></section><section class="settings-section"><form id="preferences-form" class="form-grid"><div class="settings-group"><h3>Memory</h3><p class="field-help">Hive uses the personal context you save when memory is enabled.</p><label class="check-label"><input id="memory-enabled" type="checkbox"> Use my saved personal context</label><label>Personal context<textarea id="memory-text" rows="4" maxlength="8000" placeholder="Preferences or background you want Hive to remember"></textarea></label><div class="button-row"><button id="clear-memory" type="button">Clear saved memory</button></div></div><div class="settings-group"><h3>Limits &amp; scheduling</h3><div class="two-fields"><label>Daily request allowance<input id="daily-request-limit" type="number" min="1" max="100" value="20" required></label><label>Daily estimated budget (USD)<input id="daily-budget" type="number" min="0.01" step="0.01" placeholder="No budget threshold"></label></div><p class="field-help">Cost estimates guide new requests. Requests already in progress and unreported usage may add to the final bill.</p><label>Default timezone<input id="default-timezone" list="timezones" autocomplete="off" value="Europe/London" required></label></div><div class="button-row"><button type="submit" class="primary-button">Save preferences</button></div><p id="preferences-feedback" class="field-feedback" role="status"></p></form></section></div></dialog>
<dialog id="usage-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="usage-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="usage-title" tabindex="-1">Your activity</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close usage">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="usage-period" class="muted"></p><div id="usage-totals" class="metric-grid"></div><p id="usage-note" class="field-help"></p><h3>Recent requests</h3><div id="usage-requests" class="record-list"></div></div></dialog>
<dialog id="briefs-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="briefs-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="briefs-title" tabindex="-1">Saved briefs</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close briefs">${glyph("x")}</button></header><div class="ifs-body dialog-content"><button id="briefs-follow-through" class="quiet-button" type="button" data-open="follow-through" aria-haspopup="dialog">Open follow-through</button><div id="briefs-list" class="record-list hive-record-group ifl-list"></div><section id="brief-detail" hidden aria-label="Brief details"></section></div></dialog>
<dialog id="context-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="context-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="context-title" tabindex="-1">Add specific sources</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close context">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="context-repository" class="muted"></p><p class="field-help">Hive explores this repository automatically. Add files, pull requests or logs to highlight something specific.</p><div class="two-fields"><label>Source<select id="context-kind"><option value="file">Repository files</option><option value="pull">Pull requests</option><option value="job">Workflow jobs</option></select></label><label id="context-ref-label">Revision (optional)<input id="context-ref" autocomplete="off" spellcheck="false" placeholder="Default branch"></label></div><div class="button-row"><button id="context-refresh">Load sources</button><input id="context-search" type="search" placeholder="Filter sources" aria-label="Filter repository sources"></div><p id="context-feedback" class="field-feedback" role="status"></p><div id="context-list" class="context-list"></div><div class="dialog-sticky-actions"><button id="context-attach" class="primary-button">Add selected sources</button></div></div></dialog>
<dialog id="patches-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="patches-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="patches-title" tabindex="-1">Draft changes</h2><button id="close-patches" class="ifs-btn icon-button" type="button" data-close aria-label="Close draft changes">${glyph("x")}</button></header><div class="ifs-body dialog-content"><div id="review-toolbar" class="button-row" hidden><button id="back-to-tasks" class="quiet-button" type="button" hidden>Back to tasks</button><button id="refresh-review" class="quiet-button" type="button">Refresh review</button></div><div id="patches-list" class="record-list"></div><section id="patch-detail" hidden></section><p id="patch-feedback" class="field-feedback" role="status"></p></div></dialog>
<dialog id="schedules-dialog" class="hive-dialog ifl-sheet wide-dialog" aria-labelledby="schedules-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="schedules-title" tabindex="-1">Scheduled tasks</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close schedules">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="scheduling-status" class="notice-inline"></p><div class="button-row"><button id="new-schedule" class="primary-button">＋ New task</button><button id="stop-schedules" class="danger-text">Pause all tasks</button></div><div id="schedules-list" class="record-list"></div><form id="schedule-form" class="form-grid settings-section" hidden><h3 id="schedule-form-title">New scheduled task</h3><input id="schedule-id" type="hidden"><label>Title<input id="schedule-title" maxlength="160" placeholder="Weekly research briefing"></label><label>Task<textarea id="schedule-prompt" rows="3" maxlength="4000" required placeholder="What should Hive do?"></textarea></label><div class="two-fields"><label>Workspace<select id="schedule-mode"><option value="research">Research</option><option value="developer">Developer</option><option value="personal">Personal</option><option value="fitness">Cycling &amp; fitness</option><option value="tasks">Task planning</option></select></label><label>Repeat<select id="schedule-kind"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="interval">Every few hours</option></select></label></div><label id="schedule-repository-label" hidden>Repository<select id="schedule-repository"><option value="">Select repository</option></select></label><label id="schedule-fitness-control" class="check-label" hidden><input id="schedule-fitness-consent" type="checkbox"> Include my current Fitness summary each time this task runs</label><section id="schedule-context-section" hidden><h4>Repository context</h4><div id="schedule-context" class="context-chips"></div><button id="schedule-use-context" type="button">Use attached conversation context</button></section><div class="two-fields"><label id="schedule-time-label">Local time<input id="schedule-time" type="time" value="08:00"></label><label id="schedule-interval-label" hidden>Every (hours)<input id="schedule-interval" type="number" min="1" max="168" value="24"></label><label>Timezone<input id="schedule-timezone" list="timezones" autocomplete="off" value="Europe/London" required></label></div><fieldset id="schedule-weekdays" hidden><legend>Days</legend><div class="weekday-row">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day,i)=>`<label><input type="checkbox" name="weekday" value="${i}"${i===1?" checked":""}> ${day}</label>`).join("")}</div></fieldset><p class="field-help">New tasks are saved paused. Enable a task when you are ready for recurring API usage.</p><div class="button-row"><button type="submit" class="primary-button">Save task</button><button id="cancel-schedule-edit" type="button">Cancel</button></div><p id="schedule-feedback" class="field-feedback" role="status"></p></form><section id="schedule-runs" class="settings-section" hidden><h3 id="schedule-runs-title">Run history</h3><div id="schedule-runs-list" class="record-list"></div></section></div></dialog>
<datalist id="timezones"></datalist><noscript><p class="notice-card">Hive needs JavaScript to manage conversations.</p></noscript>`;
}
