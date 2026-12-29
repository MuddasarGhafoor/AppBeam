// Stripe and the web view both share files as "<app>.fileprovider", and Android keeps only the
// first of the two. Giving both the same list of folders makes either one work for both, so
// taking a photo inside a web view keeps working.
const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const paths = `<?xml version="1.0" encoding="utf-8"?>
<paths>
  <external-path name="shared" path="." />
  <cache-path name="stripe_exports" path="stripe-exports/" />
</paths>
`;

module.exports = (config) =>
  withDangerousMod(config, ['android', (mod) => {
    const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(folder, { recursive: true });
    for (const name of ['file_paths.xml', 'file_provider_paths.xml']) fs.writeFileSync(path.join(folder, name), paths);
    return mod;
  }]);
