plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

/* Android — Package identity and SDK configuration
   Preserve applicationId across releases for Android upgrade continuity. */
android {
    namespace = "com.denberg28.droneplay"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.denberg28.droneplay"
        minSdk = 26
        targetSdk = 35
        versionCode = 13
        versionName = "0.11.0-mvp"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")

    testImplementation("junit:junit:4.13.2")
}
