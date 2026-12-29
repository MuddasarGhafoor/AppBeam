// Writes down which native libraries this phone app contains, so the laptop
// command can warn when a project needs something that is not in here.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const phone = fileURLToPath(new URL('..', import.meta.url));
const target = fileURLToPath(new URL('../../laptop/src/phone-app.json', import.meta.url));
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const packages = {};
for (const name of Object.keys(read(`${phone}/package.json`).dependencies).sort()) {
  packages[name] = read(`${phone}/node_modules/${name}/package.json`).version;
}
const sdk = Number.parseInt(packages.expo, 10);
const { version } = read(`${phone}/app.json`).expo;
fs.writeFileSync(target, JSON.stringify({ version, sdk, packages }, null, 2) + '\n');
fs.writeFileSync(`${phone}/src/phone.json`, JSON.stringify({ sdk }) + '\n');
console.log(`AppBeam ${version}, Expo ${sdk}, ${Object.keys(packages).length} packages`);
