const fs = require('node:fs');
const value = process.env.KICK_GO_SERVER || '';
if (value) { const url = new URL(value); if (url.protocol !== 'https:' || url.username || url.password) throw Error('KICK_GO_SERVER must be a public HTTPS server URL'); }
fs.writeFileSync('web/shared/config.js', `window.KICK_GO_SERVER = ${JSON.stringify(value)};\n`);

// GitHub Pages has no server-side redirects. Keep queries and room fragments
// on the client, including when the site is mounted under a repository path.
for (const name of require('./pages').legacyPages) {
  fs.writeFileSync('web/' + name + '.html', `<!doctype html>
<html lang="ko"><meta charset="utf-8"><title>게임으로 이동</title>
<a href="./${name}/">게임 열기</a>
<script>location.replace('./${name}/' + location.search + location.hash)</script></html>
`);
}
