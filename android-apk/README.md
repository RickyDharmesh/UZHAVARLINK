# Android SMS verification

1. Open the Firebase console and select your project. In Project settings, add an Android app with package name `com.uzhavarlink.storefront`.
2. Add these certificate fingerprints for the existing Uzhavar Link development signing key.

   - SHA-1 `1F:09:AE:3F:73:7D:E8:AD:24:D8:C9:2E:56:47:CF:EC:A2:63:12:0A`
   - SHA-256 `42:9A:98:BB:7C:DB:94:D3:29:A7:9C:81:C9:4B:9F:BF:B4:37:86:20:2B:EE:83:37:32:87:5B:80:2B:A6:18:AA`

3. Download `google-services.json` and save it next to this README.
4. In Firebase Authentication, enable the **Phone** provider. Set the SMS region policy to allow India and make sure the project is enabled for SMS billing.
5. Run `npm.cmd run build` from the storefront root. Then build this Android project using Gradle 8.5, JDK 17, and Android SDK 35.

The resulting development APK is at `build/outputs/apk/debug/android-apk-debug.apk`. An APK compiled before adding the Firebase configuration cannot send SMS.

