plugins { id("com.android.application") }

android {
    namespace = "app.couchparty"
    compileSdk = 36
    defaultConfig {
        applicationId = "app.couchparty"
        minSdk = 28
        targetSdk = 34
        versionCode = 2
        versionName = "1.1"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
dependencies {
    // Draws the QR code.
    implementation("com.google.zxing:core:3.5.3")
}
