# Maintaining the portfolio

A practical guide for routine updates. Almost everything can be done in the browser on github.com, without installing anything. The one exception is **entering a grade number**, which uses a small helper on your own computer so that only your five strongest grades are ever published.

| I want to… | Edit this | Section |
|---|---|---|
| Add a module or enter a grade | `assets/data/courses.json` (grade numbers: `npm run grades` on your computer) | [Courses and grades](#courses-and-grades) |
| Record a new official transcript | `assets/data/courses.json` | [A new official transcript](#a-new-official-transcript) |
| Show a new project | Nothing on the site: the new GitHub repository itself | [Adding a project](#adding-a-project) |
| Hide a repository from the site | The repository's topics on GitHub | [Hiding a repository](#hiding-a-repository) |
| Replace my CV | `assets/cv/Rinell-Masango-CV.pdf` | [Replacing the CV](#replacing-the-cv) |
| Change the default design or language | `assets/js/site-config.js` | [Default design and language](#default-design-and-language) |
| See visitor numbers | GoatCounter (not set up yet) | [Visitor statistics](#visitor-statistics) |
| Check that a change went live | Pull request + Actions tab | [The safe way to change anything](#the-safe-way-to-change-anything) |

---

## The safe way to change anything

The website is published from the `main` branch: **anything that reaches `main` goes live**, whether or not it is correct. The check "Check site data and tests" reports mistakes, but it does **not** stop a direct commit to `main` from being published. So make every change on a separate branch first and merge it only after the check is green.

1. **Edit on a new branch.** Open the repository (<https://github.com/T1N3LL/T1N3LL.github.io>), go to the file and click the **pencil icon** ("Edit this file"). Make your change and click **Commit changes…**. In the window, choose **Create a new branch for this commit and start a pull request**, give the branch a short name (e.g. `add-software-testing-grade`) and click **Propose changes**.
2. **Open the pull request.** On the next page, click **Create pull request**.
3. **Wait for the check.** At the bottom of the pull request, **Check site data and tests** runs (about a minute).
   - Green ✓: everything is valid.
   - Red ✗: click **Details**, then the red step, to read the exact message (it names the course and the field). To fix it, open the **Files changed** tab, click **⋯ → Edit file**, correct the line and commit to the same branch. The check runs again.
4. **Merge.** When the check is green, click **Merge pull request → Confirm merge**, then **Delete branch**.
5. **Check the deployment.** Open the **Actions** tab. **pages build and deployment** publishes the site; it is separate from the check. When it shows a green ✓ (usually 1–2 minutes), the change is live. (The repository page also shows it under **Deployments → github-pages**.)
6. **Look at the live page.** Open <https://t1n3ll.github.io/> and reload with **Ctrl + F5** (Mac: **Cmd + Shift + R**). GitHub may serve the old version for up to 10 minutes.

If something went wrong after merging, open the merged pull request and click **Revert**. GitHub creates a new pull request that undoes it; merge that one.

**Optional: make the check required.** Under **Settings → Rules → Rulesets → New branch ruleset** (or **Settings → Branches → Add branch protection rule**), target the `main` branch and turn on **Require a pull request before merging** and **Require status checks to pass**, then add the check named **check**. (It only appears in the list after it has run once, e.g. on your first pull request.) GitHub then refuses to merge while the check is red, and nobody can commit straight to `main`. This is a repository setting only you should change; it has not been switched on for you.

---

## Courses and grades

**Privacy first:** `assets/data/courses.json` is public, both on the website and in the repository's history. Only the numbers of your **five strongest results** are in it. Every other graded module says `"graded"`, and its number stays in **`private/grades.json` on your own computer**. Git ignores that file, so it is never uploaded. **Never type a grade number into `courses.json` on GitHub:** even on a branch that you never merge, it would stay readable in the public history.

| Task | Where |
|---|---|
| Add a new module (name, code, semester, credits) | GitHub web editor ✓ |
| Correct a name, semester, category or credits | GitHub web editor ✓ |
| Enter or change a **grade number** | **Your computer**, with `npm run grades` |
| Record a new official transcript (`"official"` numbers, `"baseline"`) | GitHub web editor ✓ (grade numbers via `npm run grades`) |

### 1. Add the module (GitHub web editor is fine)

Following [the safe way](#the-safe-way-to-change-anything), open `assets/data/courses.json`, go to the **end of the `"courses"` list**, put a comma after the last `}` and paste a new entry before the closing `]`:

```json
    { "code": "7122047", "name": "Software Testing", "type": "compulsory", "category": "software-engineering-architecture", "semester": "Winter26/27", "status": "passed", "grade": "graded", "ects": 5 }
```

| Field | What to enter |
|---|---|
| `code` | The module code from the transcript, **in quotes**, e.g. `"7122047"`. Its identity: one entry per code. |
| `name` | The official module name, as on the transcript (shown in English on every language version). |
| `type` | `"compulsory"` or `"additional"`. |
| `category` | Where it appears on the homepage: `programming-data-structures`, `software-engineering-architecture`, `web-design-multimedia`, `systems-hardware`, `data-theory`, `tools-business`. Language courses use `languages`, career courses `career`; these appear only under "View all courses". |
| `semester` | As on the transcript: `"Winter26/27"` or `"Summer27"`. |
| `status` | `"passed"` (failed or in-progress entries are possible but are never shown). |
| `grade` | **`"graded"`** for a module with a grade (the number is entered separately, below), or `"pass"` for a module passed without a grade. |
| `ects` | The credits, e.g. `5`. |
| `focus` | Optional. A short hint shown in brackets on the homepage, e.g. `"Java"`. |
| `baseline` | **Leave this out for new results.** It marks entries of the official transcript (see below). |

The module now appears on the site with its credits ("123 confirmed in November 2026, 5 added since"). It isn't ranked yet.

### 2. Enter the grade (on your computer)

Needs [Node.js](https://nodejs.org) (any current version) and a copy of the repository (**Code → Open with GitHub Desktop**, or `git clone`), with your `private/grades.json` in it. In a terminal in the repository folder:

```bash
git pull                                 # get the module you added on GitHub
npm run grades -- set 7122047 1.3        # module code, grade (1,3 also works)
```

The helper stores the grade **only** in `private/grades.json`. Then it ranks **all** your grades and rewrites `courses.json` so that it contains exactly the numbers of the new top five. Everything else, including a grade that has just dropped out of the top five, becomes `"graded"`. It prints the new top five and checks the file.

Then publish the change: commit `courses.json` on a new branch and open a pull request. With GitHub Desktop: **Current branch → New branch**, commit, **Publish branch**, **Create Pull Request**. Then continue with step 3 of [the safe way](#the-safe-way-to-change-anything). If your grade is not among the five best, `courses.json` doesn't change and there is nothing to publish.

**How the top five work**
- The five best grades of all graded entries, including graded language courses (1.0 = best). Pass-only entries never count.
- A new grade that is better than one of the five takes its place. The weakest drops out of the public file and becomes `"graded"` again.
- **Equal grades:** entries of the official transcript come first, so a new grade only enters by being better. Then more credits, then the lower module code.
- **The average is never recalculated.** It stays the official 2.0 of November 2026, with a note that newer results are not included, until you enter a new official average.

**Changing a grade** (e.g. after a retake): `npm run grades -- set <code> <new grade>`. Never add a second entry for the same code; the check rejects it, so credits are never counted twice.

**Keep `private/grades.json` safe.** It is the only complete list of your grades in this project. Back it up privately (not in the repository). If it is lost, re-enter the grades from your transcript with `npm run grades -- set`. The helper refuses to change `courses.json` while the file is missing or any graded course has no recorded number, and lists the missing ones, so it never ranks from incomplete data.

**Typical messages**
- `Privacy: courses.json contains 6 number grades…` A grade number was typed into the file. Change it back to `"graded"` and use `npm run grades`.
- `→ code: "7122043" is already course #19…` That module is already there: change it instead.
- `→ semester: "WiSe 2026/27" must be written as on the transcript, e.g. "Winter26/27"`
- `courses.json is not valid JSON at line 31, column 5` Usually a missing or extra comma. While the file is broken, the site shows the figures written into the page itself (as of November 2026).

---

## A new official transcript

When a new Transcript of Records arrives, update the file so the official figures and the entries agree again (GitHub web editor is fine):

1. In `"official"`, enter the new `date` (YYYY-MM-DD), `average`, `ects`, `entries` (all passed entries), `compulsory`, `graded` and `passOnly` exactly as on the transcript.
2. Add `"baseline": true` to every entry the new transcript contains, including the results you had added since the last one. Add any module still missing (with `"graded"` or `"pass"`).
3. If any grade number differs from what you recorded, correct it on your computer with `npm run grades -- set <code> <grade>`.
4. Open the pull request. The check compares the entries marked `"baseline": true` with the official numbers and names any difference, e.g. "contain 127 ECTS, but official → ects is 128". Nothing is counted twice: once a result is part of the baseline, it is included in the official total and no longer "added since".

Keep the transcript itself, your student registration number and other personal details out of the repository.

---

## Adding a project

The section **More from GitHub** (below the four case studies) fills itself from your public GitHub repositories. To make a new repository a good candidate:

1. Make it **public** and push some code (GitHub then detects its main language).
2. Add a **description**: on the repository page, click the ⚙ next to **About**, write one clear sentence, save.
3. Don't archive it and don't create it as a fork (forks are left out).

**How the selection works**
- Left out: forks, archived, empty and private repositories, the four case-study repositories, the portfolio itself, and anything with the topic `portfolio-hide`.
- Ranked: repositories with a description and a language first, then by most recent push, then by stars, then by name.
- The 8 best-ranked repositories form the pool. **The most recently pushed one is always shown** (among those with a description and a language), so a new project with a description appears straight away. The other 3 places change every Monday, taking turns through the pool. Everyone sees the same selection in the same week.
- Each card shows the name, description, main language and a **View repository** link. Nothing else is claimed about the project.

The visitor's browser asks GitHub for the list when the section comes into view. If GitHub can't be reached (offline, or more than 60 requests in an hour from the same network), no cards are shown: a short note and the link to your GitHub profile remain. There is deliberately no saved copy, so a hidden repository can never reappear from an old list.

**A full case study** (like the four existing ones) is a bigger edit: copy a folder in `projects/`, adapt the text and its translations, add a card in `index.html`, and add the repository name to `featuredRepos` in `assets/js/site-config.js` so it isn't shown twice.

---

## Hiding a repository

On the repository's GitHub page, click the ⚙ next to **About**, add the topic **`portfolio-hide`** under **Topics** and save. It disappears from the site on the next page load (GitHub's list can be up to a minute old). Remove the topic to show it again. No change to the portfolio is needed.

Making a repository private or archiving it also hides it.

---

## Replacing the CV

1. Check the new PDF first: no date of birth, phone number, home address or other details you don't want public.
2. Name it exactly **`Rinell-Masango-CV.pdf`**.
3. On GitHub, open the folder `assets/cv`, click **Add file → Upload files** and drop the PDF in. Under the upload, choose **Create a new branch for this commit and start a pull request**, then continue as in [The safe way to change anything](#the-safe-way-to-change-anything). After merging, it replaces the old one.

The download buttons appear automatically whenever that file exists.

---

## Default design and language

Open `assets/js/site-config.js` and change:
- `defaultTheme`: `'thoughtful'`, `'modern'` (current default), `'creative'` or `'classic'`. Also change `data-theme="…"` on the first `<html>` line of each page and the `<meta name="theme-color">` value to the matching colour from `THEME_COLOR` in `assets/js/theme.js` (only used before JavaScript runs, or without it). `npm test` checks that they match.
- `defaultLanguage`: `'en'`, `'de'`, `'sn'`, `'fr'` or `'es'`.

Visitors who chose a design or language themselves keep their own choice.

The **More from GitHub** settings are in the same file under `github` (how many cards, pool size, the hide topic, the case-study repositories).

---

## Visitor statistics

**Status: switched off, and it must stay off for now.** The site only counts visitors when `legalPagesComplete` is `true` in `site-config.js`. That is deliberately `false`, because the Impressum has no postal address (*ladungsfähige Anschrift*). Don't set it to `true` to unlock statistics while that gap exists.

**Remaining steps, in order:**
1. Resolve the Impressum address requirement, have both legal pages checked, then set `legalPagesComplete: true`.
2. Create a free account at <https://www.goatcounter.com/signup> and choose a site code, e.g. `rinell`. Your **private dashboard** is then `https://rinell.goatcounter.com` (log in to view it; keep it private in its settings).
3. Replace section 7 "Besucherstatistik" of `datenschutz/index.html` with the GoatCounter text in `README.md` ("Visitor statistics") and fill in the retention period.
4. In `assets/js/site-config.js`, set `analytics: { enabled: true, goatcounterCode: 'rinell', requireConsent: true }` and merge the change.

**What you'll see in the dashboard** (choose "last 7 days"): visitors and page views per day, the most visited pages (each project page separately, e.g. `/projects/tic-tac-toe/`), and click events: `cv-download`, `outbound-linkedin`, `outbound-github` and `source-<repository>` for repository links. Only visitors who allow it are counted, so numbers are lower than the real total. Visitor numbers are never shown on the website. A text report is available with `npm run stats` (needs a GoatCounter API key in a local `.env.local` file; never commit it).

---

## Occasional housekeeping

- After each semester: add new modules to `courses.json` and record their grades with `npm run grades`. When a new transcript arrives, update its `"official"` block as described above.
- Before larger changes, on a computer with Node.js: `npm test` (quick checks), `npm run check:data`, `npm run check:release`. Technical details are in `README.md`.
