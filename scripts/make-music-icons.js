// Renders src/assets/music/icon.svg to the PNGs the /music home-screen button
// uses (icon-180.png for the iPad, 192 and 512 for the manifest). Run after
// changing the icon:  node scripts/make-music-icons.js
// Needs Chrome or Edge (CHROME_PATH if it is somewhere unusual).
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'
].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found: set CHROME_PATH');
const dir = path.join(__dirname, '..', 'src', 'assets', 'music');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
for (const size of [180, 192, 512]) {
  const html = path.join(os.tmpdir(), 'music-icon-' + size + '.html');
  fs.writeFileSync(html, '<!doctype html><style>html,body{margin:0;background:#1F4552}svg{display:block;width:' + size + 'px;height:' + size + 'px}</style>' + svg);
  const file = path.join(dir, 'icon-' + size + '.png');
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--window-size=' + size + ',' + size, '--screenshot=' + file, 'file:///' + html.split(path.sep).join('/')], { stdio: 'ignore' });
  console.log('wrote', path.relative(process.cwd(), file));
}
