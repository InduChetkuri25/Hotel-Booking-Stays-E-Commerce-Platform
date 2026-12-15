# StayNest for Android

This is an installable Android hybrid app. It uses an Android activity, a bundled mobile React interface, the Android photo picker and the Android share sheet. The package ID is `com.indu.staynest`. It targets API 36 and requires Android 9 or later with a current Android System WebView. No separate website or sign-in is needed to use it.

Version 1.2 (version code 3) shares the directory and simulator with the installable laptop app. Updates must be signed with the same key as the installed copy.

## Install

Open the supplied StayNest APK on your phone. Use the system installer for this APK only. If prompted, review the installation source before granting permission and turn it off afterwards. The APK is signed locally for direct installation. It has no Play Store listing. Keep the installed application if you want to preserve local data.

## Explore and review

- Explore includes 1000 directory records from all 28 states and 8 union territories. Search by name, city or state. Meet halfway ranks properties by the longer straight-line distance from two cities.
- Each listing has a three-image gallery drawn from 36 shared AI illustrations. The illustrations are labelled and suggest a travel style. They cannot establish how the actual building, rooms or amenities look. The Google Maps button searches for the property by name and place. Check the match before relying on reviews or photos. For records with coordinates you can also request licensed Wikimedia images, subject to availability. See [Directory](DIRECTORY.md) for attribution.
- Select **Meals & amenities** to combine view, meals, internet, parking, accessibility, pet, EV charging and pool filters. Availability includes services at extra cost. Choose **Free Wi-Fi** or **Breakfast included** to narrow the results. Unknown values never qualify. Historical facts are dated 2016. Preferences can be stored as personal notes in a review and take priority during filtering and comparison.
- Search by a city or alias such as Vizag, Bangalore or Bombay. For supported destinations, **Within 35 km too** adds nearby hotels with coordinates using straight-line distance. In **Saved** you can compare up to three directory hotels.
- Choose **Write a review**, select one to five stars, enter a trip type and description, and optionally attach a JPEG, PNG or WebP up to 8 MB. Save, edit or delete the entry under **Saved → Reviewed**. An attached image appears first in the gallery on this device. Sharing sends only the review text, rating and property reference to an app you choose. Nothing is posted to Google automatically.
- **Book** and **Trips** demonstrate the reservation process using 168 fictional stays across 54 destinations. Each includes two explicitly marked sample reviews. Their mean is displayed as a sample score separate from personal ratings. The directory has no simulated reviews or supplied inventory. Payments and reservations are simulations and have no travel value.

## Privacy and storage

The Android build stores private reviews and resized images in IndexedDB, collections, the trip plan and a sql.js snapshot in IndexedDB, and preferences and small collection caches in local storage. They persist across launches on the same installation. They do not sync to other devices, the website or a server. Clearing app data, using the reset option or uninstalling deletes them. Android backup is disabled. Avoid entering sensitive personal information.

The app requests Internet access for optional Wikimedia lookups. Browser navigation to Google Maps, the linked data sources and other external pages opens outside StayNest. No location, contacts, camera or broad file permissions are requested. No Google API key is embedded. Only files selected in the system picker can be attached.

## Build from the repository root

Use Node.js 24, JDK 17 or later, Android SDK platform 36, SDK Build Tools 36.0.0, OpenSSL and zip. Set ANDROID_HOME to your SDK directory. The Android SDK and emulator are local prerequisites and are not bundled in the source archive.

```sh
npm ci
npm run apk
npm run test:android
```

With BUNDLETOOL_JAR set to a trusted bundletool JAR, this script also generates and validates `data/StayNest-v1.2.aab`. The APK is the file for direct installation.

The shell builder runs on Linux and produces `data/StayNest-v1.2.apk`. It supports ECJ_JAR as an optional Eclipse compiler path when javac is unavailable. BUILD_TOOLS and ANDROID_JAR can override SDK paths. It compiles Android resources, converts bytecode with D8, aligns the archive, signs it and verifies the signature. Use Chromium at /usr/bin/chromium or run `npx playwright install chromium` for the mobile UI checks. Set ANDROID_ASSETS to an extracted APK assets directory to run the same checks on packaged files.

You can also open the android folder in Android Studio with AGP 8.11.1, Gradle 8.13 and JDK 17. Install the npm dependencies first. Android Studio needs npm on its PATH. The preBuild task runs the Android Vite build. Standard Android Studio debug signing produces a different certificate.

**Signing and updates.** The shell build creates its own private signing key and random password under ignored `data/android-signing/` on the first build. Preserve those files in secure storage if planning in-place updates. Do not commit or distribute them. A fresh checkout generates a different signing identity. An update must use the original signing identity, the same package ID and an appropriate version code. Update version fields in the shell builder and app/build.gradle together.

## Device checks

Install on an emulator or a connected test device with Android platform tools.

```sh
adb install -r data/StayNest-v1.2.apk
adb shell am start -n com.indu.staynest/.MainActivity
```

Check that Explore shows images without network access, test Android Back and the external map link, attach a photo, exercise the share sheet and reopen the app to confirm a saved review and a simulated trip remain present. Never use real payment details.
