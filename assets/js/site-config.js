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
   * which is only used by visitors who have JavaScript turned off.)
   */
  defaultTheme: 'thoughtful',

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
  cvFileName: 'Rinell-Masango-CV.pdf'
};
