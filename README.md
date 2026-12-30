<div align="center">

<img src="docs/logo.svg" alt="AppBeam logo" width="96" />

# AppBeam

**Run a mobile project on your real phone with one command.**

An Android app and a small command for the laptop. Type `beam` in an Expo (React Native) project and it shows up on the phone. Tap it, and it runs like the real app and updates as you save. No Android Studio, no emulator and no cable.

[![Download for Android](https://img.shields.io/badge/Download-for_Android-FFC62B?style=for-the-badge&logo=android&logoColor=black)](https://github.com/MuddasarGhafoor/AppBeam/releases/latest)

![Expo](https://img.shields.io/badge/Expo-58-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Kotlin](https://img.shields.io/badge/Kotlin-Wi--Fi_search-7F52FF?logo=kotlin&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22.18+-5FA04E?logo=nodedotjs&logoColor=white)
![Android](https://img.shields.io/badge/Android-7_or_newer-34A853?logo=android&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/Built_by-GitHub_Actions-2088FF?logo=githubactions&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-FFC62B)](LICENSE)

</div>

<p align="center">
  <img src="docs/screenshots/laptop.png" alt="The page on the laptop: the code to scan, a connected phone and two checks on the left, a preview of the project in the middle, the messages of the app on the right" width="100%" />
</p>

| Running now | Waiting for a project | A new version |
| :---: | :---: | :---: |
| ![The phone app with one running project and two opened before](docs/screenshots/phone-running.png) | ![The phone app explaining to run beam on the laptop](docs/screenshots/phone-looking.png) | ![The phone app with a card that offers a newer version](docs/screenshots/phone-new-version.png) |

## Table of contents

- [About](#about)
- [Install](#install)
- [Run a project](#run-a-project)
- [Features](#features)
- [How it works](#how-it-works)
- [More screenshots](#more-screenshots)
- [Making an app file](#making-an-app-file)
- [Adding a library](#adding-a-library)
- [Showing Google Maps](#showing-google-maps)
- [Troubleshooting](#troubleshooting)
- [Limits](#limits)
- [Privacy](#privacy)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Working on AppBeam](#working-on-appbeam)
- [Testing](#testing)
- [License](#license)

## About

Testing a mobile app usually starts with Android Studio, an emulator that slows the laptop down, or a cable and a list of settings. **AppBeam** makes it as short as starting a website: one command on the laptop, one tap on the phone.

It is made for Expo projects, and it runs on your own phone with its real camera, notifications, sensors and speed. The laptop also shows the project in the browser, next to simple checks that say what is wrong and how to fix it.

## Install

You do this once.

### On the phone

1. Open the [latest release](https://github.com/MuddasarGhafoor/AppBeam/releases/latest) on the phone and download `appbeam.apk`.
2. Open the file. Android asks once to allow installing apps from the browser.

> [!NOTE]
> If Android says the app is not compatible, the phone is an older 32-bit one. Use `appbeam-32bit.apk` instead.

### On the laptop

You need [Node.js](https://nodejs.org) 22.18 or newer. Then it is one command:

```powershell
npm install -g https://github.com/MuddasarGhafoor/AppBeam/releases/download/beam/beam.tgz
```

Run the same command again to update it. AppBeam is made and tested on Windows.

## Run a project

Connect the phone and the laptop to the same Wi-Fi, then run `beam` in the project's folder. No project yet? Make one first:

```powershell
beam new my-app
cd my-app
beam
```

Open AppBeam on the phone and tap the project.

| Command | What it does |
| --- | --- |
| `beam` | Runs the project in this folder |
| `beam new my-app` | Makes a new project with TypeScript and the browser preview |
| `beam add` | Adds this project's missing libraries to the phone app |
| `beam build` | Makes the app file of this project, see [Making an app file](#making-an-app-file) |
| `beam key` | Gives GitHub the key that signs this project's app |
| `beam doctor` | Checks the project and the laptop without running anything |
| `beam --clear` | Runs with an empty cache |
| `beam --port 8090` | Uses another port |
| `beam --pin` | Asks phones for a PIN. `--no-pin` stops that. |
| `beam --no-open` | Does not open the page in the browser |

While a project runs, these keys work in the terminal:

| Key | Action |
| --- | --- |
| <kbd>R</kbd> | Reload the app |
| <kbd>M</kbd> | Open the developer menu on the phone |
| <kbd>O</kbd> | Open the page on the laptop |
| <kbd>Q</kbd> | Stop |

## Features

### On the phone

| | |
| --- | --- |
| **Finds projects by itself** | Every project running on the Wi-Fi is listed with its name and laptop. Tap it to open it. |
| **Scan or type** | On networks that hide devices from each other, scan the code on the laptop or type the address. |
| **Updates as you save** | Changes show up in a moment, without starting the app again. |
| **Opened before** | Your last projects stay in the list, and it shows which ones are running. |
| **Several laptops** | Friends on the same Wi-Fi can all run `beam`. Every project is listed with its laptop, also when two have the same name. |
| **Updates itself** | A card shows what is new when a newer AppBeam is out. Tap **Update**, and Android asks once more before it installs. |

### On the laptop

| | |
| --- | --- |
| **Browser preview** | See the project in the size of an Android phone, an iPhone or a tablet, upright or turned. |
| **Checks** | Compares the project's Expo version and libraries with the phone app, and looks at the Wi-Fi and the Windows firewall. Every problem comes with its fix. |
| **Messages** | Errors and `console.log` from the phone, on the same page. Search them, or show only warnings or errors. |
| **PIN** | One switch keeps other people on the Wi-Fi out. The phone asks once and remembers, and the code to scan already has it. |
| **Room when you need it** | Both side panels and each part of them fold away, and the page remembers it. Light or dark. |
| **Your own app file** | `beam build` turns the project into an app to install or to send to the Play Store. |
| **Connected phones** | Shows which phones have the project open. Reload them or open their menu with one click. |

### Libraries

| | |
| --- | --- |
| **Ready to use** | More than 80 libraries are built in: camera, notifications, SQLite, encryption, maps, Stripe, Skia, 3D drawing and more. The [full list](phone/package.json) is in the phone app. |
| **One command for the rest** | `beam add` puts a missing library into AppBeam, in the version your project uses. |

## How it works

1. **Start.** `beam` starts Expo's own server for the project and announces it on the Wi-Fi.
2. **Find.** The phone app hears the announcement and lists the project.
3. **Open.** The phone loads the project's JavaScript from the laptop. The native code it needs is already inside AppBeam.
4. **Save.** Expo sends every change to the phone.

The phone app is an [Expo development build](https://docs.expo.dev/develop/development-builds/introduction/) with its own home screen. GitHub builds it, so the laptop needs no Android tools.

## More screenshots

<table>
  <tr>
    <td width="33%" valign="top" align="center">
      <img src="docs/screenshots/phone-address.png" alt="The window on the phone to type the address of a project" width="100%" />
      <p align="center"><b>Type the address</b><br /><sub>For networks where the phone cannot find the laptop</sub></p>
    </td>
    <td width="33%" valign="top" align="center">
      <img src="docs/screenshots/phone-pin.png" alt="The window on the phone to type the PIN of a project" width="100%" />
      <p align="center"><b>PIN</b><br /><sub>Only when the project asks for one</sub></p>
    </td>
    <td width="33%" valign="top" align="center">
      <img src="docs/screenshots/phone-dark.png" alt="The phone app in the dark theme" width="100%" />
      <p align="center"><b>Dark theme</b><br /><sub>Follows the phone</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="3" valign="top">
      <img src="docs/screenshots/laptop-dark.png" alt="The page on the laptop in the dark theme, with a PIN, a warning and an error among the messages, and a check that says a library is not built into the phone app" width="100%" />
      <p align="center"><b>PIN, errors and a missing library</b><br /><sub>The check names the library and says what to run</sub></p>
    </td>
  </tr>
</table>

## Making an app file

AppBeam is for testing while you build. When the project is ready, `beam build` makes a real app of it, with its own name and icon, that works without the laptop. The project has to be in a GitHub repository, because GitHub does the building.

1. Commit and push your work, then run `beam build` in the project's folder.
2. The first time, it makes a signing key and opens the page on GitHub where you paste it.
3. After about 20 minutes, scan the code in the terminal to download the app.

The files are under **Releases** in your repository: `.apk` to install on a phone and `.aab` for the Play Store. Your branches stay as they are, the build uses a branch of its own called `appbeam-build`.

> [!IMPORTANT]
> The key is saved in `.appbeam/keys` in your user folder. Keep a copy of it somewhere safe and never put it in a repository. Android only updates an app that has the same key, so without it you would have to start over as a new app.

Settings that are only in a `.env` file on the laptop do not reach GitHub. `beam build` lists the ones starting with `EXPO_PUBLIC_` and shows where to add them.

## Adding a library

Libraries written only in JavaScript always work. One with native code has to be inside the phone app, just like in Expo Go. When `beam` says a library is not built in:

1. Run `beam add` in the project's folder, with the `beam` of [your own copy](#working-on-appbeam) of AppBeam. It adds the missing libraries to `phone/`, with your project's settings for them, and raises AppBeam's version.
2. Push the change with the commands it shows. GitHub builds the new app in about 20 minutes.
3. Open AppBeam on the phone and tap **Update** on the card.

If a library does not fit, `beam add` puts everything back as it was.

> [!IMPORTANT]
> This changes your own copy of AppBeam. If the repository is not yours, fork it first and change the address in `phone/src/NewVersionCard.tsx` to your fork. Settings that look like a key or password are never copied, but look through the change before you push it.

## Showing Google Maps

`react-native-maps` and `expo-maps` stay empty until AppBeam has a key from Google. Normal maps are free, but Google asks for a billing account.

1. In the [Google Cloud console](https://console.cloud.google.com/google/maps-apis), turn on **Maps SDK for Android** and create an API key.
2. Limit the key to **Maps SDK for Android** and to this Android app:

   | | |
   | --- | --- |
   | **Package name** | `app.appbeam` |
   | **SHA-1 fingerprint** | The one `beam key` shows in the `phone` folder |

3. On GitHub, open **Settings > Secrets and variables > Actions** and save the key as `GOOGLE_MAPS_API_KEY`.
4. Under **Actions**, run the **Phone app** workflow again and install the new app.

> [!IMPORTANT]
> Anyone who downloads the app can read the key, so do not skip step 2.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| **The phone does not find the project** | Put both devices on the same Wi-Fi. Guest, hotel and office networks often keep devices apart: scan the code, or connect the laptop to the phone's hotspot. |
| **The project does not open** | Run `beam doctor`. It checks the network, the firewall and the versions. |
| **Strange errors after changing packages** | Run `beam --clear`. |
| **"Not built into the phone app"** | See [Adding a library](#adding-a-library). |
| **The phone asks for a PIN** | The laptop shows it under **Connect**. After a **New PIN**, every phone has to enter it once. |
| **"App not installed" when updating** | The new app is signed with another key. Remove the old one, then install the new one. |
| **A map stays empty** | See [Showing Google Maps](#showing-google-maps). |

## Limits

- Android only. An iPhone needs a Mac or a paid Apple developer account.
- Expo projects only, in JavaScript or TypeScript. Plain React Native projects have to be moved to Expo first.
- One Expo version at a time, now Expo 58. `beam` shows how to update an older project.
- Projects opened in AppBeam share its storage and permissions. Two projects that save under the same name see each other's data.
- Push notifications from a server, `expo-updates`, and a project's own icon and splash screen need a build of that project, see [Making an app file](#making-an-app-file). Notifications made on the phone work.
- A project's own patches to native code have no effect here.

## Privacy

| | |
| --- | --- |
| **Accounts** | None |
| **Analytics and tracking** | None in AppBeam. Expo's own tools send anonymous usage data, unless you set `EXPO_NO_TELEMETRY=1`. |
| **Your code** | Goes straight from the laptop to the phone over the Wi-Fi. |
| **The page on the laptop** | Can only be opened on that laptop. |
| **Internet** | The phone app asks GitHub whether a newer version is out. `beam build` sends the project to your own repository. |

> [!IMPORTANT]
> While a project runs, everyone on the same Wi-Fi can open it, unless you turn on **Ask for a PIN**. The PIN keeps people out, but the Wi-Fi still carries your code without encryption, so use a network you trust.

## Tech stack

| Part | Technology |
| --- | --- |
| **Phone app** | [Expo 58](https://expo.dev) with `expo-dev-client`, React Native 0.88, React 19 and TypeScript |
| **Finding projects** | A small Kotlin module on the phone, and an mDNS announcer written for this project on the laptop |
| **Laptop command** | Node.js and TypeScript. It has two dependencies: `qrcode`, and `node-forge` for signing keys. |
| **Laptop page** | One HTML file, without a framework |
| **Builds** | GitHub Actions, with separate apps for 64-bit and 32-bit phones |

## Project structure

```text
AppBeam/
├── laptop/                   The beam command
│   ├── bin/beam.js
│   ├── src/
│   │   ├── cli.ts            Commands and what happens while a project runs
│   │   ├── checks.ts         Compares the project with the phone app, reads the firewall
│   │   ├── add.ts            beam add
│   │   ├── build.ts          beam build and beam key
│   │   ├── android-app.yml   The steps GitHub follows for beam build
│   │   ├── metro.ts          Starts Expo's server and talks to the phones
│   │   ├── guard.ts          Asks phones for the PIN, inside Expo's server
│   │   ├── announce.ts       Announces the project on the Wi-Fi
│   │   ├── dashboard.html    The page on the laptop
│   │   └── phone-app.json    What the phone app contains, written by a script
│   └── test/
├── phone/                    The Android app
│   ├── App.tsx               Home screen
│   ├── src/                  Scanner, address and PIN windows, update card
│   ├── modules/              Finds projects on the Wi-Fi (Kotlin)
│   ├── plugins/              Android settings for maps and shared files
│   ├── patches/              One small change to Expo's launcher
│   └── test/
├── docs/                     Logo and screenshots
└── .github/workflows/        Build and publish the phone app and the command
```

## Working on AppBeam

Get the code and point the `beam` command to it. This needs [pnpm](https://pnpm.io).

```powershell
git clone https://github.com/MuddasarGhafoor/AppBeam.git
cd AppBeam/laptop
pnpm install
npm link
```

Changes to the laptop command now work right away. After a push to `main`, GitHub tests it and publishes it for everyone else.

For the phone app, raise `version` in `phone/app.json`, run `pnpm run native-list` in `phone` and push to `main`. GitHub builds both apps and publishes them as a release. They are signed with the key in the secret `APPBEAM_KEY`, which `beam key` in the `phone` folder sets up. Without it they get a public test key.

To move AppBeam to a new Expo version:

```powershell
cd phone
pnpm exec expo install expo@latest --fix
pnpm run native-list
```

The patch makes **Go home** in the phone menu return to AppBeam. If pnpm says it no longer fits, make it again with `pnpm patch expo-dev-launcher`.

## Testing

The laptop has 28 tests for the checks, the PIN, `beam add`, `beam build` and the Wi-Fi announcements. The phone app has 7 for addresses, PINs and new versions. Run these in `laptop` and in `phone`:

```powershell
pnpm test
pnpm run typecheck
```

## License

Released under the [MIT License](LICENSE). © 2026 Muddasar Ali Ghafoor.

---

<div align="center">

Built by [MuddasarGhafoor](https://github.com/MuddasarGhafoor) · [Download](https://github.com/MuddasarGhafoor/AppBeam/releases/latest)

</div>
