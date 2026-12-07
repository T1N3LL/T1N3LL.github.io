/*
 * Site configuration — the one file you normally edit.
 * After changing a value, commit and deploy (see README.md). Nothing here is secret.
 */
window.SITE_CONFIG = {
  /*
   * PUBLISHED DEFAULT DESIGN
   * What every visitor sees until they pick a design themselves or open a ?theme= link.
   * One of: 'thoughtful' | 'modern' | 'creative' | 'classic'
   * (If you change it, also update data-theme="…" on the <html> tag of each page,
   * and the <meta name="theme-color"> value, which are only used before or without JavaScript.)
   */
  defaultTheme: 'modern',

  /*
   * PUBLISHED DEFAULT LANGUAGE
   * What visitors see until they pick a language themselves or open a ?lang= link.
   * One of: 'en' | 'de' | 'sn' | 'fr' | 'es'  (English is written in the HTML; the others live in assets/i18n/)
   */
  defaultLanguage: 'en',

  /* Public address of the site, used for "Copy link to this design" when previewing from a local file. */
  siteUrl: 'https://t1n3ll.github.io/',

  /*
   * XING PROFILE
   * Paste your full public profile URL, e.g. 'https://www.xing.com/profile/First_Last'.
   * While this is empty, no XING link is shown anywhere on the site.
   */
  xingUrl: '',

  /*
   * CV DOWNLOAD
   * Put your PDF at this path (relative to the site root) and deploy.
   * The "Download CV" buttons only appear once the file actually exists on the server.
   * Set to '' to switch the feature off completely.
   */
  cvPath: 'assets/cv/Rinell-Masango-CV.pdf',
  cvFileName: 'Rinell-Masango-CV.pdf',

  /*
   * "MORE FROM GITHUB" (home page, below the four case studies) — see MAINTENANCE.md
   * New public repositories appear automatically; nothing here needs changing for that.
   *   user           your GitHub account
   *   show           how many repositories to show (3 or 4 suits the layout)
   *   poolSize       how many of the best-ranked repositories take turns, week by week
   *   hideTopic      add this topic to a repository on GitHub to keep it off the site
   *   featuredRepos  repositories that already have a case study (never repeated below them)
   *   enabled        false removes the section's live list (only the GitHub link remains)
   */
  github: {
    user: 'T1N3LL',
    show: 4,
    poolSize: 8,
    hideTopic: 'portfolio-hide',
    featuredRepos: ['vulnerability-dashboard', 'Tic-tac-toe', 'LIbrarySystem-inheritance-polymorphism', 'T1N3LL.github.io'],
    enabled: true
  },

  /*
   * LEGAL PAGES
   * Set to true only once /impressum/ and /datenschutz/ contain your real, final details
   * (no "ANGABE ERFORDERLICH" markers left). Analytics cannot run while this is false.
   */
  legalPagesComplete: false,

  /*
   * VISITOR STATISTICS (GoatCounter — privacy-friendly, no cookies)
   * Statistics are collected ONLY when all of these are true:
   *   - enabled is true
   *   - goatcounterCode is set (the public site code: for https://CODE.goatcounter.com use 'CODE')
   *   - legalPagesComplete (above) is true
   *   - the visitor agreed, while requireConsent is true
   *   - the visitor's browser does not send "Do Not Track" / "Global Privacy Control"
   * The site code is a public identifier, not a secret. NEVER put a GoatCounter API key in this
   * file or anywhere in the repository — see README "Visitor statistics".
   */
  analytics: {
    enabled: false,
    goatcounterCode: '',
    requireConsent: true
  }
};
