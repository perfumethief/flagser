# veilradio. hermetic

An independent Android music player prototype, with a new visual system. Veilradio 1.05 (original Android and desktop editions) is not modified by this project.

## Identity
- Display name: veilradio. hermetic
- Android application ID: `com.veilradio.hermetic`
- Version name: 1.06 (material studies, version code 3)
- Separate application storage and permissions; import your music folders again. No automatic migration of playlists from the original player yet.

## Design foundation
- Thermal Archive: botanical specimen imagery, archival typography, accession label and square controls.
- Command Console: dark translucent terminal-inspired interface.
- Tube Label, Botanical Voucher, ISO Instrument and Phosphor Trace: four additional scientific skin layouts.
- Separate title, artist, heading and specimen mapping font and ink settings, including ISO Optical, Phosphor Matrix, Wire Veil, Aqua Cell, FIELD.INDEX, VELLUM, LUMEN and Projection.
- Three skin-aware native floating players and custom in-app specimen motion / floating style previews.
- Edge-to-edge display with transparent system bars and cutout-aware control spacing.
- Actual Faded/Dry Veilwriter and Veil Index fonts, plus the established wordmark font.
- Specimen mapping: actual image samples, scientific registration lines and labels, an optional animated layer that works with selected or imported wallpaper. Settings control overlay visibility, count, magnification, opacity and animation; the original images remain untouched.
- Living artworks: ENVELOPPE / LIVING, CLOSURE / BREATHING, LEPIDOPTERA / PRISM (the supplied butterfly MP4), and TULIPA / CONDENSATION (a sixteen-second photoreal floral specimen with gently breathing buds and moving original photographed dew). Both MP4s are silent, offline, and draw to the same canvas sampled by the mapping overlay. Animation pauses outside the full player and under reduced-motion preferences; the native floating player uses a still poster.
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

1.06 also includes three saved personal forms, selectable accession wording, locked twelve-digit specimen numbers, colour swatches, and a Download/veilplayer folder-picker hint. Android still requires folder permission. LEXICON / WOVEN MATTER is an animated organza texture; VITRINE / ANOMALIA is a still.

### Vitrine collection
Two individual skin families: Etched Glass (VITRINE), with translucent, engraved-style controls over a clean static glass specimen; and Falling Petals, a separate white instrument with diffuse near-white lilac light and cropped, seam-smoothed local footage. Both use dynamic player text, live specimen sampling, and the existing per-skin preferences. Retired visuals are removed from rotation without reusing their IDs.

Animated Flux offers independent gold, black, white, bright lime and red palettes, with a skin-default option. Each skin and personal form retains its own Flux colour.

Typography now has a separate per-layout bank for all four font roles, including the animated Flux title. Legacy global font overrides migrate only to the active layout. The Etched Glass layout is retired (its optional still visual remains available); Falling Petals uses crisp white lettering with a separate unclipped lilac halo composited outside the text clamping bounds. Flux uses Matrix lime and Lunar yellow for its selected green and gold palettes.
