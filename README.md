# Rinell Masango — Portfolio

Personal portfolio, published at **https://t1n3ll.github.io/** with GitHub Pages (from the `main` branch, root folder).
Plain HTML, CSS and JavaScript: no framework, no build step, no runtime dependencies.

The same content can be viewed in **four designs**:

| Key          | Design                                                                 |
|--------------|------------------------------------------------------------------------|
| `thoughtful` | Warm editorial: split hero with illustration, card grid, Fraunces serif |
| `modern`     | Engineering spec sheet: navy grid hero with a profile panel, numbered project index, table grids, Space Grotesk |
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
npm run audit:contrast   # WCAG AA text-contrast check of every theme (home + case studies)
npm run screenshots      # review package: every theme at 1440 / 390 / 320 px → qa-screenshots/index.html
npm run render:icons     # re-render the PNG favicons after changing assets/brand/rtm-icon.svg
```

`test:browser` looks for Edge or Chrome in the usual places. Set `BROWSER=/path/to/chrome` if it cannot find one.

## How the design switch works

- `assets/js/site-config.js` holds the **published default** plus other owner settings. It is the only file you normally edit.
- `assets/js/theme.js` runs in `<head>` before the page is drawn, so there is no flash of the wrong design. It decides which design to show in this order:
  1. `?theme=…` in the URL (a shared link always wins)
  2. a design opened from a link earlier in the same tab, so it survives visiting a case study and coming back
  3. the visitor's own choice (saved in their browser's `localStorage`, key `rinell-portfolio-theme`)
  4. `defaultTheme` from `site-config.js`
- The **Appearance** button opens the design picker. It changes only what that visitor sees. It is **not** an admin panel and cannot change the site for anyone else.
  - "Copy link to this design" copies the current URL with `?theme=…`.
  - "Use published default" removes the visitor's saved choice and the `?theme` parameter.
  - Picking a design while on a `?theme=` link also updates the URL, so a refresh keeps the new choice.

### Change the published default (for everyone)

1. Edit `defaultTheme` in `assets/js/site-config.js`, e.g. `defaultTheme: 'classic'`.
2. Optional: change `data-theme="thoughtful"` on the `<html>` tag of each page to match. This only matters for visitors with JavaScript disabled.
3. Commit, open a PR, merge to `main`. GitHub Pages redeploys within a minute or two.

Visitors who already picked a design themselves keep their own choice until they press "Use published default".

## Owner settings

| What | Where | Notes |
|------|-------|-------|
| XING profile | `xingUrl` in `assets/js/site-config.js` | Paste the full `https://www.xing.com/profile/…` URL. While it is empty, **no XING link is shown anywhere**. |
| CV download | put the PDF at `assets/cv/Rinell-Masango-CV.pdf` | The "Download CV" buttons (hero, contact) appear automatically once the file is deployed. Until then they stay hidden. **The file is public** once pushed; see `assets/cv/README.md`. |
| LinkedIn / GitHub / email | in the HTML of each page | `npm test` checks that they all match the confirmed URLs. |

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

## File layout

```
index.html                 home page (one document, four designs)
projects/*/index.html      case studies
404.html                   GitHub Pages "not found" page (root-absolute paths)
assets/css/base.css        shared: content switching, logo, Appearance dialog, mobile menu
assets/css/editorial.css   Thoughtful, Modern, Creative
assets/css/classic.css     Classic (original design, values carried over from the first version)
assets/css/case-study.css  case-study pages, all themes
assets/js/site-config.js   owner settings
assets/js/theme.js         theme selection (runs before first paint)
assets/js/site.js          dialog, menu, CV/XING, mail composer, reveal effects
scripts/serve.mjs          local preview server
tests/                     npm test + npm run test:browser
.nojekyll                  tells GitHub Pages to serve files as-is (no Jekyll processing)
```

Theme-specific wording uses `data-for="…"`, e.g. `<span data-for="classic">…</span>` only shows in Classic. Elements without `data-for` show in every design.

## Deploying

Work happens on a feature branch. Nothing is live until it is merged into `main`.

```bash
git push -u origin feat/portfolio-four-themes
gh pr create --base main --title "Four-theme portfolio" --body-file <description>
# review → merge → GitHub Pages publishes main automatically
```

## Known limitations

- Visitors with JavaScript disabled see the design named in the `<html data-theme>` attribute, and the Appearance button is hidden.
- The Classic contact form opens the visitor's own email app (`mailto:`). Nothing is sent by the website itself.
- Fonts load from Google Fonts. All seven families are requested on every page, but browsers only download the files the active design uses.
- No analytics are installed. If a privacy-friendly tool such as GoatCounter is added later, update the site's privacy information first.
