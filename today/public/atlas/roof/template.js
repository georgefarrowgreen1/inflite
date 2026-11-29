// Atlas uses the same glyph paths as the InFlite header.
const glyphPaths = {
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
const glyph = name => `<svg class="atlas-glyph" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphPaths[name]}</svg>`;

// Static trusted markup, shared by the native module and legacy bootstrap.
export function atlasMarkup() {
  return `<div class="atlas-sky sky" aria-hidden="true"><canvas></canvas></div>
<header class="atlas-header">
  <button id="navigation-toggle" class="icon-button" aria-label="Open conversations" aria-haspopup="dialog" aria-controls="navigation-dialog" aria-expanded="false">${glyph("menu")}</button>
  <a class="atlas-brand" href="/atlas">Atlas</a>
  <div class="atlas-header-actions">
    <button id="connection-status" class="connection-status" data-open="settings"><span class="status-dot" aria-hidden="true"></span><span id="connection-label">Checking connection</span></button>
    <button id="header-environments" class="chrome-button environment-nav" aria-label="Cloud environments" data-open="environments" aria-haspopup="dialog">${glyph("cloud")}<span>Environments</span></button>
    <button id="open-workspace" class="chrome-button" data-open="workspace" aria-haspopup="dialog" aria-label="Workspace tools"><span>Workspace</span>${glyph("settings")}</button>
    <a class="inflite-link chrome-button" href="/" aria-label="Open InFlite Today"><span>InFlite</span>${glyph("external")}</a>
  </div>
</header>
<div id="session-notice" class="session-notice" role="status">Checking your session…</div>
<div id="atlas-private" class="atlas-layout">
<aside id="sidebar-slot" class="atlas-sidebar" aria-label="Workspace navigation">
  <div id="atlas-sidebar" class="conversation-navigation">
    <button id="new-chat" class="primary-button">${glyph("plus")} New conversation</button><nav class="sidebar-tools" aria-label="Coding workspace"><button type="button" data-open="inbox" aria-haspopup="dialog">${glyph("code")}Tasks</button><button type="button" data-open="environments">${glyph("cloud")}Cloud environments</button></nav>
    <label class="sr-only" for="conversation-search">Find a conversation</label>
    <div class="atlas-search ifl-field">${glyph("search")}<input id="conversation-search" class="sidebar-search" type="search" placeholder="Search conversations" autocomplete="off"><button id="clear-conversation-search" class="icon-button ifl-icon-btn" type="button" aria-label="Clear search" hidden>${glyph("x")}</button></div>
    <div class="sidebar-heading"><h2>Conversations</h2><label class="small-toggle"><input id="show-archived" type="checkbox"> Archived</label></div>
    <nav id="conversation-list" class="conversation-list ifl-list" aria-label="Saved conversations"><p class="muted empty-small">Your conversations will appear here.</p></nav>
  </div>
</aside>
<main id="conversation-main" class="conversation-main"><section id="setup-banner" class="notice-card" hidden><div><h2>Finish setting up Atlas</h2><p id="setup-message">Prepare storage for conversations, sources and saved work.</p></div><button id="upgrade-storage" class="primary-button">Prepare workspace</button></section><div class="conversation-toolbar"><div><p id="workspace-label" class="eyebrow">Research</p><h1 id="conversation-title">New conversation</h1></div><details id="conversation-menu" class="action-menu" hidden><summary aria-label="Conversation actions">${glyph("more")}</summary><div class="atlas-glass--window"><button id="rename-conversation">Rename</button><button id="summarize-conversation">Summarize older context</button><button id="export-conversation">Export conversation</button><button id="archive-conversation">Archive</button><button id="delete-conversation" class="danger-text">Delete</button></div></details></div><div id="thread-summary" class="thread-summary" hidden><details><summary>Earlier context summary</summary><p id="thread-summary-text"></p></details></div><div id="older-history" class="older-history" hidden><button id="load-older-messages" class="text-button">Load older messages</button></div><div class="conversation-feed"><section id="messages" class="messages" aria-label="Conversation" tabindex="-1"></section><button id="jump-to-latest" class="jump-to-latest" type="button" aria-controls="messages" hidden>${glyph("up")}<span>Jump to latest</span></button></div><div id="conversation-status" class="conversation-status" role="status" aria-live="polite"></div>
<form id="composer" class="composer atlas-glass--control">
  <div id="attached-context" class="context-chips" aria-label="Attached context"></div>
  <div id="coding-continue-note" class="coding-continue-note" hidden><span id="coding-continue-label"></span><button id="clear-coding-continuation" type="button" class="text-button">Cancel</button></div>
  <label class="sr-only" for="prompt">Message Atlas</label><textarea id="prompt" rows="2" maxlength="12000" placeholder="What should we work on?" autocomplete="off"></textarea>
  <div id="repository-control" class="repository-control composer-context" hidden>
    <div class="composer-context-field repository-context">
      ${glyph("code")}<span id="repository-display" class="composer-context-label" aria-hidden="true"></span>
      <label class="sr-only" for="repository">Repository</label><select id="repository" aria-describedby="repository-note"><option value="">Select repository</option></select>
    </div>
    <div class="composer-context-field environment-context">
      ${glyph("cloud")}<span id="environment-display" class="composer-context-label" aria-hidden="true"></span>
      <label class="sr-only" for="coding-environment">Cloud environment</label><select id="coding-environment"><option value="">Default environment</option></select>
    </div>
    <button id="manage-environments" type="button" class="icon-button" data-open="environments" aria-label="Manage cloud environments" title="Manage cloud environments">${glyph("settings")}</button>
  </div>
  <div class="composer-bottom"><div class="composer-controls"><div id="composer-intent" class="intent-switch" role="group" aria-label="Task mode" hidden><button id="intent-code" type="button" aria-pressed="true">Code</button><button id="intent-ask" type="button" aria-pressed="false">Ask</button></div><button id="composer-options" type="button" class="quiet-button composer-options" data-open="task-options" aria-haspopup="dialog" aria-label="Task options">${glyph("more")}<span id="composer-mode-label">Research</span></button></div><div class="composer-actions"><button id="start-coding" type="button" class="primary-button" aria-describedby="coding-feedback" hidden>Work on task</button><button id="stop-response" type="button" class="quiet-button" hidden>Stop</button><button id="send" type="submit" class="primary-button" disabled>Send</button></div></div>
  <div class="composer-assistance"><p id="composer-hint" class="field-help"></p><button id="background-answer" class="text-button" type="button" hidden>${glyph("clock")}Run in background</button><button id="parallel-research" class="text-button" type="button" hidden>Research in parallel</button><button id="connect-provider" class="text-button" type="button" data-open="settings" hidden>Connect provider</button><p id="coding-feedback" class="field-feedback" role="status"></p></div>
</form></main>
<section id="atlas-destination" class="atlas-destination" aria-labelledby="atlas-destination-title" hidden>
  <div id="atlas-destination-scroll" class="atlas-destination-scroll">
    <div class="atlas-destination-column">
      <header class="atlas-destination-header">
        <h1 id="atlas-destination-title" class="atlas-destination-title" tabindex="-1"></h1>
        <div id="atlas-destination-actions" class="atlas-destination-actions">
          <button id="run-back-to-list" type="button" class="quiet-button" data-open="inbox" hidden>All tasks</button>
        </div>
      </header>
      <div id="atlas-destination-body"></div>
    </div>
  </div>
</section>
</div>
<template id="welcome-template">
  <div class="welcome">
    <div class="welcome-heading"><div class="welcome-mark" aria-hidden="true"><img src="/atlas.svg" width="36" height="36" alt=""></div><h2>What shall we work on?</h2></div>
    <div class="starter-grid ifl-list">
      <button type="button" class="ifl-row" data-starter="Help me research a question and compare reliable sources." data-mode="research">${glyph("doc")}<span class="ifl-tx">Research with sources</span>${glyph("chevron")}</button>
      <button type="button" class="ifl-row" data-starter="Help me investigate a failure in my repository." data-mode="developer">${glyph("code")}<span class="ifl-tx">Investigate a code issue</span>${glyph("chevron")}</button>
      <button type="button" class="ifl-row" data-starter="Help me turn an idea into a practical plan." data-mode="personal">${glyph("clock")}<span class="ifl-tx">Make a practical plan</span>${glyph("chevron")}</button>
    </div>
    <button class="ifl-row ride-starter" data-ride-starter type="button" aria-haspopup="dialog">${glyph("clock")}<span class="ifl-tx">Plan and watch my ride</span>${glyph("chevron")}</button>
    <div class="welcome-actions">
      <button type="button" class="quiet-button" data-history aria-label="Conversation history">${glyph("menu")}History</button>
      <button type="button" class="quiet-button" data-open="runs">${glyph("clock")}Recent runs</button>
    </div>
  </div>
</template>
<div id="toast" class="ifm-say sr-only" role="status" aria-live="polite"></div>
<dialog id="navigation-dialog" class="atlas-dialog ifl-sheet" aria-labelledby="navigation-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="navigation-title" tabindex="-1">Conversations</h2><button id="navigation-close" class="ifs-btn icon-button" type="button" data-close aria-label="Close conversations">${glyph("x")}</button></header>
  <div id="navigation-slot" class="ifs-body"></div>
</dialog>
<dialog id="follow-through-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="follow-through-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="follow-through-title" tabindex="-1">Follow-through</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close follow-through">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content" id="follow-through-body"></div>
</dialog>
<dialog id="ride-watch-dialog" class="atlas-dialog ifl-sheet" aria-labelledby="ride-watch-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="ride-watch-title" tabindex="-1">Plan and watch my ride</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close ride planner">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content"><div id="ride-watch-body" class="atlas-ride"></div></div>
</dialog>
<dialog id="workspace-dialog" class="atlas-dialog ifl-sheet" aria-labelledby="workspace-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="workspace-title" tabindex="-1">Workspace</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close workspace">${glyph("x")}</button></header>
  <div class="ifs-body">
    <nav class="workspace-tools ifl-list" aria-label="Workspace tools">
      <button class="ifl-row" data-open="ride-watch" aria-haspopup="dialog">${glyph("clock")}Plan and watch my ride</button>
      <button class="ifl-row" data-open="runs" aria-haspopup="dialog">${glyph("activity")}Recent runs</button>
      <button class="ifl-row" data-open="inbox" aria-haspopup="dialog">${glyph("code")}Tasks</button>
      <button class="ifl-row" data-open="environments">${glyph("cloud")}Cloud environments</button>
      <button class="ifl-row" data-open="follow-through" aria-haspopup="dialog">${glyph("activity")}Follow-through</button>
      <button class="ifl-row" data-open="briefs">${glyph("doc")}Saved briefs</button>
      <button class="ifl-row" data-open="schedules">${glyph("clock")}Scheduled work</button>
      <button class="ifl-row" data-open="patches"><span aria-hidden="true">⌘</span>Draft changes</button>
      <button class="ifl-row" data-open="usage">${glyph("activity")}Usage</button>
      <button class="ifl-row" data-open="settings">${glyph("settings")}Settings</button>
    </nav>
  </div>
</dialog>
<dialog id="runs-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="runs-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="runs-title" tabindex="-1">Recent runs</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close recent runs">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="button-row"><button id="refresh-runs" class="quiet-button" type="button">Refresh runs</button></div>
    <p id="runs-feedback" class="field-feedback" role="status"></p>
    <div id="runs-list" class="record-list atlas-record-group ifl-list"></div>
  </div>
</dialog>
<dialog id="run-timeline-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="run-timeline-title">
  <div class="ifs-grab" aria-hidden="true"></div>
  <header class="ifs-head"><h2 id="run-timeline-title" tabindex="-1">Run timeline</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close run timeline">${glyph("x")}</button></header>
  <div class="ifs-body dialog-content">
    <div class="record-card atlas-run-state">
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
    <ol id="run-events" class="ifl-list atlas-run-events" aria-label="Saved events"></ol>
    <p id="run-feedback" class="field-feedback" role="status"></p>
    <div class="button-row">
      <button id="run-more" class="quiet-button" type="button" hidden>Load more events</button>
      <button id="run-refresh" class="quiet-button" type="button">Refresh timeline</button>
      <button id="run-copy-link" class="text-button" type="button" hidden>Copy run link</button>
    </div>
  </div>
</dialog>
<dialog id="run-draft-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="run-draft-title">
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
<dialog id="inbox-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="inbox-title">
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
    <div id="inbox-list" class="record-list atlas-record-group ifl-list"></div>
    <button id="more-inbox" class="quiet-button" type="button" hidden>Load more tasks</button>
  </div>
</dialog>
<dialog id="task-options-dialog" class="atlas-dialog ifl-sheet" aria-labelledby="task-options-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="task-options-title" tabindex="-1">Task options</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close task options">${glyph("x")}</button></header><div class="ifs-body dialog-content"><label class="mode-select-label">Workspace<select id="mode"><option value="research">Research</option><option value="developer">Developer</option><option value="personal">Personal</option><option value="fitness">Cycling &amp; fitness</option><option value="tasks">Task planning</option></select></label><div id="mode-choices" class="mode-choices ifl-list" role="group" aria-label="Workspace" hidden></div><label id="fitness-control" class="fitness-control" hidden><input id="fitness-consent" type="checkbox"> Include my Fitness summary</label><div id="coding-options" class="coding-options" hidden><p id="repository-note" class="field-help" hidden>Atlas finds and reads relevant files automatically.</p><button id="attach-context" type="button" class="quiet-button" aria-label="Add specific sources (optional)">Add specific sources</button><button id="task-options-environments" class="quiet-button with-glyph" type="button" data-open="environments" hidden>${glyph("cloud")}Cloud environments</button><details class="coding-permissions"><summary>Permissions &amp; costs</summary><p class="field-help">Atlas can explore this repository, edit files and run commands in an isolated workspace. Review the result before publishing a draft pull request.</p><p id="coding-allowance" class="field-help">$2 task allowance (best effort); additional or delayed charges may apply. Sandbox compute is billed separately.</p></details><p id="coding-health" class="field-help" role="status" hidden></p></div></div></dialog>
<dialog id="environments-dialog" class="atlas-dialog ifl-sheet wide-dialog environments-dialog" aria-labelledby="environments-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="environments-title" tabindex="-1">Cloud environments</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close cloud environments">${glyph("x")}</button></header><div class="ifs-body dialog-content"><div id="environments-upgrade" class="notice-inline" hidden><p>Enable cloud environment settings to save repository setup and verification commands.</p><button id="upgrade-environments" type="button" class="primary-button">Enable cloud environments</button></div><div class="environments-layout"><section id="environment-directory" class="environment-directory" aria-label="Saved cloud environments" hidden><div id="environment-toolbar" class="section-toolbar"><h3>Your environments</h3><button id="new-environment" type="button" class="quiet-button with-glyph" aria-label="New environment">${glyph("plus")}New</button></div><div id="environments-list" class="environment-list ifl-list"></div></section><section id="environment-detail" class="environment-detail" hidden><div id="environment-empty" class="environment-empty ifl-empty" hidden><div class="environment-illustration">${glyph("cloud")}</div><h3>No environments yet</h3><p>Save a repository, branch and setup commands for future tasks.</p><button id="create-first-environment" type="button" class="primary-button">Create environment</button></div><form id="environment-form" class="form-grid" hidden><div class="section-toolbar"><h3 id="environment-form-title" tabindex="-1">New environment</h3><button id="cancel-environment-edit" type="button" class="text-button">Cancel</button></div><input id="environment-id" type="hidden"><label>Name<input id="environment-name" maxlength="80" required placeholder="InFlite development" autocomplete="off"></label><div class="two-fields"><label>Repository<select id="environment-repository" required><option value="">Select repository</option></select></label><label>Branch<input id="environment-branch" maxlength="200" placeholder="Default branch" autocomplete="off" spellcheck="false"></label></div><label><span>Setup command <span class="optional">optional</span></span><textarea id="environment-setup" rows="3" maxlength="8000" spellcheck="false" placeholder="npm ci --ignore-scripts"></textarea><span class="field-help">Runs before Atlas starts the task.</span></label><label><span>Verification command <span class="optional">optional</span></span><textarea id="environment-test" rows="2" maxlength="8000" spellcheck="false" placeholder="npm run test:atlas"></textarea><span class="field-help">Atlas runs this to check its work.</span></label><details class="environment-advanced"><summary>Compute &amp; network</summary><div class="two-fields"><label>Cloud machine<select id="environment-machine"><option value="small">Small · 1 CPU / 1 GB</option><option value="medium" selected>Medium · 2 CPU / 4 GB</option><option value="large">Large · 4 CPU / 16 GB</option></select></label><label>Network access<select id="environment-network"><option value="dependencies">Package downloads</option><option value="off">Off</option></select></label></div><p class="field-help">Package downloads allow supported registries and browser runtimes. Saved GitHub and OpenAI credentials stay outside the workspace.</p></details><div class="button-row environment-save-actions"><button id="save-environment" type="submit" class="primary-button">Save environment</button><button id="use-environment" type="button" class="quiet-button" hidden>Use for next task</button></div><p id="environment-feedback" class="field-feedback" role="status"></p><div id="environment-editor-actions" class="button-row environment-editor-actions" hidden><button id="duplicate-environment" type="button" class="text-button">Duplicate</button><button id="archive-environment" type="button" class="text-button danger-text">Archive</button></div></form></section></div><p id="environments-feedback" class="field-feedback" role="status"></p></div></dialog>
<dialog id="settings-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="settings-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="settings-title" tabindex="-1">Atlas settings</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close settings">${glyph("x")}</button></header><div class="ifs-body dialog-content"><section class="settings-section"><h3>OpenAI connection</h3><div id="provider-health" class="health-summary"></div><form id="provider-form" class="form-grid"><label>API key<input id="provider-key" type="password" autocomplete="off" spellcheck="false" placeholder="Enter a key to connect or replace it"></label><label>Model<select id="provider-model"><option value="gpt-6.2-sol">GPT-6.2 Sol</option><option value="custom">Enter a model ID…</option></select></label><label id="custom-model-label" hidden>Model ID<input id="provider-custom-model" autocomplete="off" spellcheck="false" placeholder="Model ID"></label><p id="model-help" class="field-help">Available models are checked against your OpenAI project.</p><div class="button-row"><button class="primary-button" type="submit" id="save-provider">Save connection</button><button id="load-models" type="button">Refresh models</button></div></form><div class="button-row"><button id="test-provider">Test with a short response</button><label class="small-toggle"><input id="test-research" type="checkbox"> Include web search</label></div><p id="provider-feedback" class="field-feedback" role="status"></p><button id="remove-provider" class="text-button danger-text">Remove saved key</button></section><section class="settings-section"><h3>GitHub connection <span class="optional">optional</span></h3><p>Connect to inspect private repositories or publish a reviewed draft pull request.</p><p id="github-health" class="field-feedback"></p><form id="github-form" class="form-grid"><label>GitHub token<input id="github-token" type="password" autocomplete="off" spellcheck="false" placeholder="Fine-grained token for your repositories"></label><div class="button-row"><button type="submit" class="primary-button">Save GitHub connection</button><button id="remove-github" type="button" class="danger-text">Remove</button></div></form><p id="github-feedback" class="field-feedback" role="status"></p></section><section class="settings-section"><form id="preferences-form" class="form-grid"><div class="settings-group"><h3>Memory</h3><p class="field-help">Atlas uses the personal context you save when memory is enabled.</p><label class="check-label"><input id="memory-enabled" type="checkbox"> Use my saved personal context</label><label>Personal context<textarea id="memory-text" rows="4" maxlength="8000" placeholder="Preferences or background you want Atlas to remember"></textarea></label><div class="button-row"><button id="clear-memory" type="button">Clear saved memory</button></div></div><div class="settings-group"><h3>Limits &amp; scheduling</h3><div class="two-fields"><label>Daily request allowance<input id="daily-request-limit" type="number" min="1" max="100" value="20" required></label><label>Daily estimated budget (USD)<input id="daily-budget" type="number" min="0.01" step="0.01" placeholder="No budget threshold"></label></div><p class="field-help">Cost estimates guide new requests. Requests already in progress and unreported usage may add to the final bill.</p><label>Default timezone<input id="default-timezone" list="timezones" autocomplete="off" value="Europe/London" required></label></div><div class="button-row"><button type="submit" class="primary-button">Save preferences</button></div><p id="preferences-feedback" class="field-feedback" role="status"></p></form></section></div></dialog>
<dialog id="usage-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="usage-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="usage-title" tabindex="-1">Your activity</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close usage">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="usage-period" class="muted"></p><div id="usage-totals" class="metric-grid"></div><p id="usage-note" class="field-help"></p><h3>Recent requests</h3><div id="usage-requests" class="record-list"></div></div></dialog>
<dialog id="briefs-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="briefs-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="briefs-title" tabindex="-1">Saved briefs</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close briefs">${glyph("x")}</button></header><div class="ifs-body dialog-content"><button id="briefs-follow-through" class="quiet-button" type="button" data-open="follow-through" aria-haspopup="dialog">Open follow-through</button><div id="briefs-list" class="record-list atlas-record-group ifl-list"></div><section id="brief-detail" hidden aria-label="Brief details"></section></div></dialog>
<dialog id="context-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="context-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="context-title" tabindex="-1">Add specific sources</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close context">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="context-repository" class="muted"></p><p class="field-help">Atlas explores this repository automatically. Add files, pull requests or logs to highlight something specific.</p><div class="two-fields"><label>Source<select id="context-kind"><option value="file">Repository files</option><option value="pull">Pull requests</option><option value="job">Workflow jobs</option></select></label><label id="context-ref-label">Revision (optional)<input id="context-ref" autocomplete="off" spellcheck="false" placeholder="Default branch"></label></div><div class="button-row"><button id="context-refresh">Load sources</button><input id="context-search" type="search" placeholder="Filter sources" aria-label="Filter repository sources"></div><p id="context-feedback" class="field-feedback" role="status"></p><div id="context-list" class="context-list"></div><div class="dialog-sticky-actions"><button id="context-attach" class="primary-button">Add selected sources</button></div></div></dialog>
<dialog id="patches-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="patches-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="patches-title" tabindex="-1">Draft changes</h2><button id="close-patches" class="ifs-btn icon-button" type="button" data-close aria-label="Close draft changes">${glyph("x")}</button></header><div class="ifs-body dialog-content"><div id="review-toolbar" class="button-row" hidden><button id="back-to-tasks" class="quiet-button" type="button" hidden>Back to tasks</button><button id="refresh-review" class="quiet-button" type="button">Refresh review</button></div><div id="patches-list" class="record-list"></div><section id="patch-detail" hidden></section><p id="patch-feedback" class="field-feedback" role="status"></p></div></dialog>
<dialog id="schedules-dialog" class="atlas-dialog ifl-sheet wide-dialog" aria-labelledby="schedules-title"><div class="ifs-grab" aria-hidden="true"></div><header class="ifs-head"><h2 id="schedules-title" tabindex="-1">Scheduled tasks</h2><button class="ifs-btn icon-button" type="button" data-close aria-label="Close schedules">${glyph("x")}</button></header><div class="ifs-body dialog-content"><p id="scheduling-status" class="notice-inline"></p><div class="button-row"><button id="new-schedule" class="primary-button">＋ New task</button><button id="stop-schedules" class="danger-text">Pause all tasks</button></div><div id="schedules-list" class="record-list"></div><form id="schedule-form" class="form-grid settings-section" hidden><h3 id="schedule-form-title">New scheduled task</h3><input id="schedule-id" type="hidden"><label>Title<input id="schedule-title" maxlength="160" placeholder="Weekly research briefing"></label><label>Task<textarea id="schedule-prompt" rows="3" maxlength="4000" required placeholder="What should Atlas do?"></textarea></label><div class="two-fields"><label>Workspace<select id="schedule-mode"><option value="research">Research</option><option value="developer">Developer</option><option value="personal">Personal</option><option value="fitness">Cycling &amp; fitness</option><option value="tasks">Task planning</option></select></label><label>Repeat<select id="schedule-kind"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="interval">Every few hours</option></select></label></div><label id="schedule-repository-label" hidden>Repository<select id="schedule-repository"><option value="">Select repository</option></select></label><label id="schedule-fitness-control" class="check-label" hidden><input id="schedule-fitness-consent" type="checkbox"> Include my current Fitness summary each time this task runs</label><section id="schedule-context-section" hidden><h4>Repository context</h4><div id="schedule-context" class="context-chips"></div><button id="schedule-use-context" type="button">Use attached conversation context</button></section><div class="two-fields"><label id="schedule-time-label">Local time<input id="schedule-time" type="time" value="08:00"></label><label id="schedule-interval-label" hidden>Every (hours)<input id="schedule-interval" type="number" min="1" max="168" value="24"></label><label>Timezone<input id="schedule-timezone" list="timezones" autocomplete="off" value="Europe/London" required></label></div><fieldset id="schedule-weekdays" hidden><legend>Days</legend><div class="weekday-row">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day,i)=>`<label><input type="checkbox" name="weekday" value="${i}"${i===1?" checked":""}> ${day}</label>`).join("")}</div></fieldset><p class="field-help">New tasks are saved paused. Enable a task when you are ready for recurring API usage.</p><div class="button-row"><button type="submit" class="primary-button">Save task</button><button id="cancel-schedule-edit" type="button">Cancel</button></div><p id="schedule-feedback" class="field-feedback" role="status"></p></form><section id="schedule-runs" class="settings-section" hidden><h3 id="schedule-runs-title">Run history</h3><div id="schedule-runs-list" class="record-list"></div></section></div></dialog>
<datalist id="timezones"></datalist><noscript><p class="notice-card">Atlas needs JavaScript to manage conversations.</p></noscript>`;
}
