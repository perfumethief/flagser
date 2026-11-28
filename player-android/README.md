# veilradio. player / Android 1.05

A separate mobile port of the desktop local player. It installs alongside the original discovery app using application ID `com.veilradio.player.android`.

Features: local files and remembered SAF folders, explicit sync, editable local metadata, searchable tracks and multi-select playlists, native Media3 playback in a foreground media session, repeat/shuffle, volume, pitch/speed/A–B loop, original artwork rotation, selectable looks and navigation, Spotify search links copied by tapping the track title.

The compact player is a draggable Android overlay after the user explicitly grants display-over-apps permission. Close it or expand it back into the full app. The full player uses immersive mode (swipe from the edges to reveal system bars). Look supports local image imports and long-press removal of only user-imported artwork; original artwork is protected. Layout includes tappable live style samples. Bluetooth output is handled by Android. Telegram detection is optional and uses Android media sessions after the user enables notification access. Discord activity publishing is **not yet connected**: the official Discord Social SDK for Android must be obtained and integrated separately. No account tokens are collected.

Build with JDK 17, Android SDK 35, Gradle 8.10.2: `gradle :app:assembleDebug`. The branch's GitHub Actions workflow uploads `Veilradio-Android-1.05.apk` as an artifact. This is a debug/sideload build, not a Play Store release. Keep the original discovery app on the main branch.
