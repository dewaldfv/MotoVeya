# MotoVeya Native Android Wrapper

## Android identity

- Application ID: `com.motoveya.app`
- Namespace: `com.motoveya.app`
- Display name: MotoVeya
- Target SDK: 35
- Minimum SDK: 26
- Current version: `versionCode 3` / `versionName 1.0.2` (`app/build.gradle.kts`)

## Architecture

The wrapper hosts the deployed MotoVeya web application at:

`https://motoveya.base44.app`

The WebView exposes a restricted `MotoVeyaNative` JavaScript bridge. Ride Mode uses that bridge to start/stop the native foreground location service.

## Native capabilities

- Android foreground location service
- Fused Location Provider
- GPS updates approximately every 3 seconds
- Continues while the WebView is backgrounded or the screen is locked
- Persistent Ride tracking notification
- Camera/microphone permission bridge for Crowd Clips
- Location permission bridge (foreground + background)
- Notification permission request on Android 13+
- Battery-optimisation exemption request (optional, rider-approved)
- `Activity.onResume` signal (`motoveya:resume`) so the web app re-reads permission state after Android settings close
- Authenticated device-token handoff to the existing Base44 `native-location` function

## Tracking controls — what each one actually does

| Control on Always-On Tracking | Native action | Result the app shows |
| --- | --- | --- |
| Enable always-on tracking | Requests foreground location + notifications, registers the device, starts the foreground service | Active/Paused badge, last background fix |
| Always-on tracking toggle off | Stops the foreground service, marks the device `tracking_enabled = false` (keeps the device token) | Paused badge |
| Toggle back on | Restarts the service with the stored token — no duplicate device record | Active badge |
| Open location settings | Opens the app's Android settings page for background location (Android 11+ has no runtime dialog) | Status re-read on resume; card stays until "Allow all the time" is granted |
| Allow background activity | Opens the battery-optimisation exemption prompt, falling back to the battery-optimisation list | Status re-read on resume; card stays until the exemption is granted |
| Revoke & stop tracking | Stops the service and revokes the device token server-side, clearing local credentials | Device becomes unregistered |

Permission results are never inferred from a settings intent. The web layer re-reads the real permission state when the activity resumes.

## Open in Android Studio

Open this directory as an existing Gradle project:

`native/android-wrapper/`

Android Studio must have a compatible JDK/Gradle environment and internet access for the AndroidX/Google Play Services dependencies.

## Release flow

These steps require Android Studio, a signing keystore and a physical device. Nothing below is performed automatically from the Base44 sandbox.

### 1. Pre-build checks (source)

1. `AndroidManifest.xml` declares `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` and `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
2. The location service is declared with `android:foregroundServiceType="location"` and `android:stopWithTask="false"`.
3. `app/build.gradle.kts`: bump `versionCode` (must increase every upload) and `versionName` for each release.
4. The WebView URL points at the published app (`https://motoveya.base44.app`).

### 2. Build in Android Studio

1. Sync Gradle and resolve dependencies.
2. Build a debug APK and install it on a physical device (Android 10 and Android 13+ both matter — background location and notification behaviour differ).
3. Complete the device validation checklist below before producing a release build.

### 3. Sign and produce the release artifact

1. Create or reuse a keystore (`Build > Generate Signed Bundle / APK`), or use Play App Signing.
2. Store the keystore and its passwords outside the repository — never commit them.
3. Build a signed AAB for Play, or a signed APK for direct distribution.
4. Confirm the artifact's `versionCode` is higher than the last uploaded build.

### 4. Device validation checklist

1. Login, maps, navigation, events, subscriptions and Crowd Clips load inside the wrapper.
2. Enable always-on tracking → foreground notification appears, device shows as registered.
3. Lock the screen for at least 10 minutes → location fixes keep arriving (check the last background fix).
4. Deny location once, then grant it → enabling tracking reports the real failure and succeeds after granting.
5. Tap **Open location settings**, choose "Allow all the time", return → the background-location card disappears without a reload.
6. Tap **Allow background activity**, approve the prompt, return → the battery card disappears. Decline → the card remains.
7. Toggle tracking off, then on → tracking resumes and no duplicate device is created.
8. **Revoke & stop tracking** → notification disappears and the device shows as unregistered.
9. Notification permission on Android 13+: denied → alerts explain the state; granted → ride notifications arrive.
10. Crash/SOS workflows verified independently of normal tracking.
11. Force-stop and relaunch the app → no stale tracking notification, state reloads correctly.

### 5. Play Console

Complete Data Safety, the background-location declaration, the foreground-service declaration, the privacy policy link and any other required disclosures. Background location and battery-optimisation exemption both require justification during review.

## Important

The Base44 sandbox used to store this project does not contain the Android SDK/JDK, so an APK/AAB cannot be truthfully claimed as built from this environment. The wrapper source is prepared for Android Studio, where the final Gradle build, signing and physical-device validation must be performed.
