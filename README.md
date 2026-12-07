# Rinell Masango — Portfolio

Personal portfolio, published at **https://t1n3ll.github.io/** with GitHub Pages (from the `main` branch, root folder).
Plain HTML, CSS and JavaScript: no framework, no build step, no runtime dependencies.

**Routine updates (grades, projects, CV, settings) are explained step by step in [MAINTENANCE.md](MAINTENANCE.md).** This README covers the technical details.

The same content can be viewed in **four designs**. **Modern** is the published default:

| Key          | Design                                                                 |
|--------------|------------------------------------------------------------------------|
| `thoughtful` | Warm editorial: split hero with illustration, card grid, Fraunces serif |
| `modern`     | **Published default.** Engineering spec sheet: navy grid hero with a profile panel, numbered project index, table grids, Space Grotesk |
| `creative`   | Sketchbook: centred poster hero with stickers, tilted ribbon, project collage, sticky notes |
| `classic`    | **The original dark 2026 portfolio** (first version of this site), preserved |

## Preview locally

```bash
npm start            # → http://localhost:8000/   (needs Node 20+, no install step)
```

Open a specific design:

- http://localhost:8000/?theme=thoughtful
- http://localhost:8000/?theme=modern
- http://localhost:8000/?theme=creative
- http://localhost:8000/?theme=classic

`npm start` mimics GitHub Pages: folders serve `index.html`, and unknown URLs get `404.html`.
You can also double-click `index.html`. Designs and navigation work from a file, but the CV check
and the root-relative 404 page only work when served over http.

Stop the server with `Ctrl+C`.

## Tests

```bash
npm test               # unit + static checks (theme logic, links, recruiter URLs, no placeholders)
npm run test:browser   # real headless Chrome/Edge:
                       #  • smoke: all four themes, persistence, ?theme= links, dialog, copy link, reset,
                       #    CV/XING behaviour, mobile menu, case-study images, 404
                       #  • layout regression: every page × theme at 320 / 390 / 1440 px — measures real
                       #    element boxes (not just page scroll width, which overflow-x:hidden can hide),
                       #    clipped text, text under 11px, the Appearance dialog on small screens
                       #    (fits, actions visible, every control reachable by keyboard), sticker overlap
                       #  • integrations: no third-party requests by default, CV present/missing in every
                       #    theme on desktop + mobile, XING set/empty/invalid, analytics consent flow,
                       #    opt-out signals, legal-page navigation
                       #  • data: courses.json and "More from GitHub" in every design × language, 200% text,
                       #    a new grade, invalid data, broken JSON, GitHub rate limit / offline / empty / unsafe text
npm run audit:contrast   # WCAG AA text-contrast check of every theme (home, case studies, legal pages)
npm run check:data       # check assets/data/courses.json (incl. the official baseline) and the GitHub showcase settings
npm run grades -- set <code> <grade>   # record a grade privately and publish only the new top five (MAINTENANCE.md)
npm run check:release    # what still blocks publishing (legal details, decisions only you can make, secrets)
npm run stats            # your private visitor report for the last 7 days (needs a GoatCounter API key — see below)
npm run screenshots      # review package: every theme at 1440 / 390 / 320 px → qa-screenshots/index.html
npm run render:icons     # re-render the PNG favicons after changing assets/brand/rtm-icon.svg
```

Browser tests never call the real GitHub API: `tests/lib/browser.mjs` blocks it by default, `launch({ github: 'fixture' })` (layout, reflow, contrast) answers it with `tests/fixtures/github-repos.json`, and `tests/data-browser.mjs` answers each scenario itself. On GitHub, `.github/workflows/check.yml` runs `check:data`, `i18n:check` and `npm test` on every pull request and every push to `main`. It only checks: it never publishes, and it cannot stop a direct commit to `main` from being deployed. MAINTENANCE.md describes the pull-request workflow and optional branch protection that makes the check (job `check`) required.

`test:browser` looks for Edge or Chrome in the usual places. Set `BROWSER=/path/to/chrome` if it cannot find one.

## How the design switch works

- `assets/js/site-config.js` holds the **published default** plus other owner settings. It is the only file you normally edit.
- `assets/js/theme.js` runs in `<head>` before the page is drawn, so there is no flash of the wrong design. It decides which design to show in this order:
  1. `?theme=…` in the URL (a shared link always wins)
  2. a design opened from a link earlier in the same tab, so it survives visiting a case study and coming back
  3. the visitor's own choice (saved in their browser's `localStorage`, key `rinell-portfolio-theme`)
  4. `defaultTheme` from `site-config.js` (currently `'modern'`)
- The **Appearance** button opens the design picker. It changes only what that visitor sees. It is **not** an admin panel and cannot change the site for anyone else.
  - "Copy link to this design" copies the current URL with `?theme=…`.
  - "Use published default" removes the visitor's saved choice and the `?theme` parameter.
  - Picking a design while on a `?theme=` link also updates the URL, so a refresh keeps the new choice.

### Change the published default (for everyone)

1. Edit `defaultTheme` in `assets/js/site-config.js`, e.g. `defaultTheme: 'classic'`.
2. Change `data-theme="modern"` on the `<html>` tag of each page to match, and the initial `<meta name="theme-color">` to that design's colour from `THEME_COLOR` in `assets/js/theme.js`. Without JavaScript these are all a visitor gets; `npm test` fails if a page does not match `defaultTheme`.
3. Commit, open a PR, merge to `main`. GitHub Pages redeploys within a minute or two.

Visitors who already picked a design themselves keep their own choice until they press "Use published default".

## Languages

The site is available in **five languages**: English (`en`, default), Deutsch (`de`), ChiShona (`sn`), Français (`fr`) and Español (`es`).
Each language is named in itself in the switcher; no flags are used.

**How visitors switch:** the globe button in the header (it shows the current code, e.g. `EN`) opens the Appearance dialog
with focus on the language choices. The choices are a real radio group: arrow keys move between them, and the page switches
immediately without reloading. A short confirmation is announced to screen readers in the new language.

**Which language a page shows** (same rules as the design):
1. `?lang=de` in the URL (a shared link always wins), e.g. `https://t1n3ll.github.io/?theme=classic&lang=de`
2. a language opened via a link earlier in this tab (survives moving between pages)
3. the visitor's own saved choice (this browser only)
4. `defaultLanguage` in `assets/js/site-config.js` (English)

Language and design are independent and travel together: "Copy link to this design" adds both `theme` and `lang`.

**How it works:** English is written in the HTML (so the site works without JavaScript and search engines read English).
Translatable elements carry `data-i18n="key"`; translated attributes (alt text, aria labels, placeholders, page descriptions)
carry `data-i18n-attr`. `assets/i18n/<lang>.js` holds the translations and is loaded only when that language is chosen.
`<html lang>` follows the chosen language; untranslated passages are marked `lang="en"` automatically.
Names, technologies, code and official module titles are marked `translate="no"` and stay as they are.

**Legal pages:** the German Impressum and Datenschutzerklärung are the authoritative texts and are never translated
(they are marked `lang="de"`). In other languages the page around them is translated and a short note explains that the
German text is binding. The CV PDF is the same approved file in every language.

**Editing text:** after changing or adding English text, run `npm run i18n:mark` (adds keys to new text; existing keys never
move), then `npm run i18n:check` (lists missing, unused or markup-changed translations per language). `npm test` fails while
any language is incomplete. `node scripts/i18n.mjs extract` prints every English source string by key.

**Review status:** the German, French, Spanish and ChiShona translations were prepared with AI assistance and have not been
reviewed by native speakers. ChiShona in particular should be checked by a fluent speaker before publication.

## Larger text and narrow screens (WCAG 2.2 SC 1.4.4 and 1.4.10)

The site reflows at 200 % browser text size and at 320 CSS px (the same as 400 % zoom of a 1280 px window), in all four
designs and five languages, without sideways scrolling. `npm run test:browser` includes `tests/reflow-browser.mjs`, which
uses Chrome's own default-font-size setting to check this.

- On phones, single-column grids and flex rows never grow past the screen; long words wrap inside their container instead.
- `assets/js/site.js` keeps heading words whole: if a heading's longest word is wider than its line (big display type, long
  German or French words, larger text), that heading scales down just enough, never below half its designed size or three
  quarters of the base text size. Sizes are stored in em and refit on language, viewport and text-size changes.
- **Accepted exception:** at 200 % text on 320–390 px screens, a few very long words in Classic's and Creative's wide
  display headings (for example "Vulnerability", "Betriebswirtschaft") do not fit even at the minimum heading size. They
  wrap inside the word; nothing scrolls sideways or is hidden. The reflow test lists these cases instead of failing.

## Owner settings

| What | Where | Notes |
|------|-------|-------|
| XING profile | `xingUrl` in `assets/js/site-config.js` | Paste the full `https://www.xing.com/profile/…` URL. While it is empty, **no XING link is shown anywhere**. |
| CV download | put the PDF at `assets/cv/Rinell-Masango-CV.pdf` | "Download CV" appears automatically in every design once the file is deployed: hero and contact section, every page footer, and the mobile menu. The site checks the file really exists and is a PDF; until then nothing is shown. **The file is public** once pushed; see `assets/cv/README.md`. |
| Legal pages | `impressum/index.html`, `datenschutz/index.html`, then `legalPagesComplete` in `site-config.js` | Published without a postal address (owner's decision), so **not complete**: `legalPagesComplete` stays `false`. See "Legal pages" below. |
| Courses and grades | `assets/data/courses.json` | The single source for the Learning cards, strongest results, credits and dates. See "Academic figures" below and MAINTENANCE.md. |
| More from GitHub | `github` in `site-config.js` | Number of cards, pool size, opt-out topic (`portfolio-hide`), case-study repositories. |
| Visitor statistics | `analytics` in `site-config.js` | Off. See "Visitor statistics" below. |
| LinkedIn / GitHub / email | in the HTML of each page | `npm test` checks that they all match the confirmed URLs. |

## Visitor statistics (GoatCounter)

The site is prepared for [GoatCounter](https://www.goatcounter.com), a privacy-friendly, cookie-free counter. **It is switched off** and nothing is sent anywhere until you complete the steps below.

**What it records when active:** one visit per page with the clean path (`/`, `/projects/tic-tac-toe/` — never `?theme=`), plus these click events: `cv-download`, `outbound-linkedin`, `outbound-github`, `outbound-xing`, `source-<repository>` (project source links) and `contact-email`. Visitor numbers are never shown on the website.

**Safeguards built in:** it only runs when `enabled` is true, a valid site code is set and `legalPagesComplete` is true. Visitors are asked first (equal "Allow" / "No thanks" buttons, choice changeable on the privacy page). Browsers sending Do Not Track or Global Privacy Control are never counted. Local previews (`localhost`) are never counted.

### Setting it up

1. Finish the legal pages first (see below), then replace section 7 "Besucherstatistik" of `datenschutz/index.html` with the GoatCounter text below and fill in the retention period. `npm run check:release` blocks while statistics are enabled but the privacy page does not mention GoatCounter.
2. Create an account at <https://www.goatcounter.com/signup>. You choose a **site code** there, e.g. `rinell` → your dashboard is `https://rinell.goatcounter.com`. GoatCounter asks for an email address. Their terms say the hosted service is free for reasonable personal use.
3. In the GoatCounter settings, check how your dashboard can be viewed and keep it private. Leave **"Allow adding visitor counts on your website"** off (it is off by default).
4. In `assets/js/site-config.js`, set:
   ```js
   analytics: { enabled: true, goatcounterCode: 'rinell', requireConsent: true }
   ```
   The site code is public by design (it appears in the page). It is **not** a password.
5. Run `npm test` and `npm run check:release`, then deploy.
6. Read your numbers in the GoatCounter dashboard (choose the last 7 days as the period), or locally with `npm run stats`.

Privacy-page text to use when you switch statistics on (keep the `data-analytics-settings` element, which shows each visitor's choice and lets them change it):

```html
<h2>7. Besucherstatistik mit GoatCounter (nur mit Ihrer Einwilligung)</h2>
<p>Wenn Sie zustimmen, erfasse ich mit GoatCounter eine anonyme Besucherstatistik. Anbieter ist GoatCounter.com, betrieben von Martin Tournoij, Irland; die Daten werden laut Anbieter auf Servern der Hetzner Online GmbH in Finnland und Deutschland gespeichert. Das Zählskript wird erst nach Ihrer Einwilligung geladen.</p>
<p>Erfasst werden die aufgerufene Seite, die verweisende Seite, Browser, Betriebssystem, Bildschirmbreite, Sprache und das aus der IP-Adresse abgeleitete Land sowie Klicks auf den Lebenslauf, Profil- und Projektlinks und E-Mail-Links. GoatCounter setzt keine Cookies und speichert weder IP-Adresse noch vollständige Browserkennung; zur Erkennung wiederholter Aufrufe wird höchstens 8 Stunden eine Sitzungskennung im Arbeitsspeicher gehalten. Ich sehe nur zusammengefasste Zahlen.</p>
<p>Rechtsgrundlage ist Ihre Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG), die Sie jederzeit mit Wirkung für die Zukunft widerrufen können. Bei „Do Not Track“ oder „Global Privacy Control“ wird nichts erfasst. Speicherdauer: [festlegen].</p>
<div data-analytics-settings></div>
```

Check GoatCounter's current privacy policy (<https://www.goatcounter.com/privacy>) for changes before using the text. The section above matches its version of 8 June 2025.

Keep `requireConsent: true` unless you have confirmed that a consent prompt is not legally required for your setup. GoatCounter's own documentation says it "probably" does not need one, but explicitly says this is not legal advice.

### Private 7-day report on your computer (`npm run stats`)

1. In GoatCounter, open your username in the top menu → **API** and create a key that may read statistics.
2. Create a file `.env.local` in the repository folder containing one line:
   ```
   GOATCOUNTER_API_KEY=<your key>
   ```
   `.env.local` is git-ignored, and `npm test` / `npm run check:release` fail if a key ever appears in a tracked file.
3. Run `npm run stats` (or `npm run stats -- --days 30`). It prints visitors per page and the click events for the period. The key is never printed and never sent anywhere except GoatCounter's API.

## Legal pages (Impressum, Datenschutzerklärung)

`/impressum/` and `/datenschutz/` are linked from every page footer. Both pages are `noindex`, so search engines do not list them.

They are kept short and describe only what this site actually does: GitHub Pages hosting and access logs, email contact (Gmail), the design choice in local storage, no third-party resources, plain profile links, and no visitor statistics (switched off for the first release). They are not legal advice.

**Known gap (deliberate release exception, 2 December 2026):** the owner decided not to publish a residential address. The Impressum therefore gives only the name and an email address, and **does not meet** the address requirement of § 18 Abs. 1 MStV (a postal address at which legal documents can be served). The visible draft notes were removed for publication. `legalPagesComplete` stays `false`, so `npm run check:release` keeps reporting this as a blocker and visitor statistics cannot be switched on.

To close the gap: add a postal address that may be published to the Impressum, have both pages checked, then set `legalPagesComplete: true`. A yellow `<mark class="legal-todo" data-legal-todo>` marks any detail still to supply; `npm test` fails if the flag is true while such a marker remains.

## Academic figures

All academic content comes from **`assets/data/courses.json`**, read by `assets/js/academic.js` (the same code validates the file in Node for `npm run check:data`, the unit tests and the GitHub check):

- **Topic cards (Learning):** the six established categories with their passed modules (`"showInLearning": false` keeps the `languages` and `career` categories out of the cards). Category names use the language files when the category id is a translation key, otherwise English marked `lang="en"`.
- **Strongest results:** the five best German grades of all passed, graded entries (including graded language courses), best first. The ranking over all grades happens locally in `npm run grades`; the page shows the five published numbers. Equal grades: baseline entries before newer ones (a new grade only enters by being better), then more credits, then module code, independent of file order. Failed, in-progress and pass-only (`"pass"`) entries are never ranked.
- **View all courses:** a closed `<details>` under the academic record lists every passed entry (compulsory, then additional) with semester and credits, without grades.
- **Identity and baseline:** each entry has its transcript module `code` (unique; a repeated code is rejected, so an edit can never add credits twice). Entries with `"baseline": true` are exactly those of the latest official transcript; their number, compulsory count, graded and pass-only counts and credit sum must equal `official.entries`, `compulsory`, `graded`, `passOnly` and `ects` (checked).
- **Credits:** `official.ects` plus the credits of passed entries without `baseline` ("added since"). When a new transcript arrives, the `official` numbers are updated and the new entries marked `baseline`, which moves their credits into the official total.
- **Average:** always `official.average`, never recalculated from the file (the university's weighting is not reproduced here). New results are labelled "new", with a note that the official average does not include them.
- **Dates:** "Figures as of …" and Classic's "ECTS Earned · …" come from `official.date`, formatted for each language (ChiShona keeps English month names, as its translation does).

`index.html` keeps a dated snapshot of these figures (November 2026). Only visitors without JavaScript see it, or everyone if the data file cannot be loaded or is broken. Invalid single courses are left out, with the reason in the browser console and in `npm run check:data`. `npm run check:release` reminds you when the official figures are more than 6 months old.

The data file holds the 26 passed entries of the Transcript of Records of 23 November 2026, as verified by the owner: 21 compulsory modules (107 ECTS) and 5 additional entries (16 ECTS), 22 graded and 4 pass-only, 123 ECTS, official average 2.0. **Grade privacy:** the repository and `courses.json` are public, so the file contains only the numbers of the five highlighted results. The other 17 graded entries say `"graded"`; their numbers live in the git-ignored `private/grades.json` and are used only by `npm run grades` (`scripts/grades.mjs`), which ranks all grades locally and writes the new top five into `courses.json`. The validator rejects more than five number grades. The transcript itself and the student registration number are never committed.

Private working files (transcripts, old CVs, CV drafts, legal notes) belong in `private/`, which is git-ignored. The repository is public, so never commit an official transcript.

## Brand / logo

- `assets/brand/rtm-logo.svg`: RTM lettermark (navy `#12345B` letters, red `#C7373D` accent on the R's leg).
- `assets/brand/rtm-icon.svg`: favicon (same mark, reversed on navy). `rtm-icon-32.png` is the PNG fallback and `rtm-icon-180.png` the Apple touch icon; regenerate both with `npm run render:icons`.
- The header uses an inline copy of the same mark so its colours can adapt. The dark Classic theme uses a lighter blue `#8CBDF5` and red `#FF5A5F` so the mark stays legible.
- **To use a different logo file:** place it in `assets/brand/` and replace the `<svg class="rtm-logo">…</svg>` inside `<a class="brand">` on each page with `<img src="assets/brand/your-logo.svg" alt="" class="rtm-logo">` (`../../assets/…` on project pages). Keep the link's `aria-label`. Use a transparent SVG or PNG, not a screenshot with a background.

## Projects and case studies

Each featured project has a static page under `projects/<slug>/index.html`. Cards on the home page link there, not straight to GitHub.

To add a project:

1. Copy an existing `projects/<slug>/` folder and edit its text and metadata.
2. Add a card in the `project-grid` in `index.html`, linking to `projects/<new-slug>/`.
3. Run `npm test` to catch broken links.

**Screenshots:** put real images in `projects/<slug>/media/` (e.g. `screenshot-1.webp`, ideally ≤ 200 KB, 1600 px wide) and add them to the case study with descriptive `alt` text. The illustrations on the home-page cards are decorative drawings, not product screenshots.

### Where the project screenshots come from

The images in `projects/vulnerability-dashboard/media/` and `projects/tic-tac-toe/media/` are **real screenshots of the applications running locally**, taken in November 2026 from the public repositories:

- **Vulnerability Dashboard:** run with SQLite, then filled by uploading the sample reports in the repository's own `tests/fixtures/samples.py` through the app's `/upload` endpoint. No real scan data is shown.
- **Tic-Tac-Toe:** run with `npm run dev:server`. The browser played X and a second WebSocket client played O. (`npm start` after `npm run build` currently serves an error page because the compiled server looks for `dist/dist/client`.)

The cards on the home page use decorative illustrations, not screenshots.

Case-study text only states what the public repositories document.

### Adding your own role and lessons learned

Each case study contains a commented-out block marked `OWNER CONTENT` just above the buttons at the end.
To publish it, delete the `<!-- OWNER CONTENT …` line and the closing `-->`, then replace each `[bracketed]`
instruction with your own words. It is styled as first-person content ("In my own words").
`npm test` fails if a visible owner section still contains a bracketed instruction or "…", so template
text can never be published by accident. For group projects, add your own verified contribution where the `<!-- OWNER: … -->` comment marks the spot.

## Fonts

All fonts are served from `assets/fonts/` (`assets/css/fonts.css`), so visitors' browsers never contact Google. A Munich court (LG München I, 3 O 17493/20) ruled that loading Google Fonts from Google's servers without consent unlawfully disclosed visitors' IP addresses. To refresh the files run `npm run fetch:fonts` (Latin and Latin-extended subsets, SIL Open Font License).

## File layout

```
index.html                 home page (one document, four designs)
projects/*/index.html      case studies (projects/*/media: real screenshots)
impressum/, datenschutz/   legal pages (German; incomplete without a postal address, legalPagesComplete stays false)
404.html                   GitHub Pages "not found" page (root-absolute paths)
assets/css/base.css        shared: content switching, logo, Appearance dialog, mobile menu
assets/css/editorial.css   Thoughtful, Modern, Creative
assets/css/classic.css     Classic (original design, values carried over from the first version)
assets/css/case-study.css  case-study pages, all themes
assets/js/site-config.js   owner settings
assets/js/theme.js         theme selection (runs before first paint)
assets/js/site.js          dialog, menu, CV/XING, mail composer, reveal effects
assets/js/analytics.js     GoatCounter loader + consent (off unless fully configured)
assets/js/academic.js      courses.json → Learning cards, strongest results, credits (validation shared with Node)
assets/js/github-projects.js  "More from GitHub": eligibility, ranking, weekly rotation, safe rendering
assets/data/courses.json   the single source for academic results (see MAINTENANCE.md)
scripts/check-data.mjs     npm run check:data · scripts/grades.mjs  npm run grades (private grades → public top five)
tests/fixtures/github-repos.json  public repository list used to answer the GitHub API in tests
.github/workflows/check.yml  checks every push on GitHub (data, translations, unit tests)
MAINTENANCE.md             owner guide for routine updates
assets/css/fonts.css       self-hosted fonts (generated) · assets/fonts/*.woff2
scripts/serve.mjs          local preview server
scripts/release-check.mjs  npm run check:release · scripts/analytics-report.mjs  npm run stats
tests/                     npm test + npm run test:browser
.nojekyll                  tells GitHub Pages to serve files as-is (no Jekyll processing)
```

Theme-specific wording uses `data-for="…"`, e.g. `<span data-for="classic">…</span>` only shows in Classic. Elements without `data-for` show in every design.

## Deploying

Work happens on a feature branch. Nothing is live until it is merged into `main`.

```bash
git push -u origin <feature-branch>
gh pr create --base main --title "<title>" --body-file <description>
# review → merge → GitHub Pages publishes main automatically
```

## Known limitations

- Visitors with JavaScript disabled see the design named in the `<html data-theme>` attribute, and the Appearance button is hidden.
- The Classic contact form opens the visitor's own email app (`mailto:`). Nothing is sent by the website itself.
- All seven font families are declared on every page, but browsers only download the files the active design uses (served from this site).
- "More from GitHub" is loaded by the visitor's browser from GitHub's public API when the section comes near the screen (described in the privacy policy, section 6). Without a token GitHub allows 60 requests per hour per IP address; beyond that, or offline, no cards are shown, only a note and the GitHub profile link (no saved copy, so a repository hidden with `portfolio-hide` can never reappear from an old list).
- Visitors without JavaScript see the dated academic snapshot written in `index.html`, not newer entries from `courses.json`.
- Visitor statistics are prepared but off; see "Visitor statistics". Ad blockers may block GoatCounter, so numbers are a lower bound.
