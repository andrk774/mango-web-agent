# Mango Control Deck 1.0

This source tree contains the modified Android app, embedded WebView panel, desktop editor and agent. The sources are ready to build. Mango Control Deck is an independent derivative of [PhoneBox v0.12.0](https://github.com/ersinkoc/phonebox/tree/v0.12.0), distributed under the accompanying MIT license. The engine protocol / Android version remains 0.12.0 (84). The Android ID is `org.mango.controldeck`. The agent assembly is MangoControlDeck, with its own preferences directory. New and modified source follows the accompanying MIT license. Do not upload your local data, config files or signing keys.

## Builds

The build itself requires dependencies from NuGet, Google Maven, Maven Central and Gradle, or a prepared local cache. The packaged desktop builds include .NET. The LAN remote does not require those repositories.

- Use .NET SDK 10.0.405. Run from the source root.
- Windows x64, including a cross-build from Linux

```sh
dotnet publish agent/PhoneBox.Agent -c Release -f net10.0-windows10.0.19041.0 -r win-x64 -p:TargetFrameworks=net10.0-windows10.0.19041.0 -p:EnableWindowsTargeting=true -p:PublishSingleFile=true --self-contained true -o out/win
```

- Linux x64

```sh
dotnet publish agent/PhoneBox.Agent -c Release -f net10.0 -r linux-x64 -p:TargetFrameworks=net10.0 -p:PublishSingleFile=true --self-contained true -o out/linux
```

Use the matching launcher in `mango/` alongside each build. The desktop agent embeds the local resources. The default port is 8765. The setup page is `/deck` and the original editor is `/#pages`. Only explicitly enabling network access starts the Wi-Fi listener on the next restart. Use a private firewall profile.

- Android 5+, SDK 35. Use JDK 17, Android SDK Platform 35 and build tools 34.0.0. Configure ANDROID_HOME. Use your own release keystore with PHONEBOX_STORE_FILE, PHONEBOX_STORE_PASSWORD, PHONEBOX_KEY_ALIAS and PHONEBOX_KEY_PASSWORD in a private build environment. Without that configuration the inherited build uses a development key. A private signing key is intentionally absent from source and distributable archives. A build signed with a different key cannot update the distributed APK in place.

```sh
cd android
bash gradlew :app:assembleRelease
```

The output is `android/app/build/outputs/apk/release/app-release.apk`. ZXing 3.5.3 scans locally with a foreground camera preview. The original confirmation dialog, certificate pinning, device IDs and single-use pairing codes are retained. The declared camera is optional. The package-install permission and automatic upstream updates are removed. The native client must be installed manually. Several integrations depend on additional software, platform support and external services. Read README-RU.txt.

## Provenance and tests

The included agent/ and android/ trees already contain the changes. The two preparation scripts under mango/ are provided separately for reviewing the changes or rebuilding on the original v0.12.0 tag. Run android.py once, then desktop.py once from a clean upstream checkout. Do not run them on the already prepared trees. The original GitHub tag archive used in this build had SHA-256 656e2a69ed76b6e9f88d7b831a0d563ce97a89d43082c08a8bdb99ffac420ba1.

`mango/smoke.py` uses a throwaway profile, Python Playwright and /usr/bin/chromium. Point D to a temporary directory with a tmp/ folder and the published Linux build under linux/. Use the --loopback option only for a separate test build in trialrun/ in which the LAN Kestrel listener in Program.cs has been changed from IPAddress.Any to IPAddress.Loopback. Keep the production app's Wi-Fi off during local testing. The tests check mobile access, cancellation, replay rejection, rotating the Android key and UI load. `CheckQR.java` reads the locally rendered test QR with the same ZXing version as Android. Upstream tests in the tree refer to the original product and its original default configuration. They have not all been adapted or run.

The bundled upstream PRIVACY.md is reference documentation for the original product. See README-RU.txt for the changed defaults and behavior of this fork.
