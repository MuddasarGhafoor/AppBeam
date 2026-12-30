import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

/** An entry of "plugins" in app.json: a library that changes Android settings, with or without options. */
export type Plugin = string | [string, ...unknown[]];

export type Project = {
  root: string;
  name: string;
  slug: string;
  version: string;
  android: { package?: string; versionCode?: number };
  /** Major Expo SDK version, for example 58. Null when Expo is not installed yet. */
  sdk: number | null;
  dependencies: Record<string, string>;
  plugins: Plugin[];
  installed: boolean;
  packageManager: 'pnpm' | 'yarn' | 'bun' | 'npm';
};

export const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

export function detectPackageManager(root: string): Project['packageManager'] {
  // A lockfile may live in a parent folder when the project is part of a workspace.
  for (let dir = root; ; dir = path.dirname(dir)) {
    const has = (file: string) => fs.existsSync(path.join(dir, file));
    if (has('pnpm-lock.yaml')) return 'pnpm';
    if (has('yarn.lock')) return 'yarn';
    if (has('bun.lock') || has('bun.lockb')) return 'bun';
    if (has('package-lock.json')) return 'npm';
    if (path.dirname(dir) === dir) return 'pnpm';
  }
}

/** The package.json of an installed dependency, or null when it is not installed. */
export function installedPackage(root: string, name: string): { dir: string; json: any } | null {
  for (let dir = root; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) {
      return { dir: candidate, json: readJson(path.join(candidate, 'package.json')) };
    }
    if (path.dirname(dir) === dir) return null;
  }
}

export function readProject(folder: string): Project {
  const root = path.resolve(folder);
  const file = path.join(root, 'package.json');
  if (!fs.existsSync(file)) {
    throw new Error(
      `There is no project in ${root}.\n  Open a mobile project's folder first, or make one with: beam new my-app`
    );
  }
  const pkg = readJson(file);
  const dependencies: Record<string, string> = { ...pkg.dependencies };
  if (!dependencies.expo) {
    const other = dependencies['react-native']
      ? 'This is a React Native project without Expo. AppBeam needs Expo: https://docs.expo.dev/bare/installing-expo-modules/'
      : dependencies.next
        ? 'This is a Next.js project, not a mobile one. Run it with: pnpm run dev'
        : 'This is not a mobile (Expo) project.';
    throw new Error(`${other}\n  To make a new mobile project: beam new my-app`);
  }

  const expo = installedPackage(root, 'expo');
  const sdk = expo ? Number.parseInt(expo.json.version, 10) : null;

  let name = pkg.name ?? path.basename(root);
  let slug = name;
  let version = pkg.version ?? '1.0.0';
  let android: Project['android'] = {};
  let plugins: Plugin[] = [];
  if (expo) {
    // Expo's own reader, so app.json and app.config.ts both work.
    const require = createRequire(path.join(root, 'package.json'));
    const { getConfig } = require('expo/config');
    try {
      const { exp } = getConfig(root, { skipSDKVersionRequirement: true });
      name = exp.name ?? name;
      slug = exp.slug ?? slug;
      version = exp.version ?? version;
      android = exp.android ?? {};
      plugins = exp.plugins ?? [];
    } catch (error) {
      const reason = (error as Error).message;
      // "expo install" adds Stripe without the options it cannot do without.
      const fix = reason.includes('merchantIdentifier')
        ? 'In app.json, under plugins, write Stripe like this: ["@stripe/stripe-react-native", { "merchantIdentifier": [], "enableGooglePay": false }]'
        : 'Look at app.json or app.config.';
      throw new Error(`Expo cannot read this project's settings: ${reason}\n  ${fix}`);
    }
  }

  return {
    root,
    name,
    slug,
    version,
    android,
    sdk,
    dependencies,
    plugins,
    installed: expo !== null && installedPackage(root, 'react-native') !== null,
    packageManager: detectPackageManager(root),
  };
}
