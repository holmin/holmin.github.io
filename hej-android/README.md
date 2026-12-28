# Hej Samuel & Ebba

A minimal Android app that displays **Hej Samuel & Ebba** and does nothing else. It has no permissions, dependencies, or other screens.

## Install on your phone

1. Download `HejSamuelEbba-debug.apk` from this folder onto your Android phone.
2. Open the downloaded file.
3. If Android asks, allow **Install unknown apps** for your browser or file manager.
4. Tap **Install**, then open **Hej Samuel & Ebba**.

The APK is debug-signed for direct installation. It is not a Play Store release.

## Rebuild

Requires JDK 17, Android SDK platform 35, Android build-tools 35.0.0, and `zip`. Gradle is not used.

```sh
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=/path/to/android-sdk
./build.sh
```
