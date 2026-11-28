# veilradio. hermetic

An independent Android music player prototype, with a new visual system. Veilradio 1.05 (original Android and desktop editions) is not modified by this project.

## Identity
- Display name: veilradio. hermetic
- Android application ID: `com.veilradio.hermetic`
- Version name: 1.05 (refined preview, version code 2)
- Separate application storage and permissions; import your music folders again. No automatic migration of playlists from the original player yet.

## Design foundation
- Thermal Archive: botanical specimen imagery, archival typography, accession label and square controls.
- Command Console: dark translucent terminal-inspired interface.
- Tube Label, Botanical Voucher, ISO Instrument and Phosphor Trace: four additional scientific skin layouts.
- Separate title, artist and heading font settings, including ISO Optical, Phosphor Matrix, Wire Veil, Aqua Cell, and user-imported OTF/TTF fonts.
- Three skin-aware native floating players and custom in-app specimen motion / floating style previews.
- Edge-to-edge display with transparent system bars and cutout-aware control spacing.
- Actual Faded/Dry Veilwriter and Veil Index fonts, plus the established wordmark font.
- Specimen mapping: actual image samples, scientific registration lines and labels, an optional animated layer that works with selected or imported wallpaper. Settings control overlay visibility, count, magnification, opacity and animation; the original images remain untouched.
- Existing audio engine, Media3 media session, local folder scanning, playlist/metadata functionality, volume and floating player baseline are adapted from the original Android source.
- Experimental mode is excluded.

The reference boards in `design/` record the aesthetic direction. The source is a working foundation, not a claim that the mockups are pixel-exact or that device QA is complete.

## Build
Requires JDK 17, Android SDK platform 35, Android Gradle Plugin 8.7.3 and compatible Gradle 8.10.2. Open in Android Studio, or from this directory run:

```sh
gradle :app:assembleDebug
```

APK output: `app/build/outputs/apk/debug/app-debug.apk`.

## Verification / remaining work
- JavaScript syntax and HTML element references checked.
- Canvas logic exercised with real artwork: crop rendering, no overlap with the player controls, enable/disable, animation scheduling, and stopping when another tab opens.
- Android build and signature verification run in GitHub Actions. Full WebView visual testing and playback/device testing remain outstanding.
- A separate side-by-side package is built if the first preview signing certificate differs, avoiding deletion of an existing installation or its local data.
- Three native floating variants (Specimen Strip, Petal Center and Archive Pocket) use the active skin palette and typography.
- Discord Rich Presence has not been implemented on Android. Optional Telegram notification access detects media playback only; it does not publish listening status.
- The independent project is built on the veilradio-hermetic branch; the original app and other branches remain unchanged.

Font licensing for derivatives is included under `app/src/main/assets/fonts/` and `design/Veil-Index/`.
