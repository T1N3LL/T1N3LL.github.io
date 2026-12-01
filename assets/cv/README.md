# CV folder

The public CV lives here as **`Rinell-Masango-CV.pdf`** (the path is set by `cvPath` in `assets/js/site-config.js`).

- Once the file is deployed, the "Download CV" buttons appear automatically in all four designs (hero, menu, contact, footer, case-study pages). While it is missing, they stay hidden, so the site never shows a dead link.
- **Anything in this folder is public** once pushed, because the repository and GitHub Pages are public. The public copy leaves out the phone number, date of birth and marital status.

## Replacing the CV later

1. Export or edit the new PDF and remove details you do not want public.
2. Save it here under the same name, `Rinell-Masango-CV.pdf`, replacing the old file.
3. Run `npm test` and `npm run test:browser`, then commit and deploy.

No HTML, CSS or JavaScript has to change. To switch the feature off entirely, set `cvPath: ''` in `site-config.js`.

Private originals (with phone number and date of birth) belong in the git-ignored `private/cv/` folder, never here.
