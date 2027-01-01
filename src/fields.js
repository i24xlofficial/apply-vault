// ApplyVault shared field definitions + matching helpers.
// Loaded by the popup (window.ApplyVaultFields) and injected into the active
// tab together with autofill.js (globalThis.ApplyVaultFields).
(function initApplyVaultFields(root) {
  'use strict';

  // Editable profile fields, in display order. Groups drive the popup layout.
  const PROFILE_FIELDS = [
    // ---- Personal ----
    { key: 'firstName', label: 'First name', group: 'Personal', type: 'text', placeholder: 'Ayesha', aliases: ['first name', 'given name', 'forename', 'firstname', 'fname'] },
    { key: 'lastName', label: 'Last name', group: 'Personal', type: 'text', placeholder: 'Khan', aliases: ['last name', 'surname', 'family name', 'lastname', 'lname'] },
    { key: 'email', label: 'Email', group: 'Personal', type: 'email', placeholder: 'you@example.com', aliases: ['email', 'email address', 'e mail', 'work email', 'contact email'], negative: /(^| )(type|kind)( |$)/ },
    { key: 'phone', label: 'Phone', group: 'Personal', type: 'tel', placeholder: '+1 555 010 2030', aliases: ['phone', 'phone number', 'mobile', 'mobile number', 'cell', 'cell phone', 'contact number', 'telephone', 'tel'], negative: /(^| )(phone|mobile|cell) (type|kind|extension|ext|device|brand|model)( |$)/ },

    // ---- Links ----
    { key: 'linkedin', label: 'LinkedIn', group: 'Links', type: 'url', placeholder: 'linkedin.com/in/you', full: true, aliases: ['linkedin', 'linkedin profile', 'linkedin url'] },
    { key: 'website', label: 'Portfolio / website', group: 'Links', type: 'url', placeholder: 'yoursite.com', full: true, aliases: ['portfolio', 'website', 'personal website', 'personal site', 'web address', 'portfolio url', 'blog', 'url'] },
    { key: 'github', label: 'GitHub', group: 'Links', type: 'url', placeholder: 'github.com/you', full: true, aliases: ['github', 'github profile', 'github url'] },

    // ---- Location ----
    { key: 'address1', label: 'Address line 1', group: 'Location', type: 'text', placeholder: 'Street address', full: true, aliases: ['address', 'street address', 'address line 1', 'address line1', 'mailing address', 'street', 'address 1'], negative: /(^| )(line 2|line ii|apt|apartment|suite|unit|address 2|address ii|email|e mail|web|website|ip address|type|kind)( |$)/ },
    { key: 'address2', label: 'Address line 2', group: 'Location', type: 'text', placeholder: 'Apt, suite, unit (optional)', full: true, aliases: ['address line 2', 'address line2', 'address 2', 'apt', 'apartment', 'suite', 'unit', 'unit number', 'building', 'floor'] },
    { key: 'city', label: 'City', group: 'Location', type: 'text', placeholder: 'City', aliases: ['city', 'town', 'city town', 'locality', 'municipality'] },
    { key: 'state', label: 'State / region', group: 'Location', type: 'text', placeholder: 'State, province or region', aliases: ['state', 'province', 'region', 'state province', 'county', 'territory'] },
    { key: 'postal', label: 'Postal code', group: 'Location', type: 'text', placeholder: 'ZIP / postal code', aliases: ['zip', 'zip code', 'zipcode', 'postal code', 'postal', 'postcode', 'pin code', 'pincode'] },
    { key: 'country', label: 'Country', group: 'Location', type: 'text', placeholder: 'Country', aliases: ['country', 'country region', 'nation', 'country of residence'], negative: /(^| )(phone|dial|code)( |$)/ },

    // ---- Work ----
    { key: 'currentCompany', label: 'Current company', group: 'Work', type: 'text', placeholder: 'Where you work now', aliases: ['current company', 'current employer', 'present employer', 'present company', 'company name', 'employer name', 'organization name', 'organisation name'], exact: ['company', 'employer', 'organization', 'organisation'] },
    { key: 'currentTitle', label: 'Current title', group: 'Work', type: 'text', placeholder: 'Your current role', aliases: ['current title', 'current job title', 'current position', 'current role', 'present title', 'present position', 'present role', 'current or most recent job title', 'most recent job title', 'most recent title', 'most recent position', 'current or most recent title', 'job title'] },
    { key: 'yearsExperience', label: 'Years of experience', group: 'Work', type: 'text', placeholder: 'e.g. 5', aliases: ['years of experience', 'years experience', 'total years experience', 'total experience', 'experience years', 'years of work experience', 'number of years experience'] },
    { key: 'workAuthorization', label: 'Authorized to work?', group: 'Work', type: 'select', options: ['', 'Yes', 'No'], placeholder: 'Choose…', aliases: ['are you authorized to work', 'authorized to work', 'legally authorized to work', 'authorized to work in', 'eligible to work', 'right to work', 'work authorization', 'work permit'] },
    { key: 'sponsorship', label: 'Need sponsorship?', group: 'Work', type: 'select', options: ['', 'Yes', 'No'], placeholder: 'Choose…', aliases: ['require sponsorship', 'need sponsorship', 'sponsorship', 'visa sponsorship', 'require visa sponsorship', 'need visa sponsorship', 'will you now or in the future require sponsorship'] },
    { key: 'noticePeriod', label: 'Notice period', group: 'Work', type: 'text', placeholder: 'e.g. 2 weeks', aliases: ['notice period', 'availability to start', 'available start date', 'earliest start date', 'when can you start', 'when are you available to start', 'start availability', 'availability'] },
    { key: 'salary', label: 'Salary expectation', group: 'Work', type: 'text', placeholder: 'e.g. $85,000', aliases: ['salary expectation', 'expected salary', 'desired salary', 'salary requirement', 'salary expectations', 'expected compensation', 'desired compensation', 'compensation expectation', 'pay expectation', 'expected pay', 'desired pay', 'expected ctc'] },
    { key: 'relocation', label: 'Willing to relocate?', group: 'Work', type: 'select', options: ['', 'Yes', 'No'], placeholder: 'Choose…', aliases: ['willing to relocate', 'open to relocation', 'open to relocating', 'relocation', 'willing to move', 'able to relocate'] },
  ];

  // Computed fields are fillable but not edited in the profile form.
  const COMPUTED_FIELDS = [
    { key: 'fullName', label: 'Full name', aliases: ['full name', 'legal name', 'applicant name', 'your name', 'your full name', 'complete name'], exact: ['name'] },
  ];

  const ALL_MATCH_FIELDS = PROFILE_FIELDS.concat(COMPUTED_FIELDS).map((f) => ({
    key: f.key,
    aliases: f.aliases || [],
    exact: f.exact || [],
    negative: f.negative || null,
  }));

  // HTML autocomplete tokens we trust over label heuristics.
  const AUTOCOMPLETE_MAP = {
    'given-name': 'firstName',
    'family-name': 'lastName',
    'name': 'fullName',
    'email': 'email',
    'tel': 'phone',
    'tel-national': 'phone',
    'street-address': 'address1',
    'address-line1': 'address1',
    'address-line2': 'address2',
    'address-level2': 'city',
    'address-level1': 'state',
    'postal-code': 'postal',
    'country': 'country',
    'country-name': 'country',
    'url': 'website',
    'organization': 'currentCompany',
    'organization-title': 'currentTitle',
  };

  const STOP_WORDS = new Set([
    'the', 'a', 'an', 'to', 'of', 'in', 'for', 'on', 'and', 'or', 'is', 'are', 'am',
    'do', 'does', 'did', 'you', 'your', 'we', 'our', 'this', 'that', 'these', 'those',
    'with', 'at', 'as', 'be', 'been', 'being', 'can', 'could', 'will', 'would', 'should',
    'have', 'has', 'had', 'it', 'its', 'if', 'from', 'by', 'please', 'us', 'tell',
    'describe', 'share',
  ]);

  function normalize(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function humanize(value) {
    return String(value == null ? '' : value)
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_\-\[\].:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Returns 0 when there is no match. Higher is better.
  function phraseScore(text, phrase, exactOnly) {
    const t = normalize(text);
    const a = normalize(phrase);
    if (!t || !a) return 0;
    if (t === a) return 120 + Math.min(a.length, 60);
    if (exactOnly) return 0;
    if ((' ' + t + ' ').includes(' ' + a + ' ')) return 70 + Math.min(a.length, 60);
    const words = a.split(' ').filter(Boolean);
    if (words.length >= 2) {
      const set = new Set(t.split(' '));
      let hit = 0;
      for (const w of words) if (set.has(w)) hit++;
      const frac = hit / words.length;
      if (frac >= 0.75) return 30 + frac * 12 + hit;
    }
    return 0;
  }

  // Match a field label/hint against the profile definitions.
  function matchProfileField(labelText, hintText, autocomplete) {
    const label = normalize(labelText);
    const hint = normalize(hintText);

    // 1. Trust explicit autocomplete tokens, unless the label is clearly a
    //    different field (browsers sometimes carry over stale attributes).
    if (autocomplete) {
      for (const token of String(autocomplete).toLowerCase().split(/\s+/)) {
        const key = AUTOCOMPLETE_MAP[token];
        if (key) {
          const field = ALL_MATCH_FIELDS.find((f) => f.key === key);
          if (field && (!field.negative || !field.negative.test(label))) return { key, score: 250 };
        }
      }
    }

    let best = null;
    for (const field of ALL_MATCH_FIELDS) {
      if (field.negative && field.negative.test(label + ' ' + hint)) continue;
      let score = 0;
      for (const alias of field.aliases) {
        score = Math.max(score, phraseScore(label, alias, false) + 12);
        score = Math.max(score, phraseScore(hint, alias, false) * 0.7);
      }
      for (const alias of field.exact) {
        score = Math.max(score, phraseScore(label, alias, true) + 12);
        score = Math.max(score, phraseScore(hint, alias, true) * 0.7);
      }
      if (score > 0 && (!best || score > best.score)) best = { key: field.key, score };
    }
    return best && best.score >= 55 ? best : null;
  }

  // Match a field label/hint against saved Answer Vault entries.
  function matchVault(labelText, hintText, answers) {
    if (!Array.isArray(answers) || answers.length === 0) return null;
    const label = normalize(labelText);
    const hint = normalize(hintText);
    let best = null;

    for (const entry of answers) {
      if (!entry || typeof entry !== 'object') continue;
      const answer = String(entry.answer == null ? '' : entry.answer).trim();
      const q = normalize(entry.question);
      if (!answer || !q) continue;

      let score = 0;
      if (label && label === q) {
        score = 170;
      } else if (label) {
        score = Math.max(score, phraseScore(label, q, false) + 10);
        if (q.length >= 8 && label.length >= 8) {
          if (label.includes(q)) score = Math.max(score, 125);
          else if (q.includes(label)) score = Math.max(score, 108);
        }
      }
      if (hint) score = Math.max(score, phraseScore(hint, q, false) * 0.6);

      const keywords = Array.isArray(entry.keywords) ? entry.keywords : [];
      for (const raw of keywords) {
        const keyword = normalize(raw);
        if (!keyword) continue;
        score = Math.max(score, phraseScore(label, keyword, false) + 8);
        if (hint) score = Math.max(score, phraseScore(hint, keyword, false) * 0.5);
      }

      // Token overlap catches paraphrases like "Why do you want to work here?"
      // vs "Why do you want to work at our company?".
      const qTokens = [...new Set(q.split(' ').filter((w) => w.length > 2 && !STOP_WORDS.has(w)))];
      if (qTokens.length) {
        const words = new Set((label + ' ' + hint).split(' ').filter(Boolean));
        let hits = 0;
        for (const w of qTokens) if (words.has(w)) hits++;
        const frac = hits / qTokens.length;
        if (frac >= 0.75) score = Math.max(score, 65 * frac + 10);
        else if (frac >= 0.55) score = Math.max(score, 45 * frac);
      }

      if (score > 0 && (!best || score > best.score)) best = { entry, score };
    }
    return best && best.score >= 52 ? best : null;
  }

  function profileValue(profile, key) {
    if (!profile || typeof profile !== 'object') return '';
    if (key === 'fullName') {
      const direct = String(profile.fullName == null ? '' : profile.fullName).trim();
      if (direct) return direct;
      return [profile.firstName, profile.lastName].map((v) => String(v == null ? '' : v).trim()).filter(Boolean).join(' ');
    }
    return String(profile[key] == null ? '' : profile[key]).trim();
  }

  // "why, motivation, interested in this role" -> ["why", "motivation", "interested in this role"]
  function parseKeywords(input) {
    const raw = Array.isArray(input) ? input : String(input == null ? '' : input).split(/[,\n]+/);
    const out = [];
    const seen = new Set();
    for (const item of raw) {
      const k = String(item == null ? '' : item).replace(/\s+/g, ' ').trim();
      if (!k) continue;
      const norm = normalize(k);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      out.push(k.slice(0, 80));
      if (out.length >= 20) break;
    }
    return out;
  }

  root.ApplyVaultFields = {
    PROFILE_FIELDS,
    COMPUTED_FIELDS,
    ALL_MATCH_FIELDS,
    AUTOCOMPLETE_MAP,
    STOP_WORDS,
    normalize,
    humanize,
    phraseScore,
    matchProfileField,
    matchVault,
    profileValue,
    parseKeywords,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
