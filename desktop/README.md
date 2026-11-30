# Ostinato Desktop — Windows, macOS and Linux

The desktop app is a Compose Multiplatform port of the Android practice log. It
reuses the Android app's Compose UI, view model, repository and data model
directly, and swaps the Android-only platform pieces for JVM equivalents:

| Android | Desktop replacement |
| --- | --- |
| Room / SQLite | SQLite JDBC (`sqlite-jdbc`) |
| DataStore Preferences | `preferences.properties` next to the database |
| `AudioTrack` metronome | `javax.sound.sampled.SourceDataLine` |
| Activity + `Scaffold` | Compose Desktop `Window`, `NavigationRail` |
| Android share sheet / SAF | Swing file choosers and native save dialogs |

The feature set, demo library and JSON backup format match the Android, iOS and
web versions.

## Run from source

Requires **JDK 17** (the Gradle toolchain pins it) and the Gradle wrapper.

```bash
./gradlew :desktop:run --configure-on-demand
```

On Windows use `gradlew.bat`:

```bat
gradlew.bat :desktop:run --configure-on-demand
```

The first run seeds the same demo repertoire used by the Android app. Data is
written to the per-user location below, so you can close and reopen the app
without losing practice history.

## Package a native installer

```bash
# Windows (MSI + EXE)
./gradlew :desktop:packageMsi :desktop:packageExe --configure-on-demand

# macOS (DMG)
./gradlew :desktop:packageDmg --configure-on-demand

# Linux (DEB)
./gradlew :desktop:packageDeb --configure-on-demand
```

Installers are written under `desktop/build/compose/binaries/main/`. Windows MSI
packaging uses the WiX toolset, which is preinstalled on GitHub's
`windows-latest` runners and in the `Windows Desktop` CI workflow.

## Tests

```bash
./gradlew :desktop:test --configure-on-demand
```

`DesktopPersistenceTest` verifies SQLite persistence, DAO seeding and the
preferences file round-trip.

## Data locations

| OS | Folder | Files |
| --- | --- | --- |
| Windows | `%APPDATA%\Ostinato` | `ostinato_practice_log.db`, `preferences.properties`, exports |
| macOS | `~/Library/Application Support/Ostinato` | same |
| Linux | `$XDG_DATA_HOME/ostinato` or `~/.local/share/ostinato` | same |

Delete both files to reset the app to a fresh demo library on next launch.
Exported JSON backups are schema `v2` and interchangeable with Android, iOS and
the web app.
