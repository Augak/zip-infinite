# Native app builds

Zip Infinite currently ships its React/Vite game inside Capacitor's native Android and iOS shells. The screen and game logic are still web-rendered; this scaffolding does not claim a fully native UI.

## App identity

- Display name: **Zip Infinite**
- Application ID / bundle ID: `com.zipinfinite.app`
- Capacitor web asset directory: `dist`

## Android

The GitHub Actions workflow at `.github/workflows/android-apk.yml` builds a debug APK on every push, pull request, and manual run (`workflow_dispatch`). It runs `pnpm build`, syncs Capacitor, assembles `app-debug.apk`, then uploads it as the `zip-infinite-android-debug` artifact for 14 days. It is an installable **debug** build, not a Play Store-signed release.

To build locally with Android Studio / Android SDK and Java 21 installed:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm exec cap sync android
cd android && ./gradlew assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## iOS

The iOS Xcode project is scaffolded under `ios/`. On macOS with Xcode and CocoaPods installed, run:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm exec cap sync ios
```

Then open `ios/App/App.xcworkspace` in Xcode to build, sign, and archive. iOS compiling/signing requires macOS/Xcode and an Apple signing setup; this Linux workspace cannot verify an iOS build.

## App icons and future releases

Android and iOS include a simple Zip Infinite icon: a lime route motif on a dark puzzle tile. Replace it with final brand artwork if desired. Before store distribution, configure release signing, privacy/store metadata, and device testing. Do not distribute the CI debug APK as a production release.
