# Android release build

The release build type has `minifyEnabled true` and `shrinkResources true` (R8, with Capacitor keep rules in
`android/app/proguard-rules.pro`). It is signed only when a release keystore is supplied. No keystore or password is
in the repository, and `.gitignore` blocks `*.jks`, `*.keystore` and `keystore.properties`.

## One-time: make the keystore (on your own computer)

    keytool -genkeypair -v -keystore starborn-release.jks -alias starborn -keyalg RSA -keysize 4096 -validity 10000

Keep the file and both passwords somewhere safe. Losing them means Play cannot accept updates to the app.

## Local release build

Put these in `~/.gradle/gradle.properties` (not the repo's `android/gradle.properties`), or export them as
environment variables:

    STARBORN_KEYSTORE_FILE=/absolute/path/to/starborn-release.jks
    STARBORN_KEYSTORE_PASSWORD=...
    STARBORN_KEY_ALIAS=starborn
    STARBORN_KEY_PASSWORD=...

Then `npm run android:release`. Output: `android/app/build/outputs/apk/release/` and `.../bundle/release/`.

## GitHub Actions

Add four repository secrets (Settings > Secrets and variables > Actions):

- `STARBORN_KEYSTORE_BASE64`: `base64 -w0 starborn-release.jks`
- `STARBORN_KEYSTORE_PASSWORD`, `STARBORN_KEY_ALIAS`, `STARBORN_KEY_PASSWORD`

The Android APK workflow then also builds a signed release APK and AAB. Without the secrets it skips that step and
still builds the debug APK.

## Bundle guardrails

`npm run android:sync` and the workflow run `scripts/check-bundle.mjs` on the copied web bundle. It fails if the APK
would ship `admin/`, a nested archive, a `cordova.js` stub, a `world.json` or one-resident sample, a PNG pyjama tile, or
anything naming LaRobotica or TownLink.
