# Stride v0.8 — web, Android and iOS

The English UI, configurable plans, local file parser, VDOT calculations and learning modules share one codebase. The web app has a PWA manifest and offline shell. Native projects use Capacitor, local bundled assets and Preferences; they do not point their WebView at the remote website.

## Build

Use Node >=22. Node24 was used for scripts and tests in this delivery.

```sh
npm ci
npm test
npm run mobile:sync
npm run mobile:android
# On macOS with Xcode:
npm run mobile:ios
```

Android requires Android Studio and a suitable SDK. The checked-in project uses app.stride.hybrid. iOS requires macOS/Xcode and the owner's signing credentials. Preferences declares its UserDefaults privacy manifest. No signing keys or API secrets are included.

mobile:prepare bundles native/entry.mjs and frontend modules into native/www/native-app.mjs. It excludes Worker output and hosting metadata, and removes the web service worker. Capacitor sync copies the assets/plugins to Android and iOS. Run it again after frontend changes.

## Local data and files

History is local to the device; there is no cloud account/plan sync. GPX/TCX/CSV imports use the WebView file picker and local parsing. JSON export/restore and ICS calendar export are available. File pickers/downloads, lifecycle, keyboard/safe areas and offline behavior still need Android/iOS device testing. Uninstalling the native app removes local history; keep a backup.

## API linking

The optional Strava API connection is for the web only in this source. Native OAuth/callback handling has not been built or tested. User-file activity import does not depend on that connection. API-derived Strava records remain excluded from training models.

## Delivery state

Shared native assets have been prepared and Capacitor sync has run. Android/iOS source projects are supplied; no APK/AAB/IPA was compiled, signed, run on a device or submitted to a store. Web/DOM simulation tests do not substitute for that platform validation.
