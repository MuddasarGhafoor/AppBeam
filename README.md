# AppBeam

Run a mobile project on your real phone with one command. No Android Studio, no emulator, no cable.

- **On the laptop:** `beam` in a project's folder starts it and opens a page with a browser preview, checks and messages.
- **On the phone:** the AppBeam app finds the project on the Wi-Fi. Tap it, and it runs like the real app. Changes show up as you save.

Works with Expo (React Native) projects on Android.

## Set up once

**Laptop** (needs Node.js 22.18 or newer, and pnpm)

```powershell
cd laptop
pnpm install
npm link
```

**Phone**

Open the Releases page of this repository on the phone, download `appbeam.apk` and open it. Android asks once to allow installing apps from the browser. If Android says the app is not compatible, the phone is an older 32-bit one: use `appbeam-32bit.apk`.

When a newer version is out, AppBeam's home screen shows it with a download button.

## Use it

```powershell
beam new my-app
cd my-app
beam
```

| Command | What it does |
| --- | --- |
| `beam` | Runs the project in this folder |
| `beam new my-app` | Makes a new project |
| `beam add` | Puts this project's missing libraries into the phone app |
| `beam doctor` | Checks the project and the laptop without running |
| `beam --clear` | Runs with an empty cache, for strange errors after changing packages |

While it runs: `r` reload, `m` phone menu, `o` open the page, `q` quit.

## When the phone does not find the project

1. Both devices must be on the same Wi-Fi. Guest, hotel and office networks often keep devices apart. The phone's own hotspot always works: connect the laptop to it.
2. Scan the code on the page, or type the address shown next to "Phone".
3. Run `beam doctor`. It checks the Windows firewall too.

## Limits

- Android only for now. Putting your own app on an iPhone needs a Mac or a paid Apple developer account.
- JavaScript and TypeScript projects made with Expo. Not Flutter or Kotlin.
- Libraries with native code must be inside the phone app. Expo Go has the same limit. AppBeam has nearly everything Expo Go has, and more, such as Stripe and Skia (see `phone/package.json`). `beam` warns when a project uses one that is missing, and `beam add` puts it in. A project's own patches to such a library's native code have no effect here.
- Plain React Native projects have to be moved to Expo first.
- One Expo version at a time, now Expo 58.
- All projects opened in AppBeam share its storage and permissions. Two projects that save under the same key see each other's data.
- Reminders and other notifications made on the phone work. Push notifications from a server and a project's own icon and splash screen need a build of that project itself.
- `expo-updates` is inside, so projects that use it open normally. Expo does not run updates in a development app: to see one arrive, build the project itself.
- Maps stay empty until AppBeam has a Google key, see below.
- In Android's share menu the entry is called AppBeam. What you share goes to the project that is open, or to the next one you open.

## Add a native library

Install it in your project first, then run this in the project's folder:

```powershell
beam add
```

It finds every library the phone app does not have, adds the same version to `phone/`, copies the project's settings for it and raises AppBeam's version. If something does not fit, AppBeam is put back as it was. Settings that look like a key or password are never copied.

Then push. GitHub builds the new app in about 20 minutes. AppBeam's home screen then offers the new version. Install it over the old one.

## Show Google maps

`react-native-maps` and `expo-maps` need a key from Google. It is free for normal maps, but Google asks for a billing account.

1. In the [Google Cloud console](https://console.cloud.google.com/google/maps-apis), turn on "Maps SDK for Android" and make an API key.
2. Limit the key to "Maps SDK for Android", and to the Android app `app.appbeam` with the fingerprint `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. Anyone who downloads the app can read the key, so do not skip this.
3. On GitHub, open Settings > Secrets and variables > Actions, and add it as `GOOGLE_MAPS_API_KEY`.
4. Start the "Phone app" workflow again under Actions, and install the new app.

## New Expo version

```powershell
cd phone
pnpm exec expo install expo@latest --fix
pnpm run native-list
```

`patches/` holds one small change to `expo-dev-launcher`, so that "Go home" in the phone menu returns to AppBeam. pnpm says so if it no longer fits. Make it again with `pnpm patch expo-dev-launcher`.

## How it works

| Part | Job |
| --- | --- |
| `laptop/src/metro.ts` | Starts Expo's own server for the project |
| `laptop/src/announce.ts`, `mdns.ts` | Tells the Wi-Fi which project is running |
| `laptop/src/checks.ts` | Compares the project with the phone app, checks the firewall |
| `laptop/src/dashboard.ts`, `dashboard.html` | The page. Only this laptop can open it |
| `phone/modules/appbeam-nearby` | Finds announced projects (Kotlin) |
| `phone/App.tsx`, `phone/src` | The phone app's screens |
| `.github/workflows/phone-app.yml` | Builds the phone app on GitHub |

The phone app is an Expo development build. Expo's launcher loads the project, AppBeam replaces its home screen.

## Tests

```powershell
cd laptop
pnpm test
pnpm run typecheck
```

The same two commands work in `phone`.
