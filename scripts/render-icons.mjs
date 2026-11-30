// Re-render the PNG favicon fallbacks from assets/brand/rtm-icon.svg (run after changing the logo).
//   node scripts/render-icons.mjs
import { writeFileSync } from 'node:fs';
import { launch } from '../tests/lib/browser.mjs';

const OUTPUTS = [
  { file: 'assets/brand/rtm-icon-32.png', size: 32, transparent: true },
  { file: 'assets/brand/rtm-icon-180.png', size: 180, transparent: false } // Apple touch icon: full-bleed, iOS rounds it
];

const b = await launch();
try {
  await b.viewport(400, 400);
  for (const o of OUTPUTS) {
    await b.send('Emulation.setDefaultBackgroundColorOverride', o.transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
    const style = o.transparent ? '' : 'background:#12345B;';
    await b.go('/404.html');
    await b.evaluate(`(async () => {
      document.head.innerHTML = '';
      document.body.setAttribute('style', 'margin:0;${style}');
      document.body.innerHTML = '<img src="/assets/brand/rtm-icon.svg" width="${o.size}" height="${o.size}" style="display:block">';
      await document.querySelector('img').decode();
      return true; })()`);
    const shot = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: o.size, height: o.size, scale: 1 } });
    writeFileSync(o.file, Buffer.from(shot.data, 'base64'));
    console.log('wrote', o.file);
  }
} finally { await b.close(); }
