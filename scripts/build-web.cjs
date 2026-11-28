/*
  Builds MasterPOS (../masterpos) for the desktop and copies it into ./app.
  Same code as the mobile app; EXPO_PUBLIC_DESKTOP=1 switches on the desktop look (masterpos/theme.js).
*/
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', '..', 'masterpos');
const OUT = 'dist-desktop';
const APP = path.resolve(__dirname, '..', 'app');

if (!fs.existsSync(path.join(SRC, 'package.json'))) {
  console.error(`MasterPOS not found at ${SRC}`);
  process.exit(1);
}

const env = {
  ...process.env,
  EXPO_PUBLIC_DESKTOP: '1',
  EXPO_PUBLIC_PRIMARY_COLOR: '#0e7a54',
  EXPO_PUBLIC_ACCENT_COLOR: '#0e7a54',
};

console.log('Building MasterPOS for the desktop…');
fs.rmSync(path.join(SRC, OUT), { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir ${OUT} --clear`, { cwd: SRC, env, stdio: 'inherit' });

fs.rmSync(APP, { recursive: true, force: true });
fs.cpSync(path.join(SRC, OUT), APP, { recursive: true });
// The desktop window's title
const index = path.join(APP, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(/<title>[^<]*<\/title>/, '<title>MasterPOS</title>'));
console.log(`Done: ${APP}`);
