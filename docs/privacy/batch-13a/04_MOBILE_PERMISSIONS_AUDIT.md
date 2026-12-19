# Batch 13A — Mobile Permissions and Device Data Audit

**Baseline:** `main` at `576a1450c941ff73de03738b2dacbc2ecfa6283c`  
Reviewed Android manifest, iOS `Info.plist`, Capacitor config, package manifest, mobile guide and frontend file-picker call sites. No native build, device, Play Console, App Store Connect or runtime permission prompt was exercised.

## Declared permissions and actual implementation evidence

| Capability | Android / iOS declaration | Runtime request/access found | Off-device transmission / retention | Assessment |
|---|---|---|---|---|
| Internet | Android `INTERNET` permission. | Expected for remote WebView/API access. | API account/profile/event data and web assets are transmitted to configured hosts. Host and logs are unverified. | Required for current wrapper. |
| Camera | Android `CAMERA`; iOS `NSCameraUsageDescription`. | No `@capacitor/camera`, camera invocation or browser media-capture flow was found. Upload controls use ordinary file inputs. | No camera-captured file path was found. User-selected photos can be uploaded through web flows. | **Declared; actual camera use/request not evidenced.** Remove permission/description if not used, or verify and disclose if capture is intended. |
| Photo/video library / external storage | Android `READ_EXTERNAL_STORAGE` (limited to API 32), `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`; iOS photo library read/add usage descriptions. | Frontend has file-picker inputs for avatars, portfolio and event attachments; no native photo plugin or explicit permission request was found. System picker behavior and granted access were not tested. | Selected media may be uploaded to the backend and selected object-storage provider. | **Picker/upload path implemented; native permission request/grant and actual access unverified.** Only disclose actual data sent, not all declared capability as automatically collected. |
| Notifications | Android `POST_NOTIFICATIONS`. | No Firebase, FCM, Capacitor push-notifications plugin, native registration/token request or runtime notification permission code found. | In-app notifications are stored in the database; no native push token is evidenced. | **Declared; native push not evidenced.** Confirm manifest requirement for target SDK and remove if unused. |
| Precise/approximate location, GPS | No Android or iOS location permission/use string found. | No geolocation API or native location plugin found. | PIN, locality, city/state are manually entered into profiles, business coverage and event forms. | **NOT FOUND** as device-derived location. Do not call manually entered location “GPS” or “precise device location.” |
| Contacts, calendar, microphone, Bluetooth, social accounts, advertising ID | No relevant manifest entries, iOS usage strings, or SDK integrations found. | No access code found. | No transmission path evidenced. | **NOT FOUND** in reviewed mobile/app source. |
| Device identifiers, manufacturer/model, OS/network details | No application collection code or analytics/crash SDK found. | The wrapper/browser/platform may expose some metadata to platform or host infrastructure; source cannot prove what hosting logs receive. | Host/store diagnostic logs and retention are unverified. | **REQUIRES EXTERNAL VERIFICATION**; no app-specific device fingerprinting found. |
| Crash/diagnostic data | No crash reporter, Sentry or equivalent SDK found in the frontend package manifest. | No app-level crash reporting integration found. | Native platform and hosting diagnostics are outside the repository. | **NOT FOUND** in reviewed app integrations; confirm console/host configuration. |

Evidence: `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:40`, `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:41`, `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:42`, `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:43`, `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:44`, `hiddenstage-frontend/android/app/src/main/AndroidManifest.xml:45`, `hiddenstage-frontend/ios/App/App/Info.plist:69`, `hiddenstage-frontend/ios/App/App/Info.plist:71`, `hiddenstage-frontend/ios/App/App/Info.plist:73`, `hiddenstage-frontend/capacitor.config.ts:7`, `hiddenstage-frontend/capacitor.config.ts:22`.

## Wrapper and data flow

- The Capacitor config includes a remote HTTPS `server.url`; the wrapper can load website content independently of the bundled web output. Actual deployed URL/content is not verified.
- `CapacitorCookies` and `CapacitorHttp` are enabled. Authentication uses the server session cookie and CSRF cookie described in `03_COOKIE_AND_TRACKING_AUDIT.md`.
- The package contains Capacitor app/core dependencies, not camera, push-notification, geolocation, Firebase or analytics plugins.
- Images/videos/documents are user-selected and posted through regular HTML file inputs in the React app; whether Android/iOS invokes a permission dialog depends on platform picker behavior and was not tested.
- App data goes to the configured API; media may be routed to local, S3-compatible or Cloudinary storage according to server configuration. Actual region and provider remain unknown.
- In-app notification records are not the same as native push notifications.

## Documentation and store readiness discrepancy

`hiddenstage-frontend/docs/MOBILE_APP_GUIDE.md` suggests camera, image/video, push-notification and financial-data declarations. Source evidence supports user-selected uploads and database invoice/simulated payment records, but does not support native camera capture, FCM/push, or a payment gateway. The guide is a planning document, not proof of installed/runtime behavior. Reconcile it against the actual release binary and Play Console before completing Data Safety.

## Required verification

1. Inspect the merged/release Android manifest, iOS entitlements and permission prompt behavior on actual devices.
2. Remove unused declarations, especially camera and notification permission, or document and test the corresponding feature if it is approved.
3. Review the built app and remote loaded site for SDKs, cookies, crash logs, identifiers and upload endpoints.
4. Verify actual API/media host, region, contracts and delete/retention path.
5. Complete Play Data Safety only from the shipped app, production configuration and verified provider disclosures. Confirm current Play account-deletion rules externally.
