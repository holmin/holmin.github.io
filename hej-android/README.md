# Hej Samuel & Ebba

A minimal Android WebView shell for the private Cloudflare live harness. The hosted page displays **Hej Samuel & Ebba** and a global counter with a **+1** button. The app requires internet access and has no other Android permissions. Users never enter a password or periodically re-sign in.

## Install on your phone

Once the Cloudflare harness is deployed and you have received a private invite link:

1. Uninstall the previous static APK once; its signing key is different.
2. Open your private invite link. It validates automatically and downloads the APK.
3. If Android asks, allow **Install unknown apps** for your browser or file manager, then tap **Install**.
4. Copy the same invite link and open the app. It detects the copied link and enrolls automatically. If it does not, paste the link on the welcome screen once.
5. Future launches use the saved invite cookie—no password or re-signin.

The invite cookie lasts ten years. Clearing app data requires the invite again, and the administrator can revoke an invite at any time. Generated APKs are excluded from Git so the official download remains access-controlled.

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
