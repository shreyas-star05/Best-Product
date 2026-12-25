plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val buildNumber = (System.getenv("BUILD_NUMBER") ?: "1").toInt()

android {
    namespace = "com.bestproduct.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.bestproduct.app"
        minSdk = 26          // Android 8 and newer
        targetSdk = 35
        versionCode = buildNumber
        versionName = "1.0.$buildNumber"
    }

    // One fixed key, so every new build installs over the previous one and keeps your keys, lists and history.
    signingConfigs {
        create("bestproduct") {
            storeFile = file("bestproduct.jks")
            storePassword = "bestkey"
            keyAlias = "bestproduct"
            keyPassword = "bestkey"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("bestproduct")
            resValue("string", "app_name", "Best Product")
            // Phones only (64- and 32-bit ARM), which keeps the APK smaller.
            ndk {
                abiFilters += listOf("arm64-v8a", "armeabi-v7a")
            }
        }
        debug {
            // Separate test app for the CI emulator check; it can load sample data.
            applicationIdSuffix = ".debug"
            signingConfig = signingConfigs.getByName("bestproduct")
            resValue("string", "app_name", "Best Product test")
            ndk {
                abiFilters += listOf("arm64-v8a", "x86_64")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.12.1")
    // Food score: barcode scanner screen from Google Play services (no camera permission needed)
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    // Food score: label photos read on the phone, models inside the app so it works offline
    implementation("androidx.exifinterface:exifinterface:1.4.1")
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:text-recognition-devanagari:16.0.1")
}
