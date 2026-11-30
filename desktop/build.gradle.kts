import org.jetbrains.compose.desktop.application.dsl.TargetFormat

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.compose.multiplatform)
}

/**
 * Ostinato for Windows / macOS / Linux.
 *
 * The desktop module reuses the Android app's Compose UI, view model and data model
 * directly from `app/src/main/java`, and swaps the Android-only platform pieces
 * (Room/SQLite access, DataStore preferences, AudioTrack metronome and the
 * Activity shell) for JVM equivalents.
 */
kotlin {
    jvmToolchain(17)

    sourceSets {
        main {
            kotlin.setSrcDirs(
                listOf(
                    "src/main/kotlin",
                    "../app/src/main/java"
                )
            )
            // Shared, platform-neutral sources from the Android app.
            kotlin.include(
                "com/ostinato/practicelog/desktop/**",
                "com/ostinato/practicelog/ui/**",
                "com/ostinato/practicelog/util/AnalyticsCalculator.kt",
                "com/ostinato/practicelog/util/BackupAndReportManager.kt",
                "com/ostinato/practicelog/util/Desktop*.kt",
                "com/ostinato/practicelog/data/local/Entities.kt",
                "com/ostinato/practicelog/data/local/PracticeDao.kt",
                "com/ostinato/practicelog/data/local/Desktop*.kt",
                "com/ostinato/practicelog/data/preferences/Desktop*.kt",
                "com/ostinato/practicelog/data/repository/PracticeRepository.kt"
            )
            // Android-only implementations replaced by files under desktop/src/main/kotlin.
            kotlin.exclude(
                "com/ostinato/practicelog/ui/theme/Theme.kt",
                "com/ostinato/practicelog/ui/MainViewModelFactory.kt",
                "com/ostinato/practicelog/data/local/OstinatoDatabase.kt",
                "com/ostinato/practicelog/data/preferences/UserPreferencesRepository.kt",
                "com/ostinato/practicelog/util/MetronomeEngine.kt"
            )
        }
    }
}

dependencies {
    implementation(compose.desktop.currentOs)
    implementation(compose.material3)
    implementation(compose.materialIconsExtended)

    // JetBrains' multiplatform build of androidx.lifecycle (ViewModel + viewModelScope).
    implementation(libs.compose.lifecycle.viewmodel)
    implementation(libs.compose.lifecycle.runtime)
    implementation(libs.kotlinx.coroutines.swing)

    // Room annotations are all the shared entity/DAO sources need; persistence is
    // implemented against SQLite JDBC in `DesktopPracticeDao.kt`.
    implementation(libs.androidx.room.common)
    implementation(libs.org.json)

    implementation(libs.sqlite.jdbc)
    runtimeOnly(libs.slf4j.nop)

    testImplementation(libs.junit)
    testImplementation(libs.org.json)
}

compose.desktop {
    application {
        mainClass = "com.ostinato.practicelog.desktop.MainKt"

        jvmArgs += listOf("-Xmx1024m")

        nativeDistributions {
            targetFormats(TargetFormat.Msi, TargetFormat.Exe, TargetFormat.Dmg)
            packageName = "Ostinato"
            packageVersion = "3.0.0"
            description = "Ostinato — offline-first musician practice log"
            vendor = "Ostinato"
            copyright = "© Ostinato"

            // java.sql is required by the bundled SQLite JDBC driver.
            modules("java.sql", "java.naming", "jdk.unsupported")

            windows {
                menuGroup = "Ostinato"
                shortcut = true
                menu = true
                dirChooser = true
                perUserInstall = true
                upgradeUuid = "9f1c9f0e-6d5e-4a44-9e6a-6b0d1e3a7c21"
            }

            macOS {
                bundleID = "com.ostinato.practicelog"
            }

            linux {
                packageName = "ostinato"
                debMaintainer = "ostinato@example.com"
                menuGroup = "Audio"
                appCategory = "Audio"
            }
        }
    }
}

tasks.test {
    useJUnit()
}
