// All source choices, draft text and approval tokens belong to this open sheet.
const endpoint = 'project-briefs';
const apps = { atlas: 'Atlas conversations', notes: 'Notes', mail: 'Mail threads' };
const key = (s) => s.kind + ':' + s.id;
const refs = (selected) => selected.map(({ kind, id }) => ({ kind, id }));
const date = (value) => (value == null ? '' : new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }));
function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(text, action, cls = 'quiet-button') {
  const b = el('button', text, cls);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}
function field(label, control) {
  const wrapper = el('label', null, 'ft-field');
  wrapper.append(el('span', label), control);
  return wrapper;
}
function link(text, address) {
  if (!address || typeof address !== 'string') return el('span', text);
  try {
    const url = new URL(address, location.origin);
    const app = /^\/(?:notes|mail|atlas|calendar)(?:\/|$)/.test(url.pathname);
    const task = url.pathname === '/' && /^#you=action-[\w-]+$/.test(url.hash);
    if (url.origin === location.origin && (app || task)) {
      const a = el('a', text);
      a.href = url.pathname + url.search + url.hash;
      return a;
    }
  } catch {}
  return el('span', text);
}
function row(...contents) {
  const block = el('article', null, 'ft-row');
  block.append(...contents);
  return block;
}
function evidence(item) {
  const info = item.evidence;
  const block = el('div', null, 'ft-source');
  if (info?.excerpt) block.append(el('blockquote', info.excerpt));
  if (info) block.append(link(info.title || 'Open source', info.url));
  return block;
}
function feedbackLine(report) {
  const text = [report.partial ? 'Some selected material could only be read in part.' : '', report.limitations].filter(Boolean);
  return el('p', text.join(' '), 'field-help');
}
function localInput(stamp) {
  const d = new Date(stamp - new Date(stamp).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}
export function mountFollowThrough({ body, api, signal }) {
  const main = el('section', null, 'ft-content'),
    status = el('p', null, 'field-feedback');
  status.setAttribute('role', 'status');
  body.replaceChildren(main, status);
  let nextFocus = null,
    pending = false,
    selected = [],
    mode = '',
    draft = '',
    projectName = '',
    project = null,
    analysis = null;
  let focusedKind = 'atlas',
    searchText = '',
    queryController = null,
    viewId = 0;
  const request = async (path = '', method = 'GET', data, options) => {
    const value = await api(endpoint + path, method, data, { signal: options || signal });
    if (signal.aborted) throw new DOMException('Closed', 'AbortError');
    return value;
  };
  async function run(task, label) {
    if (pending || signal.aborted) return;
    pending = true;
    main.inert = true;
    body.setAttribute('aria-busy', 'true');
    status.className = 'field-feedback';
    status.textContent = label || '';
    try {
      await task();
      if (!signal.aborted && status.textContent === label) status.textContent = '';
    } catch (error) {
      if (!signal.aborted && !error.accountChanged && error.name !== 'AbortError') {
        status.textContent = error.message || 'Atlas could not finish. Try again.';
        status.className = 'field-feedback error';
      }
    } finally {
      if (!signal.aborted) {
        main.inert = false;
        body.removeAttribute('aria-busy');
        nextFocus?.focus({ preventScroll: true });
        nextFocus = null;
      }
      pending = false;
    }
  }
  function page(title, back) {
    queryController?.abort();
    queryController = null;
    ++viewId;
    main.replaceChildren();
    status.textContent = '';
    status.className = 'field-feedback';
    const scroll = body.closest('.ifs-body');
    if (scroll) scroll.scrollTop = 0;
    if (back) main.append(button('Back', back, 'text-button ft-back'));
    if (title) {
      const h = el('h3', title, 'ft-title');
      main.append(h);
      h.tabIndex = -1;
      if (pending) nextFocus = h;
      else h.focus({ preventScroll: true });
    }
  }
  function sourcePicker(intent, brief) {
    mode = intent;
    project = brief || null;
    selected = brief?.sources?.slice() || [];
    projectName = brief?.title || '';
    draft = '';
    analysis = null;
    focusedKind = intent === 'reply' ? 'mail' : 'atlas';
    searchText = '';
    chooseSources();
  }
  function home() {
    page();
    selected = [];
    draft = '';
    analysis = null;
    project = null;
    const options = el('div', null, 'ft-menu');
    for (const [title, intent] of [
      ['Review commitments', 'commitments'],
      ['Check a reply', 'reply'],
      ['New project brief', 'project']
    ])
      options.append(button(title, () => sourcePicker(intent), 'quiet-button'));
    const projects = el('section', null, 'ft-stack'),
      list = el('div', null, 'ft-list');
    projects.append(el('h3', 'Project briefs'), list);
    main.append(options, projects);
    async function load() {
      const turn = viewId;
      list.replaceChildren(el('p', 'Loading project briefs…', 'field-help'));
      try {
        const { briefs } = await request();
        if (turn !== viewId) return;
        list.replaceChildren();
        if (!briefs.length) list.append(el('p', 'No project briefs yet.', 'field-help'));
        for (const b of briefs) list.append(button(b.title, () => openBrief(b.id), 'ft-project'));
      } catch (error) {
        if (signal.aborted || turn !== viewId || error.accountChanged) return;
        list.replaceChildren(el('p', error.message, 'field-help'), button('Retry', load));
      }
    }
    void load();
  }
  function chooseSources() {
    page(
      {
        commitments: 'Review commitments',
        reply: 'Check a reply',
        project: project ? 'Edit project brief' : 'New project brief'
      }[mode],
      project ? () => openBrief(project.id) : home
    );
    const picked = el('div', null, 'ft-picked'),
      results = el('div', null, 'ft-list');
    const select = el('select');
    for (const [val, label] of Object.entries(apps)) select.add(new Option(label, val));
    select.value = focusedKind;
    const search = el('input');
    search.type = 'search';
    search.maxLength = 120;
    search.value = searchText;
    const searchForm = el('form', null, 'ft-search'),
      find = el('button', 'Search', 'quiet-button');
    find.type = 'submit';
    searchForm.append(field('Source app', select), field('Find a source', search), find);
    if (mode === 'project') {
      const title = el('input');
      title.type = 'text';
      title.maxLength = 100;
      title.value = projectName;
      title.required = true;
      title.addEventListener('input', () => {
        projectName = title.value;
        updateControls();
      });
      main.append(field('Project name', title));
    }
    const go = button(
      mode === 'commitments'
        ? 'Review selected sources'
        : mode === 'reply'
          ? 'Write or paste reply'
          : project
            ? 'Save changes'
            : 'Save project brief',
      () => {
        if (mode === 'reply') return replyEditor();
        if (mode === 'commitments') return reviewCommitments();
        return run(async () => {
          const input = { title: projectName.trim(), sources: refs(selected), confirm: true };
          if (project) input.expectedRevision = project.revision;
          const response = await request(project ? '/' + encodeURIComponent(project.id) : '', project ? 'PUT' : 'POST', input);
          projectView(response.brief);
        }, 'Saving the project brief…');
      },
      'primary-button'
    );
    const choices = el('section', null, 'ft-stack');
    choices.append(el('h4', 'Select up to eight sources'), searchForm, results);
    main.append(choices, picked, go);
    function updateControls() {
      go.disabled = (!selected.length && !(mode === 'project' && project)) || (mode === 'project' && !projectName.trim());
      picked.replaceChildren();
      if (selected.length) picked.append(el('h4', 'Selected sources'));
      for (const s of selected) {
        const remove = button(
          'Remove',
          () => {
            selected = selected.filter((other) => key(s) !== key(other));
            updateControls();
          },
          'text-button'
        );
        remove.setAttribute('aria-label', 'Remove ' + s.title);
        const chip = el('div', null, 'ft-picked-row');
        chip.append(el('span', s.title), remove);
        picked.append(chip);
      }
      results.querySelectorAll('input[type=checkbox]').forEach((c) => {
        c.checked = selected.some((s) => key(s) === c.value);
        c.disabled = !c.checked && selected.length >= 8;
      });
    }
    async function list() {
      queryController?.abort();
      const query = new AbortController();
      queryController = query;
      const sourceSignal = AbortSignal.any([signal, query.signal]);
      results.replaceChildren(el('p', 'Finding sources…', 'field-help'));
      const turn = viewId;
      try {
        const { sources } = searchText
          ? await request('/sources/search', 'POST', { kind: focusedKind, q: searchText }, sourceSignal)
          : await request('/sources?' + new URLSearchParams({ kind: focusedKind }), 'GET', undefined, sourceSignal);
        if (turn !== viewId || sourceSignal.aborted) return;
        results.replaceChildren();
        for (const s of sources) {
          const c = el('input');
          c.type = 'checkbox';
          c.value = key(s);
          c.addEventListener('change', () => {
            if (c.checked && selected.length < 8) selected.push(s);
            else selected = selected.filter((other) => key(other) !== key(s));
            updateControls();
          });
          const label = el('label', null, 'ft-source-option');
          label.append(c, el('span', s.title));
          results.append(label);
        }
        if (!sources.length) results.append(el('p', 'No matching sources.', 'field-help'));
        updateControls();
      } catch (error) {
        if (!sourceSignal.aborted && turn === viewId && !error.accountChanged)
          results.replaceChildren(el('p', error.message, 'field-help'), button('Try again', list));
      }
    }
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      searchText = search.value.trim();
      void list();
    });
    select.addEventListener('change', () => {
      focusedKind = select.value;
      searchText = search.value = '';
      void list();
    });
    updateControls();
    void list();
  }
  function replyEditor() {
    page('Review your reply', chooseSources);
    const input = el('textarea');
    input.rows = 7;
    input.maxLength = 12000;
    input.value = draft;
    const check = button(
      'Check reply against sources',
      () =>
        run(async () => {
          const report = await request('/reply', 'POST', { sources: refs(selected), draft, confirm: true });
          page('Reply coverage', replyEditor);
          main.append(feedbackLine(report));
          const list = el('div', null, 'ft-list');
          for (const entry of report.coverage) {
            const label =
              { addressed: 'Answer found', uncertain: 'Check the answer', unanswered: 'No answer found' }[entry.status] ||
              'Check the answer';
            const item = row(el('b', entry.text), el('span', label, 'ft-state'), evidence(entry));
            if (entry.draftExcerpt) item.append(el('p', 'In your draft: “' + entry.draftExcerpt + '”', 'field-help'));
            list.append(item);
          }
          if (!report.coverage.length) list.append(el('p', 'No matching questions found.', 'field-help'));
          main.append(list, el('h4', 'Possible new promises'));
          if (!report.newPromises.length) main.append(el('p', 'None identified in this draft.', 'field-help'));
          for (const item of report.newPromises) {
            const entry = row(el('b', item.text));
            if (item.draftExcerpt && item.draftExcerpt !== item.text) entry.append(el('p', item.draftExcerpt, 'field-help'));
            if (item.owner || item.due) entry.append(el('p', [item.owner, item.due].filter(Boolean).join(' · '), 'field-help'));
            main.append(entry);
          }
          main.append(button('Edit reply', replyEditor));
        }, 'Comparing your draft with the selected sources…'),
      'primary-button'
    );
    check.disabled = !draft.trim();
    input.addEventListener('input', () => {
      draft = input.value;
      check.disabled = !draft.trim();
    });
    main.append(el('p', selected.map((s) => s.title).join(' · '), 'field-help'), field('Draft reply', input), check);
  }
  function reviewCommitments() {
    return run(async () => {
      analysis = await request('/analyze', 'POST', { sources: refs(selected), confirm: true });
      findings();
    }, 'Reading selected sources…');
  }
  function findings() {
    page('Commitments and decisions', project ? () => projectView(project) : chooseSources);
    main.append(feedbackLine(analysis));
    if (analysis.draftsAvailable === false)
      main.append(el('p', 'Task and Calendar drafts are currently unavailable.', 'field-help'));
    for (const [label, items] of [
      ['Commitments', analysis.commitments],
      ['Decisions', analysis.decisions],
      ['Open questions', analysis.asks]
    ]) {
      main.append(el('h4', label));
      if (!items?.length) {
        main.append(el('p', 'None identified in the selected sources.', 'field-help'));
        continue;
      }
      const list = el('div', null, 'ft-list');
      for (const item of items) {
        const itemRow = row(el('b', item.text), evidence(item));
        if (label === 'Commitments')
          itemRow.append(
            el(
              'p',
              (item.owner ? 'Owner · ' + item.owner : 'Owner missing') +
                '   ·   ' +
                (item.due ? 'Due · ' + item.due : 'Date missing'),
              'field-help'
            )
          );
        if (item.itemToken) {
          const actions = el('div', null, 'button-row');
          actions.append(
            button('Prepare task', () => actionEditor(item, 'task')),
            button('Prepare event', () => actionEditor(item, 'calendar'))
          );
          itemRow.append(actions);
        }
        list.append(itemRow);
      }
      main.append(list);
    }
  }
  function actionEditor(item, destination, prior) {
    page(destination === 'task' ? 'Prepare a task' : 'Prepare a Calendar event', findings);
    const form = el('form', null, 'ft-stack'),
      title = el('input');
    title.required = true;
    title.maxLength = 160;
    title.value = prior?.title || item.text.slice(0, 160);
    form.append(field('Title', title));
    const time = (name, required, value) => {
      const i = el('input');
      i.type = 'datetime-local';
      i.required = required;
      if (value) i.value = localInput(value);
      form.append(field(name, i));
      return i;
    };
    let due, start, end;
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (destination === 'task') due = time('Due date and time (optional)', false, prior?.dueAt);
    else {
      start = time('Start', true, prior?.start);
      end = time('End', true, prior?.end);
      form.append(el('p', 'Times in ' + timezone, 'field-help'));
    }
    const preview = el('button', 'Review ' + (destination === 'task' ? 'task' : 'event'), 'primary-button');
    preview.type = 'submit';
    form.append(preview);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!title.value.trim()) {
        title.focus();
        return;
      }
      const input = { itemToken: item.itemToken, destination, title: title.value.trim() };
      if (due?.value) input.dueAt = new Date(due.value).getTime();
      if (start) {
        input.start = new Date(start.value).getTime();
        input.end = new Date(end.value).getTime();
        input.timezone = timezone;
        if (!(input.end > input.start)) {
          status.textContent = 'Choose an end later than the start.';
          end.focus();
          return;
        }
      }
      void run(async () => {
        try {
          confirmAction(item, input, await request('/preview', 'POST', input));
        } catch (error) {
          if (!handleStale(error)) throw error;
        }
      }, 'Preparing the preview…');
    });
    main.append(evidence(item), form);
  }
  function handleStale(error) {
    if (error.accountChanged || signal.aborted || ![409, 410].includes(error.status)) return false;
    page('Review the sources again', chooseSources);
    main.append(
      el('p', error.message, 'field-help'),
      project
        ? button('Reopen project brief', () => openBrief(project.id), 'primary-button')
        : button('Choose sources', chooseSources, 'primary-button')
    );
    return true;
  }
  function confirmAction(item, input, { preview, previewToken }) {
    const isTask = preview.destination === 'task';
    page(isTask ? 'Review task' : 'Review event', () => actionEditor(item, input.destination, input));
    const recipient = isTask ? 'Task' : 'Calendar';
    main.append(
      row(
        el('span', recipient, 'ft-state'),
        el('strong', preview.title),
        el(
          'p',
          isTask
            ? preview.dueAt
              ? 'Due ' + date(preview.dueAt)
              : 'No due date'
            : date(preview.start) + ' – ' + date(preview.end) + ' · ' + preview.timezone,
          'field-help'
        )
      ),
      evidence(item)
    );
    main.append(
      button(
        isTask ? 'Create task' : 'Add to Calendar',
        () =>
          run(async () => {
            let receipt;
            try {
              ({ receipt } = await request('/confirm', 'POST', { previewToken, confirm: true }));
            } catch (error) {
              if (handleStale(error)) return;
              throw error;
            }
            page(isTask ? 'Task created' : 'Event added', findings);
            main.append(row(el('b', receipt.title), link(isTask ? 'Open task' : 'Open in Calendar', receipt.url)));
          }, 'Saving the approved change…'),
        'primary-button'
      ),
      button('Edit details', () => actionEditor(item, input.destination, input)),
      button('Cancel', findings, 'text-button')
    );
  }
  function openBrief(id) {
    return run(async () => projectView((await request('/' + encodeURIComponent(id))).brief), 'Opening project brief…');
  }
  function projectView(brief) {
    page(brief.title, home);
    project = brief;
    const first = brief.week.baselineAt,
      changes = brief.week.changes;
    main.append(
      el('h4', 'Changes since last week'),
      el(
        'p',
        first
          ? 'Compared with the snapshot from ' + date(first) + '.'
          : 'History starts with the first saved snapshot. A full week is not available yet.',
        'field-help'
      )
    );
    if (first && !changes.length) main.append(el('p', 'No source changes recorded in this period.', 'field-help'));
    const list = el('div', null, 'ft-list');
    for (const change of changes) {
      const changeRow = row(
        link(change.title, change.url),
        el(
          'small',
          { added: 'Added', changed: 'Updated', unavailable: 'Unavailable', removed: 'Removed' }[change.type] || change.type,
          'ft-state'
        )
      );
      if (change.previousSummary) changeRow.append(el('p', 'Previously · ' + change.previousSummary, 'field-help'));
      changeRow.append(el('p', change.summary, 'field-help'));
      list.append(changeRow);
    }
    main.append(list, el('h4', 'Selected sources'));
    const sources = el('div', null, 'ft-list');
    for (const s of brief.sources) sources.append(row(link(s.title, s.url), el('p', s.summary, 'field-help')));
    main.append(sources, el('p', 'Updated ' + date(brief.updatedAt), 'field-help'));
    const actions = el('div', null, 'button-row');
    const available = brief.sources.filter((s) => !s.unavailable);
    if (available.length)
      actions.append(
        button('Review commitments', () => {
          mode = 'commitments';
          selected = available.slice();
          void reviewCommitments();
        })
      );
    actions.append(
      button(
        'Refresh project brief',
        () =>
          run(
            async () =>
              projectView(
                (await request('/' + encodeURIComponent(brief.id) + '/refresh', 'POST', { expectedRevision: brief.revision }))
                  .brief
              ),
            'Checking linked sources…'
          ),
        'primary-button'
      ),
      button('Edit sources', () => sourcePicker('project', brief)),
      button(
        'Delete brief',
        () => {
          page('Delete project brief?', () => projectView(brief));
          main.append(
            el('p', brief.title),
            button(
              'Delete brief',
              () =>
                run(async () => {
                  await request('/' + encodeURIComponent(brief.id), 'DELETE', { expectedRevision: brief.revision });
                  home();
                }, 'Deleting the brief…'),
              'danger-text'
            ),
            button('Keep brief', () => projectView(brief))
          );
        },
        'text-button'
      )
    );
    main.append(actions);
    const prior = brief.snapshots.filter((snapshot) => snapshot.changes.length);
    if (prior.length) {
      const history = el('details', null, 'ft-history');
      history.append(el('summary', 'Snapshot history'));
      for (const snapshot of prior) {
        const entry = el('div', null, 'ft-row');
        entry.append(el('strong', date(snapshot.at)));
        for (const c of snapshot.changes) entry.append(link(c.title, c.url), el('p', c.summary, 'field-help'));
        history.append(entry);
      }
      main.append(history);
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      queryController?.abort();
      draft = '';
      selected = [];
      analysis = null;
      project = null;
      main.replaceChildren();
      status.textContent = '';
    },
    { once: true }
  );
  home();
}
