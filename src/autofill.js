// ApplyVault page-side autofill engine.
// Injected on demand by the popup via chrome.scripting only when the user
// clicks "Autofill this page". Requires fields.js (globalThis.ApplyVaultFields)
// to be loaded first. Exposes globalThis.ApplyVaultAutofill.fillPage(payload).
(function initApplyVaultAutofill(root) {
  'use strict';

  const F = root.ApplyVaultFields;
  if (!F) return;

  const TEXT_TYPES = new Set(['text', 'email', 'tel', 'url', 'number', 'search']);
  const MAX_SCAN = 600;
  const MAX_LIST = 20;

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function textOf(node) {
    if (!node) return '';
    const raw = typeof node.innerText === 'string' && node.innerText ? node.innerText : node.textContent;
    return clean(raw).slice(0, 220);
  }

  function normalize(value) {
    return F.normalize(value);
  }

  function viewOf(el) {
    return el && el.ownerDocument && el.ownerDocument.defaultView
      ? el.ownerDocument.defaultView
      : root;
  }

  function isRendered(node) {
    if (!node || !node.isConnected) return false;
    if (node.closest && node.closest('[hidden], [aria-hidden="true"]')) return false;
    const view = viewOf(node);
    const style = view && view.getComputedStyle ? view.getComputedStyle(node) : null;
    if (
      style &&
      (style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.visibility === 'collapse' ||
        style.opacity === '0')
    ) {
      return false;
    }
    if (!node.getBoundingClientRect) return true;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isVisible(el) {
    if (!el || !el.isConnected || el.disabled) return false;
    if (!isRendered(el)) return false;
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    return !!rect && rect.width >= 2 && rect.height >= 2;
  }

  function radioLabelEl(radio) {
    if (radio.labels && radio.labels.length) return radio.labels[0];
    return radio.closest ? radio.closest('label') : null;
  }

  function isRadioUsable(radio) {
    if (!radio || radio.disabled) return false;
    if (radio.closest && radio.closest('[aria-disabled="true"]')) return false;
    return isRendered(radioLabelEl(radio) || radio) || isRendered(radio);
  }

  function fillableControls(container) {
    const out = [];
    if (!container || !container.querySelectorAll) return out;
    const nodes = container.querySelectorAll('input, textarea, select');
    for (const n of nodes) {
      if (n.tagName === 'INPUT') {
        const t = (n.getAttribute('type') || 'text').toLowerCase();
        if (
          t === 'hidden' ||
          t === 'submit' ||
          t === 'button' ||
          t === 'image' ||
          t === 'reset' ||
          t === 'file'
        ) {
          continue;
        }
      }
      out.push(n);
    }
    return out;
  }

  function previousSiblingText(node) {
    let sib = node ? node.previousElementSibling : null;
    for (let k = 0; k < 3 && sib; k++, sib = sib.previousElementSibling) {
      if (sib.matches && sib.matches('input, select, textarea, button, script, style, template')) continue;
      const t = textOf(sib);
      if (t.length >= 2 && t.length <= 140 && /[A-Za-z]/.test(t)) return t;
    }
    return '';
  }

  // Finds a short label-ish text block immediately before the field's wrapper.
  function precedingText(el) {
    let node = el;
    for (let depth = 0; depth < 4; depth++) {
      const parent = node.parentElement;
      if (!parent) break;
      const controls = fillableControls(parent).filter(isVisible);
      if (controls.length > 1) break;
      const t = previousSiblingText(node);
      if (t) return t;
      node = parent;
    }
    return '';
  }

  function ariaLabelText(el) {
    const ids = clean(el.getAttribute('aria-labelledby')).split(' ').filter(Boolean);
    if (ids.length) {
      const doc = el.ownerDocument;
      const parts = [];
      for (const id of ids) {
        const node = doc.getElementById(id);
        const t = node ? textOf(node) : '';
        if (t) parts.push(t);
      }
      if (parts.length) return parts.join(' ');
    }
    return clean(el.getAttribute('aria-label'));
  }

  function labelsText(el) {
    const labels = el.labels;
    if (labels && labels.length) {
      const parts = [];
      for (const label of labels) {
        const t = textOf(label);
        if (t) parts.push(t);
      }
      if (parts.length) return parts.join(' ');
    }
    return '';
  }

  function getMeta(el) {
    const explicit = labelsText(el) || ariaLabelText(el);
    const placeholder = clean(el.getAttribute('placeholder'));
    const name = el.getAttribute('name') || '';
    const id = el.id || '';

    let label = explicit || precedingText(el);
    if (!label) label = placeholder || F.humanize(name) || F.humanize(id);

    const hints = [];
    if (placeholder && placeholder !== label) hints.push(placeholder);
    if (name) hints.push(F.humanize(name));
    if (id) hints.push(F.humanize(id));

    return {
      label: clean(label).slice(0, 180),
      hint: clean(hints.join(' ')).slice(0, 180),
      autocomplete: el.getAttribute('autocomplete') || '',
    };
  }

  function findCommonAncestor(nodes) {
    if (!nodes || !nodes.length) return null;
    let common = nodes[0].parentElement;
    for (let depth = 0; depth < 12 && common; depth++) {
      let all = true;
      for (const n of nodes) {
        if (!common.contains(n)) {
          all = false;
          break;
        }
      }
      if (all) return common;
      common = common.parentElement;
    }
    return null;
  }

  function precedingTextForContainer(container, ownRadios) {
    let node = container;
    for (let depth = 0; depth < 4 && node && node.parentElement; depth++) {
      const parent = node.parentElement;
      let foreign = false;
      for (const c of fillableControls(parent)) {
        if (!ownRadios.includes(c) && isVisible(c)) {
          foreign = true;
          break;
        }
      }
      if (foreign) break;
      const t = previousSiblingText(node);
      if (t) return t;
      node = parent;
    }
    return '';
  }

  function radioOptionLabel(radio) {
    const label = radioLabelEl(radio);
    const fromLabel = label ? textOf(label) : '';
    if (fromLabel) return fromLabel;
    const aria = clean(radio.getAttribute('aria-label'));
    if (aria) return aria;
    if (radio.id) {
      const doc = radio.ownerDocument;
      const nodes = doc.querySelectorAll('label[for]');
      for (const node of nodes) {
        if (node.getAttribute('for') === radio.id) {
          const t = textOf(node);
          if (t) return t;
        }
      }
    }
    return clean(radio.value);
  }

  function getRadioGroupMeta(group) {
    const first = group.radios[0];
    const nameHint = F.humanize(group.name || first.getAttribute('name') || '');
    let label = '';
    const fieldset = first.closest ? first.closest('fieldset') : null;
    if (fieldset) {
      const legend = fieldset.querySelector(':scope > legend');
      if (legend) label = textOf(legend);
      if (!label) label = ariaLabelText(fieldset);
    }
    const radioGroup = first.closest ? first.closest('[role="radiogroup"]') : null;
    if (!label && radioGroup) label = ariaLabelText(radioGroup);
    const container = radioGroup || group.container || findCommonAncestor(group.radios);
    if (!label && container) label = precedingTextForContainer(container, group.radios);
    if (!label) label = nameHint || textOf(container && container.getAttribute('aria-label'));

    const hints = [];
    if (nameHint && nameHint.toLowerCase() !== label.toLowerCase()) hints.push(nameHint);

    return {
      label: clean(label).slice(0, 180),
      hint: clean(hints.join(' ')).slice(0, 180),
      autocomplete: '',
    };
  }

  // ---- matching -----------------------------------------------------------

  function findMatch(meta, kind, payload) {
    const profile =
      payload && payload.profile && typeof payload.profile === 'object' ? payload.profile : {};
    const answers = payload && Array.isArray(payload.answers) ? payload.answers : [];

    const pm = F.matchProfileField(meta.label, meta.hint, meta.autocomplete);
    const vm = F.matchVault(meta.label, meta.hint, answers);

    let pScore = pm ? pm.score : 0;
    let vScore = vm ? vm.score : 0;
    // Profile data is the better fit for textareas; profile "select" fields are
    // the better fit for native selects and yes/no radio groups.
    if (kind === 'textarea') vScore += 25;
    if (kind === 'select' || kind === 'radio') pScore += 200;

    const useProfile = !!pm && (!vm || pScore >= vScore);
    if (useProfile) {
      const value = F.profileValue(profile, pm.key);
      if (value || !vm) return { source: 'profile', key: pm.key, value };
    }
    if (vm) {
      return {
        source: 'vault',
        key: 'vault',
        value: String(vm.entry.answer == null ? '' : vm.entry.answer).trim(),
        question: vm.entry.question,
      };
    }
    return useProfile ? { source: 'profile', key: pm.key, value: '' } : null;
  }

  // ---- filling ------------------------------------------------------------

  function isPlaceholderOption(opt) {
    if (opt.disabled) return true;
    const value = String(opt.value == null ? '' : opt.value).trim();
    const text = clean(opt.textContent);
    if (value === '') return true;
    if (/^(-+|—|select|choose|please select|please choose|select one|select an option|pick one|choose one)\b/i.test(text)) {
      return true;
    }
    return false;
  }

  function selectHasValue(el) {
    if (!el.options || el.selectedIndex < 0) return false;
    const opt = el.options[el.selectedIndex];
    return !!opt && !isPlaceholderOption(opt);
  }

  function selectDesired(el, value) {
    const want = normalize(value);
    if (!want || !el.options) return null;
    let best = null;
    let bestScore = 0;
    for (const opt of Array.from(el.options)) {
      if (isPlaceholderOption(opt)) continue;
      const text = normalize(opt.textContent);
      const val = normalize(opt.value);
      let score = 0;
      if (text === want || val === want) score = 100;
      else if (text.startsWith(want + ' ')) score = 80;
      else if (want.length >= 3 && (' ' + text + ' ').includes(' ' + want + ' ')) score = 70;
      else if (want.length >= 3 && (' ' + val + ' ').includes(' ' + want + ' ')) score = 65;
      if (score > bestScore) {
        best = opt;
        bestScore = score;
      }
    }
    return bestScore >= 65 ? best : null;
  }

  function chooseRadio(radios, desired) {
    const want = normalize(desired);
    if (!want) return null;
    let best = null;
    let bestScore = 0;
    for (const radio of radios) {
      const text = normalize(radioOptionLabel(radio));
      const val = normalize(radio.value);
      let score = 0;
      if (text === want || val === want) score = 100;
      else if (text.startsWith(want + ' ')) score = 80;
      else if (want.length >= 3 && (' ' + text + ' ').includes(' ' + want + ' ')) score = 70;
      else if (want.length >= 3 && (' ' + val + ' ').includes(' ' + want + ' ')) score = 65;
      if (score > bestScore) {
        best = radio;
        bestScore = score;
      }
    }
    return bestScore >= 70 ? best : null;
  }

  function setTextValue(el, value) {
    const view = viewOf(el);
    const proto =
      el.tagName === 'TEXTAREA' ? view.HTMLTextAreaElement.prototype : view.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setSelectValue(el, option) {
    const view = viewOf(el);
    const desc = Object.getOwnPropertyDescriptor(view.HTMLSelectElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(el, option.value);
    else el.value = option.value;
    if (el.value !== option.value) el.selectedIndex = option.index;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function flash(el) {
    if (!el || !el.style) return;
    const prevOutline = el.style.outline;
    const prevOffset = el.style.outlineOffset;
    el.style.outline = '2px solid #ffd21f';
    el.style.outlineOffset = '1px';
    const view = viewOf(el);
    const timer = view && view.setTimeout ? view.setTimeout.bind(view) : setTimeout;
    timer(() => {
      el.style.outline = prevOutline;
      el.style.outlineOffset = prevOffset;
    }, 1600);
  }

  function fillPage(rawPayload) {
    const payload = rawPayload && typeof rawPayload === 'object' ? rawPayload : {};
    const doc = root.document;
    if (!doc || !doc.body) {
      return {
        ok: false,
        error: 'No document to fill.',
        url: '',
        total: 0,
        filled: [],
        filledCount: 0,
        skipped: 0,
        pendingProfile: [],
        pendingCount: 0,
        needsAnswers: [],
        needsCount: 0,
      };
    }

    const result = {
      ok: true,
      url: String((root.location && root.location.href) || ''),
      total: 0,
      filled: [],
      filledCount: 0,
      skipped: 0,
      pendingProfile: [],
      pendingCount: 0,
      needsAnswers: [],
      needsCount: 0,
    };

    const pendingSeen = new Set();
    const needSeen = new Set();
    const pendingAll = [];
    const needsAll = [];

    function addPending(label) {
      const key = normalize(label);
      if (!key || pendingSeen.has(key)) return;
      pendingSeen.add(key);
      pendingAll.push(String(label).slice(0, 160));
    }

    function addNeed(label, kind) {
      const key = normalize(label);
      if (!key || needSeen.has(key)) return;
      needSeen.add(key);
      needsAll.push({ label: String(label).slice(0, 160), kind });
    }

    // ---- standard inputs, textareas and selects ----
    const nodes = Array.from(doc.querySelectorAll('input, textarea, select')).slice(0, MAX_SCAN);
    for (const el of nodes) {
      try {
        let kind;
        if (el.tagName === 'SELECT') {
          kind = 'select';
        } else if (el.tagName === 'TEXTAREA') {
          kind = 'textarea';
        } else if (el.tagName === 'INPUT') {
          const type = (el.type || el.getAttribute('type') || 'text').toLowerCase();
          if (!TEXT_TYPES.has(type)) continue;
          kind = 'field';
        } else {
          continue;
        }

        if (!isVisible(el)) continue;
        if (el.readOnly) continue;
        if (el.closest && el.closest('[aria-disabled="true"]')) continue;
        if (kind === 'select' && el.multiple) continue;

        result.total += 1;
        const meta = getMeta(el);

        // Keep user-entered values; only overwrite values we wrote ourselves.
        const ours = el.getAttribute('data-applyvault-filled') === '1';
        const stored = el.getAttribute('data-applyvault-value');
        const currentEmpty = kind === 'select' ? !selectHasValue(el) : clean(el.value) === '';
        const canWrite = currentEmpty || (ours && stored !== null && el.value === stored);
        if (!canWrite) {
          result.skipped += 1;
          continue;
        }

        const match = findMatch(meta, kind, payload);
        if (!match) {
          if (kind === 'textarea') addNeed(meta.label, 'textarea');
          else if (kind === 'field') addNeed(meta.label, 'text');
          else if (kind === 'select' && el.options && el.options.length <= 9) {
            addNeed(meta.label, 'select');
          }
          continue;
        }

        if (!match.value) {
          addPending(meta.label);
          continue;
        }

        let value = match.value;

        if (kind === 'select') {
          const option = selectDesired(el, value);
          if (!option) {
            if (match.source === 'profile') addPending(meta.label);
            else addNeed(meta.label, 'select');
            continue;
          }
          setSelectValue(el, option);
          if (el.value !== option.value) {
            if (match.source === 'profile') addPending(meta.label);
            else addNeed(meta.label, 'select');
            continue;
          }
          value = option.value;
        } else {
          if (el.tagName === 'INPUT' && el.type === 'number') {
            const num = String(value).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
            value = num ? num[0] : '';
            if (!value) {
              if (match.source === 'profile') addPending(meta.label);
              else addNeed(meta.label, 'text');
              continue;
            }
          }
          setTextValue(el, value);
          if (clean(el.value) === '') {
            if (match.source === 'profile') addPending(meta.label);
            else addNeed(meta.label, 'text');
            continue;
          }
          value = el.value;
        }

        el.setAttribute('data-applyvault-filled', '1');
        el.setAttribute('data-applyvault-value', value);
        flash(el);
        result.filled.push({ label: meta.label, key: match.key, source: match.source });
      } catch {
        // One odd field should never abort the whole fill.
      }
    }

    // ---- radio groups (e.g. Yes / No work-authorization questions) ----
    const radios = Array.from(doc.querySelectorAll('input[type="radio"]')).slice(0, MAX_SCAN);
    const groups = [];
    const byName = new Map();
    const byContainer = new Map();
    for (const radio of radios) {
      if (!isRadioUsable(radio)) continue;
      if (radio.closest && radio.closest('[aria-disabled="true"]')) continue;
      const name = clean(radio.getAttribute('name'));
      let group;
      if (name) {
        group = byName.get(name);
        if (!group) {
          group = { name, radios: [] };
          byName.set(name, group);
          groups.push(group);
        }
      } else {
        const container = radio.closest('fieldset, [role="radiogroup"]') || radio.parentElement;
        group = byContainer.get(container);
        if (!group) {
          group = { name: '', radios: [], container };
          byContainer.set(container, group);
          groups.push(group);
        }
      }
      group.radios.push(radio);
    }

    for (const group of groups) {
      try {
        result.total += 1;
        const meta = getRadioGroupMeta(group);

        const checked = group.radios.find((r) => r.checked);
        if (checked) {
          const owns = checked.getAttribute('data-applyvault-filled') === '1';
          const stored = checked.getAttribute('data-applyvault-value');
          if (!owns || stored === null || stored !== checked.value) {
            result.skipped += 1;
            continue;
          }
        }

        const match = findMatch(meta, 'radio', payload);
        if (!match) {
          if (group.radios.length <= 6) addNeed(meta.label, 'radio');
          continue;
        }
        if (!match.value) {
          addPending(meta.label);
          continue;
        }

        const option = chooseRadio(group.radios, match.value);
        if (!option) {
          if (match.source === 'profile') addPending(meta.label);
          else addNeed(meta.label, 'radio');
          continue;
        }

        for (const radio of group.radios) {
          if (radio !== option) {
            radio.removeAttribute('data-applyvault-filled');
            radio.removeAttribute('data-applyvault-value');
          }
        }

        if (!option.checked) option.click();
        if (!option.checked) {
          const view = viewOf(option);
          const desc = Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'checked');
          if (desc && desc.set) desc.set.call(option, true);
          else option.checked = true;
          option.dispatchEvent(new Event('input', { bubbles: true }));
          option.dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (!option.checked) {
          if (match.source === 'profile') addPending(meta.label);
          else addNeed(meta.label, 'radio');
          continue;
        }

        option.setAttribute('data-applyvault-filled', '1');
        option.setAttribute('data-applyvault-value', option.value || '');
        flash(radioLabelEl(option) || option);
        result.filled.push({ label: meta.label, key: match.key, source: match.source });
      } catch {
        // Ignore broken radio groups.
      }
    }

    result.filledCount = result.filled.length;
    result.pendingCount = pendingAll.length;
    result.needsCount = needsAll.length;
    result.pendingProfile = pendingAll.slice(0, MAX_LIST);
    result.needsAnswers = needsAll.slice(0, MAX_LIST);
    if (result.filled.length > 80) result.filled = result.filled.slice(0, 80);
    return result;
  }

  root.ApplyVaultAutofill = {
    version: 1,
    fillPage,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
