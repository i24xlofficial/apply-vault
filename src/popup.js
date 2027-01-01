'use strict';

(() => {
  const F = window.ApplyVaultFields;
  if (!F) return;

  const storage = chrome.storage.local;
  const FILES = ['src/fields.js', 'src/autofill.js'];
  const TAB_NAMES = ['fill', 'profile', 'vault'];

  const state = {
    profile: {},
    answers: [],
    activeTab: 'fill',
    filling: false,
    editingIndex: -1,
    lastResult: null,
    drafts: Object.create(null),
    deleteArmed: null,
    deleteTimer: null,
    profileSaveTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  // ---------- storage sanitising ----------

  function sanitizeProfile(raw) {
    const out = {};
    const src = raw && typeof raw === 'object' ? raw : {};
    for (const f of F.PROFILE_FIELDS) {
      const value = src[f.key];
      out[f.key] = value == null ? '' : String(value);
    }
    return out;
  }

  function sanitizeAnswers(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const question = clean(item.question).slice(0, 300);
      const answer = String(item.answer == null ? '' : item.answer).trim();
      if (!question || !answer) continue;
      out.push({ question, answer, keywords: F.parseKeywords(item.keywords || []) });
    }
    return out;
  }

  // ---------- status helpers ----------

  function updateFillStatus(text, tone) {
    const el = $('fill-status');
    el.textContent = text;
    el.dataset.tone = tone || 'neutral';
  }

  function makeChip(text, variant) {
    const chip = document.createElement('span');
    chip.className = 'chip' + (variant ? ' ' + variant : '');
    chip.textContent = text;
    return chip;
  }

  // ---------- profile tab ----------

  function collectProfile() {
    const out = {};
    for (const f of F.PROFILE_FIELDS) {
      const input = document.getElementById('pf-' + f.key);
      out[f.key] = input ? input.value : '';
    }
    return out;
  }

  function setProfileChip(text, busy, error) {
    const chip = $('profile-saved');
    chip.textContent = text;
    chip.dataset.busy = busy ? 'true' : 'false';
    chip.dataset.error = error ? 'true' : 'false';
  }

  async function saveProfileNow() {
    if (state.profileSaveTimer) {
      clearTimeout(state.profileSaveTimer);
      state.profileSaveTimer = null;
    }
    state.profile = collectProfile();
    setProfileChip('Saving…', true, false);
    try {
      await storage.set({ profile: state.profile });
      if (!state.profileSaveTimer) setProfileChip('Saved', false, false);
    } catch {
      if (!state.profileSaveTimer) setProfileChip('Not saved', false, true);
    }
  }

  async function flushProfile() {
    if (state.profileSaveTimer) {
      await saveProfileNow();
    } else {
      state.profile = collectProfile();
    }
  }

  function renderProfileForm() {
    const container = $('profile-form');
    container.textContent = '';

    const groups = [];
    for (const f of F.PROFILE_FIELDS) {
      let group = groups.find((g) => g.name === f.group);
      if (!group) {
        group = { name: f.group, fields: [] };
        groups.push(group);
      }
      group.fields.push(f);
    }

    for (const group of groups) {
      const section = document.createElement('section');
      section.className = 'group';

      const title = document.createElement('h2');
      title.className = 'group-title';
      title.textContent = group.name;
      section.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'grid';

      for (const f of group.fields) {
        const field = document.createElement('div');
        field.className = 'field' + (f.full ? ' full' : '');

        const label = document.createElement('label');
        label.className = 'field-label';
        label.htmlFor = 'pf-' + f.key;
        label.textContent = f.label;

        let input;
        if (f.type === 'select') {
          input = document.createElement('select');
          for (const optionValue of f.options || []) {
            const option = document.createElement('option');
            option.value = optionValue;
            option.textContent = optionValue === '' ? f.placeholder || 'Choose…' : optionValue;
            input.appendChild(option);
          }
        } else {
          input = document.createElement('input');
          input.type = f.type === 'email' || f.type === 'tel' || f.type === 'url' ? f.type : 'text';
          if (f.placeholder) input.placeholder = f.placeholder;
          input.autocomplete = 'off';
          input.spellcheck = false;
        }
        input.id = 'pf-' + f.key;
        input.dataset.key = f.key;
        input.value = state.profile[f.key] == null ? '' : state.profile[f.key];

        field.appendChild(label);
        field.appendChild(input);
        grid.appendChild(field);
      }

      section.appendChild(grid);
      container.appendChild(section);
    }
  }

  // ---------- answer vault tab ----------

  function renderVault() {
    const list = $('vault-list');
    const empty = $('vault-empty');
    const count = $('vault-count');

    count.textContent = String(state.answers.length);
    empty.hidden = state.answers.length > 0;
    list.textContent = '';

    state.answers.forEach((entry, index) => {
      const card = document.createElement('article');
      card.className = 'vault-card';
      card.dataset.index = String(index);

      const question = document.createElement('div');
      question.className = 'vault-q';
      question.textContent = entry.question;
      card.appendChild(question);

      const answer = document.createElement('div');
      answer.className = 'vault-a';
      answer.textContent = entry.answer;
      card.appendChild(answer);

      if (entry.keywords && entry.keywords.length) {
        const keywords = document.createElement('div');
        keywords.className = 'vault-kw';
        keywords.textContent = 'Keywords: ' + entry.keywords.join(', ');
        card.appendChild(keywords);
      }

      const actions = document.createElement('div');
      actions.className = 'vault-actions';

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'link-btn';
      edit.dataset.action = 'edit';
      edit.dataset.index = String(index);
      edit.textContent = 'Edit';

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'link-btn';
      del.dataset.action = 'delete';
      del.dataset.index = String(index);
      const armed = state.deleteArmed === index;
      del.textContent = armed ? 'Confirm delete?' : 'Delete';
      if (armed) del.classList.add('armed');

      actions.appendChild(edit);
      actions.appendChild(del);
      card.appendChild(actions);
      list.appendChild(card);
    });
  }

  function showVaultMsg(text) {
    const el = $('vault-msg');
    el.textContent = text;
    el.hidden = false;
  }

  function hideVaultMsg() {
    const el = $('vault-msg');
    el.hidden = true;
    el.textContent = '';
  }

  function showVaultError(text) {
    const el = $('vault-form-error');
    el.textContent = text;
    el.hidden = false;
  }

  function hideVaultError() {
    const el = $('vault-form-error');
    el.hidden = true;
    el.textContent = '';
  }

  function openVaultForm(entry, index) {
    hideVaultMsg();
    hideVaultError();
    state.editingIndex = typeof index === 'number' ? index : -1;
    const editing = state.editingIndex >= 0;

    $('vault-form-title').textContent = editing ? 'Edit answer' : 'New answer';
    $('vault-save').textContent = editing ? 'Update answer' : 'Save answer';
    $('vault-question').value = entry ? entry.question : '';
    $('vault-answer').value = entry ? entry.answer : '';
    $('vault-keywords').value = entry && entry.keywords ? entry.keywords.join(', ') : '';

    const form = $('vault-form');
    form.hidden = false;
    (editing ? $('vault-answer') : $('vault-question')).focus();
  }

  function closeVaultForm() {
    $('vault-form').hidden = true;
    state.editingIndex = -1;
    $('vault-question').value = '';
    $('vault-answer').value = '';
    $('vault-keywords').value = '';
    hideVaultError();
  }

  async function onVaultSubmit(event) {
    event.preventDefault();
    const qEl = $('vault-question');
    const aEl = $('vault-answer');
    const kwEl = $('vault-keywords');

    const question = clean(qEl.value).slice(0, 300);
    const answer = aEl.value.trim();
    if (!question) {
      showVaultError('Add the question this answer responds to.');
      qEl.focus();
      return;
    }
    if (!answer) {
      showVaultError('Write the answer you want reused.');
      aEl.focus();
      return;
    }

    const entry = { question, answer, keywords: F.parseKeywords(kwEl.value) };
    const next = state.answers.slice();

    if (state.editingIndex >= 0 && next[state.editingIndex]) {
      next[state.editingIndex] = entry;
    } else {
      const duplicate = next.findIndex((a) => F.normalize(a.question) === F.normalize(question));
      if (duplicate >= 0) next[duplicate] = entry;
      else next.push(entry);
    }

    const saveBtn = $('vault-save');
    saveBtn.disabled = true;
    try {
      await storage.set({ answers: next });
      state.answers = next;
      closeVaultForm();
      hideVaultMsg();
      renderVault();
    } catch {
      showVaultMsg('Could not save to local storage. Try again.');
    } finally {
      saveBtn.disabled = false;
    }
  }

  async function onVaultListClick(event) {
    const button = event.target && event.target.closest ? event.target.closest('button[data-action]') : null;
    if (!button) return;
    const index = Number(button.dataset.index);
    const entry = state.answers[index];
    if (!entry) return;

    if (button.dataset.action === 'edit') {
      if (state.deleteTimer) {
        clearTimeout(state.deleteTimer);
        state.deleteTimer = null;
      }
      state.deleteArmed = null;
      openVaultForm(entry, index);
      renderVault();
      return;
    }

    if (button.dataset.action !== 'delete') return;

    if (state.deleteArmed !== index) {
      state.deleteArmed = index;
      if (state.deleteTimer) clearTimeout(state.deleteTimer);
      state.deleteTimer = setTimeout(() => {
        state.deleteTimer = null;
        state.deleteArmed = null;
        renderVault();
      }, 3000);
      renderVault();
      return;
    }

    if (state.deleteTimer) {
      clearTimeout(state.deleteTimer);
      state.deleteTimer = null;
    }
    state.deleteArmed = null;

    const next = state.answers.slice();
    next.splice(index, 1);
    try {
      await storage.set({ answers: next });
    } catch {
      showVaultMsg('Could not update local storage. Try again.');
      renderVault();
      return;
    }
    if (state.editingIndex === index) closeVaultForm();
    else if (state.editingIndex > index) state.editingIndex -= 1;
    state.answers = next;
    hideVaultMsg();
    renderVault();
  }

  // Saves an answer typed next to an unfilled question. Returns true on success.
  async function saveNeed(question, answer) {
    const norm = F.normalize(question);
    const next = state.answers.slice();
    const index = next.findIndex((a) => F.normalize(a.question) === norm);
    if (index >= 0) {
      const previous = next[index];
      next[index] = {
        question: previous.question || question,
        answer,
        keywords: previous.keywords && previous.keywords.length ? previous.keywords : F.parseKeywords(question),
      };
    } else {
      next.push({ question, answer, keywords: F.parseKeywords(question) });
    }
    try {
      await storage.set({ answers: next });
    } catch {
      return false;
    }
    state.answers = next;
    renderVault();
    return true;
  }

  // ---------- autofill ----------

  function isWebUrl(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }

  function isFillableTab(tab) {
    return !!tab && typeof tab.id === 'number' && isWebUrl(tab.url);
  }

  async function getTargetTab() {
    let active = null;
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      active = tabs && tabs[0] ? tabs[0] : null;
    } catch {
      active = null;
    }

    if (isFillableTab(active)) return { tab: active, reason: '' };

    // If this page is opened as a regular tab (development or testing), the
    // active tab is ApplyVault itself. Fall back to the most recently used web tab.
    const selfBase = chrome.runtime && chrome.runtime.getURL ? chrome.runtime.getURL('') : '';
    if (active && selfBase && String(active.url || '').startsWith(selfBase)) {
      try {
        const all = await chrome.tabs.query({});
        const candidates = (all || [])
          .filter((t) => t && t.id !== active.id && isFillableTab(t))
          .sort((a, b) => (Number(b.lastAccessed) || 0) - (Number(a.lastAccessed) || 0));
        if (candidates[0]) return { tab: candidates[0], reason: '' };
      } catch {
        // fall through to the messages below
      }
    }

    const url = String((active && active.url) || '');
    if (/^(chrome|edge|about|chrome-extension|devtools|view-source|data):/i.test(url)) {
      return { tab: null, reason: 'restricted' };
    }
    if (active && active.id != null && !url) return { tab: null, reason: 'unknown' };
    return { tab: null, reason: 'none' };
  }

  async function refreshTabInfo() {
    if (state.filling || state.lastResult) return;
    try {
      const { tab } = await getTargetTab();
      if (tab && tab.url) {
        let host = '';
        try {
          host = new URL(tab.url).hostname.replace(/^www\./i, '');
        } catch {
          host = '';
        }
        updateFillStatus(host ? `Ready to fill forms on ${host}.` : 'Open a job application, then click Autofill.', 'neutral');
      } else {
        updateFillStatus('Open a job application, then click Autofill.', 'neutral');
      }
    } catch {
      updateFillStatus('Open a job application, then click Autofill.', 'neutral');
    }
  }

  async function executeFill(tabId, payload) {
    const inject = (allFrames) =>
      chrome.scripting.executeScript({
        target: allFrames ? { tabId, allFrames: true } : { tabId },
        files: FILES,
      });

    const call = (allFrames) =>
      chrome.scripting.executeScript({
        target: allFrames ? { tabId, allFrames: true } : { tabId },
        func: (data) => {
          try {
            if (!globalThis.ApplyVaultAutofill) {
              return { ok: false, error: 'The fill engine did not load in this frame.' };
            }
            return globalThis.ApplyVaultAutofill.fillPage(data);
          } catch (error) {
            return { ok: false, error: String((error && error.message) || error) };
          }
        },
        args: [payload],
      });

    let results;
    try {
      await inject(true);
      results = await call(true);
    } catch {
      // Some tabs contain frames Chrome will not let extensions touch; fall
      // back to the top frame so the main application still gets filled.
      await inject(false);
      results = await call(false);
    }
    return results || [];
  }

  function mergeFrameResults(rawResults) {
    const list = Array.isArray(rawResults) ? rawResults : [];
    const merged = {
      ok: false,
      total: 0,
      filledCount: 0,
      skipped: 0,
      pendingProfile: [],
      pendingCount: 0,
      needsAnswers: [],
      needsCount: 0,
      errors: [],
    };
    const seenPending = new Set();
    const seenNeeds = new Set();

    for (const item of list) {
      const r = item && item.result;
      if (!r) continue;
      if (r.ok === false) {
        merged.errors.push(String(r.error || 'A frame could not be read.'));
        continue;
      }
      if (r.ok !== true) continue;

      merged.ok = true;
      merged.total += Number(r.total) || 0;
      const filledCount = r.filledCount != null ? r.filledCount : Array.isArray(r.filled) ? r.filled.length : 0;
      merged.filledCount += Number(filledCount) || 0;
      merged.skipped += Number(r.skipped) || 0;

      const framePending = Array.isArray(r.pendingProfile) ? r.pendingProfile : [];
      let addedPending = 0;
      for (const label of framePending) {
        const key = F.normalize(label);
        if (key && !seenPending.has(key)) {
          seenPending.add(key);
          merged.pendingProfile.push(String(label));
          addedPending += 1;
        }
      }
      const extraPending = Math.max(0, (Number(r.pendingCount) || 0) - framePending.length);
      merged.pendingCount += addedPending + extraPending;

      const frameNeeds = Array.isArray(r.needsAnswers) ? r.needsAnswers : [];
      let addedNeeds = 0;
      for (const need of frameNeeds) {
        if (!need || !need.label) continue;
        const key = F.normalize(need.label);
        if (key && !seenNeeds.has(key)) {
          seenNeeds.add(key);
          merged.needsAnswers.push({ label: String(need.label), kind: need.kind || 'text' });
          addedNeeds += 1;
        }
      }
      const extraNeeds = Math.max(0, (Number(r.needsCount) || 0) - frameNeeds.length);
      merged.needsCount += addedNeeds + extraNeeds;
    }

    if (!merged.ok) merged.error = merged.errors[0] || '';
    return merged;
  }

  function explainError(error) {
    const message = String((error && error.message) || error || '');
    if (/cannot access|cannot be scripted|missing host permission|must request permission|not allowed|permission/i.test(message)) {
      return 'Chrome blocked this page. Open the job application in a normal tab and click Autofill there.';
    }
    if (/no tab|no window|tab was closed/i.test(message)) {
      return 'Open a job application page first, then click Autofill.';
    }
    if (/frame.*removed|navigat|detached/i.test(message)) {
      return 'The page changed while filling. Reload the application and try again.';
    }
    return 'Could not fill this page. Reload the application and try again.';
  }

  function clearResult() {
    $('result').hidden = true;
    $('chips').textContent = '';
    const pending = $('pending-note');
    pending.hidden = true;
    pending.textContent = '';
    $('needs-wrap').hidden = true;
    $('need-list').textContent = '';
    const more = $('needs-more');
    more.hidden = true;
    more.textContent = '';
  }

  function pruneDrafts(needs) {
    const keep = new Set((needs || []).map((n) => F.normalize(n.label)));
    for (const key of Object.keys(state.drafts)) {
      if (!keep.has(key)) delete state.drafts[key];
    }
  }

  function renderNeeds(result) {
    const wrap = $('needs-wrap');
    const list = $('need-list');
    const more = $('needs-more');
    list.textContent = '';

    if (!result.needsCount) {
      wrap.hidden = true;
      $('needs-title').textContent = 'Needs answers';
      more.hidden = true;
      more.textContent = '';
      return;
    }

    wrap.hidden = false;
    $('needs-title').textContent = `Needs answers — ${result.needsCount}`;

    for (const need of result.needsAnswers) {
      const key = F.normalize(need.label);
      const row = document.createElement('div');
      row.className = 'need-card';
      row.dataset.key = key;

      const inputId = 'need-' + Math.random().toString(36).slice(2, 9);
      const label = document.createElement('label');
      label.className = 'need-label';
      label.htmlFor = inputId;
      label.textContent = need.label;

      const essay = need.kind === 'textarea';
      const input = document.createElement(essay ? 'textarea' : 'input');
      if (essay) {
        input.rows = 3;
      } else {
        input.type = 'text';
      }
      input.id = inputId;
      input.className = 'need-input';
      input.autocomplete = 'off';
      input.placeholder =
        need.kind === 'select' || need.kind === 'radio'
          ? 'Short answer that matches an option (e.g. Yes)'
          : 'Type your answer — saved for next time';
      input.value = state.drafts[key] || '';

      const actions = document.createElement('div');
      actions.className = 'need-actions';

      const save = document.createElement('button');
      save.type = 'button';
      save.className = 'btn primary small need-save';
      save.textContent = 'Save & fill';
      save.disabled = !input.value.trim();

      const hint = document.createElement('span');
      hint.className = 'need-hint';
      hint.textContent = 'Stored in your vault only';

      input.addEventListener('input', () => {
        state.drafts[key] = input.value;
        save.disabled = !input.value.trim();
      });

      input.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !save.disabled) {
          event.preventDefault();
          save.click();
        }
      });

      save.addEventListener('click', async () => {
        const answer = input.value.trim();
        if (!answer) {
          input.focus();
          return;
        }
        save.disabled = true;
        save.textContent = 'Saving…';
        try {
          const saved = await saveNeed(need.label, answer);
          if (!saved) {
            updateFillStatus('Could not save your answer to local storage. Try again.', 'error');
            return;
          }
          await runFill();
        } finally {
          save.disabled = !input.value.trim();
          save.textContent = 'Save & fill';
        }
      });

      actions.appendChild(save);
      actions.appendChild(hint);
      row.appendChild(label);
      row.appendChild(input);
      row.appendChild(actions);
      list.appendChild(row);
    }

    const hiddenCount = Math.max(0, result.needsCount - result.needsAnswers.length);
    if (hiddenCount > 0) {
      more.hidden = false;
      more.textContent = `+${hiddenCount} more not shown — save the most common ones first.`;
    } else {
      more.hidden = true;
      more.textContent = '';
    }
  }

  function renderResult(result) {
    const resultEl = $('result');
    const chips = $('chips');
    const pendingNote = $('pending-note');
    chips.textContent = '';
    resultEl.hidden = false;

    const filled = result.filledCount;
    const need = result.needsCount;
    const pending = result.pendingCount;
    const skipped = result.skipped;

    if (filled > 0) chips.appendChild(makeChip(`Filled ${filled}`, 'yellow'));
    if (skipped > 0) chips.appendChild(makeChip(`Already filled ${skipped}`, ''));
    if (pending > 0) chips.appendChild(makeChip(`Profile missing ${pending}`, 'pale'));
    if (need > 0) chips.appendChild(makeChip(`Need answers ${need}`, 'pale'));
    if (!chips.children.length) chips.appendChild(makeChip('Nothing to fill', ''));

    if (filled === 0 && need === 0 && pending === 0) {
      if (skipped > 0) {
        updateFillStatus(
          `Nothing new to fill — ${skipped} field${skipped === 1 ? '' : 's'} already had a value.`,
          'neutral'
        );
      } else if (result.total === 0) {
        updateFillStatus(
          'No fillable fields found here. Open the actual application form (not a job listing page) and try again.',
          'warn'
        );
      } else {
        updateFillStatus('Nothing new to fill on this page.', 'neutral');
      }
    } else if (filled === 0) {
      const parts = [];
      if (need > 0) parts.push('answer the questions below');
      if (pending > 0) parts.push('complete the missing fields in Profile');
      updateFillStatus(
        `No fields filled yet — ${parts.join(' and ')}. Everything stays on this device.`,
        'warn'
      );
    } else {
      let text = `Filled ${filled} field${filled === 1 ? '' : 's'}.`;
      text +=
        need > 0 || pending > 0
          ? ' Check the notes below before submitting.'
          : ' Review everything before you submit.';
      updateFillStatus(text, 'ok');
    }

    if (pending > 0) {
      const shown = result.pendingProfile.slice(0, 5).join(', ');
      const extra = pending - Math.min(result.pendingProfile.length, 5);
      let text = `Add these to your Profile for a better fill: ${shown}${extra > 0 ? `, +${extra} more` : ''}`;
      if (!/[.!?]$/.test(text)) text += '.';
      pendingNote.textContent = text;
      pendingNote.hidden = false;
    } else {
      pendingNote.hidden = true;
      pendingNote.textContent = '';
    }

    pruneDrafts(result.needsAnswers);
    renderNeeds(result);
  }

  async function runFill() {
    if (state.filling) return;
    const fillBtn = $('fill-btn');
    state.filling = true;
    fillBtn.disabled = true;
    fillBtn.textContent = 'Filling…';
    updateFillStatus('Reading the application form…', 'neutral');

    try {
      await flushProfile();
      const { tab, reason } = await getTargetTab();
      if (!tab) {
        state.lastResult = null;
        clearResult();
        updateFillStatus(
          reason === 'restricted'
            ? 'Chrome does not let extensions fill built-in pages. Open the job application in a normal tab.'
            : 'Open a job application page first, then click Autofill.',
          'error'
        );
        return;
      }

      const results = await executeFill(tab.id, { profile: state.profile, answers: state.answers });
      const merged = mergeFrameResults(results);
      if (!merged.ok) {
        state.lastResult = null;
        clearResult();
        updateFillStatus(merged.error || 'Could not read this page. Reload the application and try again.', 'error');
        return;
      }

      state.lastResult = merged;
      renderResult(merged);
    } catch (error) {
      console.warn('ApplyVault fill failed:', error);
      state.lastResult = null;
      clearResult();
      updateFillStatus(explainError(error), 'error');
    } finally {
      state.filling = false;
      fillBtn.disabled = false;
      fillBtn.textContent = 'Autofill this page';
    }
  }

  // ---------- tabs ----------

  function setActiveTab(name) {
    if (!TAB_NAMES.includes(name)) name = 'fill';
    if (state.activeTab === 'profile' && name !== 'profile' && state.profileSaveTimer) {
      saveProfileNow();
    }
    state.activeTab = name;

    for (const button of document.querySelectorAll('.tab')) {
      const active = button.dataset.tab === name;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
      button.tabIndex = active ? 0 : -1;
    }
    for (const panel of document.querySelectorAll('.panel')) {
      panel.hidden = panel.id !== 'panel-' + name;
    }
    const panels = document.querySelector('.panels');
    if (panels) panels.scrollTop = 0;
  }

  // ---------- events ----------

  function bindEvents() {
    for (const button of document.querySelectorAll('.tab')) {
      button.addEventListener('click', () => setActiveTab(button.dataset.tab));
    }

    const tabList = document.querySelector('.tabs');
    tabList.addEventListener('keydown', (event) => {
      const tabs = Array.from(document.querySelectorAll('.tab'));
      const current = tabs.indexOf(document.activeElement);
      if (current < 0) return;
      let next = null;
      if (event.key === 'ArrowRight') next = tabs[(current + 1) % tabs.length];
      else if (event.key === 'ArrowLeft') next = tabs[(current - 1 + tabs.length) % tabs.length];
      else if (event.key === 'Home') next = tabs[0];
      else if (event.key === 'End') next = tabs[tabs.length - 1];
      if (!next) return;
      event.preventDefault();
      next.click();
      next.focus();
    });

    // Profile autosave
    const profileForm = $('profile-form');
    profileForm.addEventListener('input', (event) => {
      const key = event.target && event.target.dataset ? event.target.dataset.key : '';
      if (!key) return;
      state.profile[key] = event.target.value;
      setProfileChip('Saving…', true, false);
      if (state.profileSaveTimer) clearTimeout(state.profileSaveTimer);
      state.profileSaveTimer = setTimeout(() => {
        saveProfileNow();
      }, 350);
    });
    profileForm.addEventListener('change', (event) => {
      const key = event.target && event.target.dataset ? event.target.dataset.key : '';
      if (!key) return;
      state.profile[key] = event.target.value;
      saveProfileNow();
    });

    // Fill button
    $('fill-btn').addEventListener('click', () => {
      runFill();
    });

    // Vault
    $('add-answer-btn').addEventListener('click', () => {
      openVaultForm(null, -1);
    });
    $('vault-cancel').addEventListener('click', () => {
      closeVaultForm();
    });
    $('vault-form').addEventListener('submit', onVaultSubmit);
    for (const id of ['vault-question', 'vault-answer', 'vault-keywords']) {
      $(id).addEventListener('input', () => {
        hideVaultError();
      });
    }
    $('vault-list').addEventListener('click', onVaultListClick);

    // Best-effort flush if the popup closes before the debounce fires.
    window.addEventListener('pagehide', () => {
      if (!state.profileSaveTimer) return;
      clearTimeout(state.profileSaveTimer);
      state.profileSaveTimer = null;
      try {
        const pending = storage.set({ profile: collectProfile() });
        if (pending && typeof pending.catch === 'function') pending.catch(() => {});
      } catch {
        // Nothing else we can do while the popup is closing.
      }
    });
  }

  async function init() {
    try {
      const data = await storage.get({ profile: {}, answers: [] });
      state.profile = sanitizeProfile(data && data.profile);
      state.answers = sanitizeAnswers(data && data.answers);
    } catch {
      state.profile = {};
      state.answers = [];
    }
    renderProfileForm();
    renderVault();
    bindEvents();
    setActiveTab('fill');
    refreshTabInfo();
  }

  init();
})();
