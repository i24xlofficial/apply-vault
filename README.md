<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="ApplyVault icon" />
</p>

<h1 align="center">ApplyVault</h1>
<p align="center"><strong>⚡ Autofill &amp; Answer Vault for job applications</strong></p>

<p align="center">
  <img alt="Chrome Extension" src="https://img.shields.io/badge/Chrome-Extension-FFD21F?style=flat-square&labelColor=111111" />
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-FFD21F?style=flat-square&labelColor=111111" />
  <img alt="Local only" src="https://img.shields.io/badge/100%25-Local--only-FFD21F?style=flat-square&labelColor=111111" />
  <img alt="No AI, no tracking" src="https://img.shields.io/badge/No_AI-No_tracking-FFD21F?style=flat-square&labelColor=111111" />
  <img alt="MIT License" src="https://img.shields.io/badge/License-MIT-FFD21F?style=flat-square&labelColor=111111" />
  <img alt="Version 1.0.0" src="https://img.shields.io/badge/Version-1.0.0-FFD21F?style=flat-square&labelColor=111111" />
</p>

<p align="center">
  <strong>Stop retyping every job application.</strong><br />
  Save your details once, keep reusable answers in a vault, and fill application forms with one click.<br />
  White &amp; yellow. Sharp corners. Zero accounts. Zero servers. Zero AI.
</p>

---

## ✨ What it does

ApplyVault is a dependency-free Manifest V3 Chrome extension that fills job-application forms from a profile you save once and a vault of answers you write yourself.

- 📝 **One-click autofill** — name, email, phone, links, address, work details, yes/no questions and essay answers.
- 🗄️ **Answer vault** — write "Why this role?" or "Tell us about yourself" once and reuse it on every application. Add keywords so paraphrased questions still match.
- 📋 **Needs-answers capture** — questions with no saved answer show up right inside the popup. Type the answer once, hit **Save & fill**, and it is saved to your vault and placed on the page. Other drafts stay exactly where you left them.
- 🔁 **Smart re-fills** — edit your Profile and run Autofill again: fields ApplyVault wrote are refreshed, while anything you typed or chose yourself is never overwritten.
- 🎯 **Native controls** — text inputs, textareas, native `<select>` dropdowns and Yes/No radio groups (work authorization, sponsorship, relocation).
- 🔒 **Local-only & private** — everything lives in `chrome.storage.local` on your device. No account, no server, no analytics, no AI, no remote code.
- 🖱️ **Runs only on click** — no always-on content script and no background worker. A page is read only when you press **Autofill this page**.
- 🛑 **Never auto-submits** — you review every field and press the application's submit button yourself.

## 📸 Screenshots

| Autofill | Needs answers |
| --- | --- |
| <img src="docs/autofill.png" width="300" alt="Autofill tab after filling a job application" /> | <img src="docs/needs-answers.png" width="300" alt="Needs answers cards with Save and fill buttons" /> |
| **Profile** | **Answers** |
| <img src="docs/profile.png" width="300" alt="Profile tab with autosaved fields" /> | <img src="docs/answers.png" width="300" alt="Answer vault with saved questions" /> |

## 🚀 Install (unpacked)

No build step. No dependencies. Just load the folder.

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this `apply-vault` folder (the one containing `manifest.json`)
4. Pin **ApplyVault** from the extensions menu

> Requires Chrome **102** or newer.

## 🧭 How to use

1. Open a job application form in a normal tab.
2. Click the **ApplyVault** toolbar icon.
3. **First time only:** open the **Profile** tab and fill in your details. Every keystroke autosaves — the corner chip reads **Saving… → Saved**.
4. Open the **Answers** tab and add the essay questions you keep retyping. Add a few **keywords** (e.g. `why, motivation, interested in this role`) so paraphrased versions still match.
5. Back on the **Autofill** tab, press **Autofill this page**.
6. Read the summary:
   - ✅ **Filled N** — fields ApplyVault wrote. They flash a yellow outline on the page.
   - 🔒 **Already filled N** — fields that already had a value (yours). They are never overwritten.
   - 📝 **Profile missing N** — the field was recognised as a profile field, but the matching profile value is empty or does not match any option. The note lists what to add.
   - 💬 **Need answers N** — unrecognised questions (textareas, text inputs, small selects, small radio groups). Type your answer in the card and press **Save & fill** — it is saved to the vault and the page is re-filled.

   > 💡 You can press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> inside a needs-answer box to save and fill without reaching for the mouse.
7. Review the form, finish anything that cannot be automated (file uploads, custom dropdowns, dates) and submit it yourself.

## 🧠 How matching works

All matching is deterministic and offline — no AI, no network calls (`src/fields.js`).

### Profile fields

21 editable fields in four groups, plus a computed **Full name**:

| Group | Fields |
| --- | --- |
| 👤 **Personal** | First name, Last name, Email, Phone |
| 🔗 **Links** | LinkedIn, Portfolio / website, GitHub |
| 📍 **Location** | Address line 1, Address line 2, City, State / region, Postal code, Country |
| 💼 **Work** | Current company, Current title, Years of experience, Authorized to work?, Need sponsorship?, Notice period, Salary expectation, Willing to relocate? |

A field's label is built from its `<label>`, `aria-labelledby`, `aria-label`, nearby preceding text, placeholder, `name` and `id`, then matched against aliases with phrase scoring.

- 🏷️ HTML `autocomplete` tokens (`given-name`, `email`, `tel`, `street-address`, `postal-code`, `organization-title`, …) win when present.
- 🚫 Negative patterns stop false positives such as **Phone type**, **Email address type**, **Address type** or **Country code**.

### Answer vault

Entries match on exact question, phrase overlap, your keywords, and significant-word overlap for paraphrases — e.g. *"Why do you want to work here?"* ↔ *"Why do you want to work at our company?"*.

- 📄 Textareas get a small bias toward vault answers.
- 🔘 Native selects and radio groups (work authorization, sponsorship, relocation) get a bias toward the matching profile setting.
- 🔘 Radios are grouped by `name` or container, labelled from `<fieldset><legend>`, `[role="radiogroup"]` or the preceding question text, and the option is chosen by comparing your value ("Yes") with option labels and values.

### Safe filling

- ✍️ **Empty fields only.** ApplyVault tags what it writes (`data-applyvault-filled`, `data-applyvault-value`) so it can refresh its own values on a re-run without touching anything you entered or chose yourself.
- ⚛️ **Framework-friendly.** Values are set through native setters with `input` / `change` events (and a real click for radios) so React-style controlled forms notice the change.
- 🧩 **Frames.** Filling runs in all frames Chrome allows, with a top-frame-only fallback if any frame rejects the script.
- 🤔 **Conservative.** If a label is ambiguous, ApplyVault leaves the field alone (it shows up under **Need answers**) rather than guessing.

## 🔐 Permissions & privacy

| Permission | Why |
| --- | --- |
| `storage` | Save your profile and answer vault in `chrome.storage.local`. |
| `activeTab` | Temporary access to the current tab, granted when you click the toolbar icon. |
| `scripting` | Inject `src/fields.js` + `src/autofill.js` into that tab only when you press **Autofill this page**. |

- ❌ No `host_permissions`, no `tabs` permission, no background service worker, no content scripts.
- ❌ No remote code, no network requests, no sync, no accounts, no telemetry.
- ✅ Saved data stays in your Chrome profile on this device. Remove the extension to delete it, or clear it from the Profile / Answers tabs first.

## ⚠️ Honest limits

- 📎 **File uploads** (resume, cover letter) cannot be filled by any extension — pick the file yourself.
- 🧱 **Custom dropdowns** built from `<div>`s (some Workday / Greenhouse / Lever widgets), custom date pickers, sliders and signature pads are not standard controls and are skipped. Native `<select>` and radio groups are supported.
- 🕳️ **Closed shadow DOM** and cross-origin frames Chrome refuses to script are skipped.
- 🚫 **Chrome built-in pages** (`chrome://`, the Web Store, `about:`) cannot be scripted.
- 📏 Pages with more than 600 controls, or with more than 20 unanswered / missing-profile fields, are capped for the summary list.
- 🧪 Not tested against every ATS. Expect to finish a few fields by hand.
- 🙅 No auto-submit, no AI ghostwriting, no answer suggestions — the words in your vault are the words that get typed.

## 🗂️ Project layout

```
apply-vault/
├── manifest.json            Manifest V3 (storage, activeTab, scripting; no background)
├── icons/
│   ├── icon16.png
│   ├── icon32.png
│   ├── icon48.png
│   └── icon128.png
├── src/
│   ├── popup.html           Popup markup — three tabs: Autofill, Profile, Answers
│   ├── popup.css            White & yellow theme, sharp 2px corners, hard offset shadows
│   ├── popup.js             Popup logic: storage, autosave, vault CRUD, fill orchestration
│   ├── fields.js            Profile field definitions + matching helpers (shared)
│   └── autofill.js          Page-side fill engine, injected on click
├── tools/
│   └── generate-icons.js    Dependency-free PNG icon generator
├── docs/                    README screenshots
├── LICENSE                  MIT
└── .gitignore
```

## 🎨 Design

- 🎨 **Palette:** white `#ffffff`, yellow `#ffd21f`, pale yellow `#fff3b8`, ink `#111111`.
- 📐 **Sharp, not soft:** corners are square to 2px max, with 2px black borders and hard 3px offset shadows — deliberately less rounded than a typical soft-card popup.
- 📦 **Popup size:** 380px wide, capped at 598px tall; the area below the tabs scrolls.
- 🟨 **Icon:** a yellow tile with a white form card and a black check badge.

## 🛠️ Regenerate icons

Icons are generated from code — no image libraries needed:

```bash
node tools/generate-icons.js
```

Writes `icons/icon16.png`, `icon32.png`, `icon48.png`, `icon128.png`.

## 🧪 Development checks

There is no bundler or test runner in this folder. To sanity-check the scripts:

```bash
node --check src/fields.js
node --check src/autofill.js
node --check src/popup.js
node tools/generate-icons.js
```

Then load the folder unpacked in Chrome and try it on a real application form (or a local HTML form you create).

## 📄 License

[MIT](LICENSE) — free to use, modify and share.
