# Native app builds

Zip Infinite runs its React/Vite game inside Capacitor's Android and iOS shells. The screens and game logic are web-rendered; this is not a fully native UI.

## App identity

- Display name: **Zip Infinite**
- Application ID / bundle ID: `com.zipinfinite.app`
- Capacitor web asset directory: `dist`

## Android debug preview

The public GitHub Actions workflow at `.github/workflows/android-apk.yml` runs on pushes to `main` and manual runs. It installs the locked dependencies, builds the web app, creates the Capacitor Android project if it is not checked in, syncs it, and builds `app-debug.apk`.

- Every successful run uploads the `zip-infinite-android-debug` artifact for 14 days.
- A successful push to `main` also publishes a versioned GitHub prerelease with the APK attached. Manual runs do not publish a release.
- This is an installable **debug** build, not a Play Store-signed release.

To build locally with Node.js, pnpm, Java 21, and the Android SDK installed:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
# Only if the Android project does not already exist:
corepack pnpm exec cap add android
corepack pnpm exec cap sync android
cd android && ./gradlew assembleDebug
```

APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## iOS

The public repository does not currently include a verified iOS Xcode project or a tested iOS build. On macOS with Xcode and CocoaPods installed, generate the wrapper once and sync it:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm exec cap add ios
corepack pnpm exec cap sync ios
```

Then open `ios/App/App.xcworkspace` in Xcode to build, sign, and archive. iOS compiling and signing require macOS/Xcode and an Apple signing setup; no iOS build or release has been verified here.

## Store distribution

Android and iOS store releases still need final brand artwork, release signing, privacy/store metadata, and real-device testing. Do not distribute the CI debug APK as a production release. Current scores are device-local, and race opponents are simulated; live multiplayer and a trusted global leaderboard are not connected.
