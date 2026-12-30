// Monta o ZIP para o usuário: só o Node é necessário para usá-lo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const files = {};
const add = (from, name) => {
  let data = fs.readFileSync(from);
  // O Windows espera quebras CRLF nestes arquivos.
  if (/\.(cmd|txt)$/.test(name)) data = Buffer.from(data.toString('utf8').replace(/\r?\n/g, '\r\n'));
  files[`eletronica-pro/${name}`] = [data, { os: 3, attrs: (name.endsWith('.sh') ? 0o100755 : 0o100644) << 16 }];
};
for (const name of fs.readdirSync(path.join(root, 'pacote/arquivos'))) add(path.join(root, 'pacote/arquivos', name), name);
add(path.join(root, 'dist/servidor.mjs'), 'servidor.mjs');
for (const name of fs.readdirSync(path.join(root, 'dist/site'), { recursive: true })) {
  const from = path.join(root, 'dist/site', name);
  if (fs.statSync(from).isFile()) add(from, `site/${name.split(path.sep).join('/')}`);
}
const out = path.join(root, `eletronica-pro-${version}.zip`);
fs.writeFileSync(out, zipSync(files));
console.log(`${out} (${Math.round(fs.statSync(out).size / 1024)} kB, ${Object.keys(files).length} arquivos)`);
