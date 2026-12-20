# iPhone app (iOS) release

Starborn's iPhone app is the same Capacitor shell as the Android app, in `ios/`. No Mac is needed: GitHub builds it on a macOS 26 runner (Xcode 26) with the **Build iPhone app** workflow (`.github/workflows/ios-app.yml`).

An IPA can't be sent around and installed like an APK. It reaches an iPhone through **TestFlight** (or, later, the App Store).

## One-time setup (Ruby, with Apple)

1. **Apple Developer Program.** Enrol as an individual at <https://developer.apple.com/programs/enroll/> (about AU$149 a year). Apple checks ID, which can take a day or two.
2. **Team ID.** developer.apple.com > Account > Membership details > Team ID (10 characters).
3. **App record.** App Store Connect > Apps > + > New App: platform iOS, name "Starborn Companion", bundle ID `dev.starborn.companion` (register it first under Certificates, Identifiers & Profiles > Identifiers if it isn't listed), SKU e.g. `starborn-companion`.
4. **API key.** App Store Connect > Users and Access > Integrations > App Store Connect API > Team Keys > +. Role **Admin**, because Xcode needs it to create the cloud-managed distribution certificate and profile for you. Download the `.p8` file (it can only be downloaded once). Note the Key ID and the Issuer ID shown on that page.
5. **GitHub secrets** (repo > Settings > Secrets and variables > Actions > New repository secret):

| Secret | Value |
|---|---|
| `APPLE_TEAM_ID` | the Team ID from step 2 |
| `APPLE_API_KEY_ID` | the Key ID from step 4 |
| `APPLE_API_ISSUER_ID` | the Issuer ID from step 4 |
| `APPLE_API_KEY_P8` | the whole text of the `.p8` file, opened in Notepad, including the `BEGIN`/`END PRIVATE KEY` lines |

6. **TestFlight testers.** App Store Connect > the app > TestFlight > Internal Testing > add yourself (your Apple ID must be a user on the team). Install the TestFlight app on the iPhone.

## Making a build

GitHub > Actions > **Build iPhone app** > Run workflow (on `main`). Leave "Send the build to TestFlight" ticked. About 15 to 25 minutes later, plus 5 to 30 minutes of Apple processing, the build shows in TestFlight on the phone.

- Build numbers are the workflow run number, so each run is higher than the last. The version (`MARKETING_VERSION`, 0.1.0) matches Android's `versionName`; bump both together.
- Untick the box to only build: the IPA is kept as a 14-day download on the run page (it still only installs through TestFlight or on registered devices).
- Pull requests that change `ios/` get one unsigned compile check, with no secrets. Nothing else runs on a Mac.
- Mac minutes count about 10 times more than Linux ones against GitHub's free allowance, so run it when you want a new build, not on every merge.

## Working on the iOS project

- `npm run build:mobile && npm run cap:sync:ios` copies the site into `ios/App/App/public` and runs the same bundle check as Android. The Capacitor CLI needs Node 24.
- Plugins come in through Swift Package Manager (`ios/App/CapApp-SPM`), no CocoaPods.
- The app is served from `capacitor://localhost` (iOS can't use https for the app shell). The API already allows that origin (`APP_SHELL_ORIGINS` in `server/api.ts`).
- Mic and speech: `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription` in `ios/App/App/Info.plist`. On iPhone the speech service is Apple's; the privacy page and in-app notices say so.
- `ITSAppUsesNonExemptEncryption = false` (only standard HTTPS), so TestFlight doesn't ask the export-compliance question each build.
- Portrait only on iPhone, like Android. Icon: `public/icons/app-icon-512.png` scaled to 1024. Splash: the Android portrait splash, centred.

## Before a full App Store release (not needed for TestFlight)

- Privacy policy URL (`https://starborn-companion.pages.dev/privacy.html`), App Privacy labels, age rating (13+ to match the privacy page), screenshots for 6.9" iPhone.
- External TestFlight testers and the App Store both need Apple's review. Apple can reject apps that are "just a website in a wrapper" (guideline 4.2); Starborn's 3D walks, calls and offline play help, but it isn't guaranteed.
