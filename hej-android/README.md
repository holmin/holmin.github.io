# Hej Samuel & Ebba

A minimal Android WebView shell for the private Cloudflare live harness. The hosted page displays **Hej Samuel & Ebba** and a global counter with a **+1** button. The app requires internet access and has no other Android permissions.

## Install on your phone

Once the Cloudflare harness is deployed:

1. Uninstall the previous static APK once; its signing key is different.
2. Open the [private sign-in page](https://hej-live.eightyx.workers.dev/login) and enter the shared passcode.
3. Open the [protected APK download](https://hej-live.eightyx.workers.dev/download/app.apk).
4. If Android asks, allow **Install unknown apps** for your browser or file manager, then tap **Install**.

The APK is debug-signed for direct installation. It is not a Play Store release. Generated APKs are excluded from Git so the official download remains access-controlled.

## Live updates

Changes to the hosted page and counter behavior can be deployed without reinstalling the Android shell. Open the app again after a deployment to load the latest page. Native shell changes still require a new APK.

## Rebuild

Requires JDK 17, Android SDK platform 35, Android build-tools 35.0.0, and `zip`. Gradle is not used.

```sh
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=/path/to/android-sdk
./build.sh
```

Set `APK_OUTPUT` to choose a different output path, as the secure deployment workflow does.
