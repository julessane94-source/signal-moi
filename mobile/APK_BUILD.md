# Build Android APK

The Android APK is built by the GitHub Actions workflow `.github/workflows/mobile-apk.yml`.
The workflow is triggered by changes under `mobile/` in a pull request targeting `master`
or by a push to `master`.

The build embeds the production Signal-Moi API endpoint:
`https://signal-moi-backend.onrender.com/api`.

The APK is published as the `signal-moi-android-apk` workflow artifact after a successful build.
