# Android release build

The Play-ready build is minified (`minifyEnabled true`, `shrinkResources true`) and signed with a release keystore that lives only on your machine.

## One-time setup (on your own computer)

1. Create the keystore in the `android/` folder (keep a backup somewhere safe; losing it means you can never update the app on Play):

   ```
   keytool -genkeypair -v -keystore android/starborn-release.jks -alias starborn -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Copy `android/keystore.properties.example` to `android/keystore.properties` and fill in the two passwords and the alias.

Both files are gitignored (`keystore.properties`, `*.jks`, `*.keystore`). Never commit them.

In CI, set `STARBORN_KEYSTORE_FILE`, `STARBORN_KEYSTORE_PASSWORD`, `STARBORN_KEY_ALIAS` and `STARBORN_KEY_PASSWORD` instead of the file.

## Build

```
npm run android:release
```

This runs `build:mobile` (the site without `admin/`), syncs it into the Android project, checks the bundle (no admin page, no zips, no 0-byte `cordova.js`, no sample `world.json`) and builds `android/app/build/outputs/apk/release/app-release.apk`.

Without a keystore the release build stops with an error. It never produces an unsigned APK or AAB.

## Google Play listing

- Support / developer contact email: `starborncompanion@gmail.com` (also the contact in `public/privacy.html`).
- Privacy policy URL: `https://starborn-companion.pages.dev/privacy.html`.
- Data Safety: speech-to-text on calls uses the phone's own speech service (often Google's), which may send audio to Google. Starborn never receives the audio. This is shown before the mic is used, in Settings > Privacy on Stella's phone, and in the privacy policy.
- Moderation (Ruby, 20/12/2026): no player report button. Friends have Block on the device, and the admin page can hide or remove cards.
