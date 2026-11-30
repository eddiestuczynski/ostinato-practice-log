package com.ostinato.practicelog.data.preferences

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Properties

enum class ThemeMode(val label: String, val shortLabel: String) {
    DAY("Day Mode (Sheet Music Paper)", "Day"),
    NIGHT_STAGE("Night Mode (Stage Amber)", "Stage"),
    NIGHT_OLED("Night Mode (OLED Pit Black)", "OLED"),
    SYSTEM("System Auto", "Auto")
}

enum class DarkVariant(val label: String) {
    STAGE_AMBER("Stage Amber (Warm Slate)"),
    OLED_BLACK("OLED Pit (True Black #000000)")
}

/**
 * Desktop implementation of the Android DataStore-backed preference store.
 *
 * Preferences live in a small `preferences.properties` file inside the
 * per-user Ostinato data folder. Every write is persisted atomically and
 * mirrored into a state flow so the Compose UI updates immediately.
 */
class UserPreferencesRepository(dataDir: File) {

    companion object {
        val DEFAULT_INSTRUMENTS = listOf(
            "Piano", "Violin", "Guitar", "Cello", "Voice",
            "Flute", "Saxophone", "Clarinet", "Drums", "Trumpet"
        )

        val BUILT_IN_FOCUS_TAGS = listOf(
            "Technique", "Dynamics", "Sight-Reading", "Intonation",
            "Rhythm", "Articulation", "Memorization", "Slow Practice", "Phrasing"
        )

        private const val KEY_THEME_MODE = "theme_mode"
        private const val KEY_PREFERRED_DARK_VARIANT = "preferred_dark_variant"
        private const val KEY_REDUCED_ACCENTS = "reduced_accents"
        private const val KEY_KEEP_SCREEN_AWAKE = "keep_screen_awake"
        private const val KEY_WEEKLY_GOAL_MINUTES = "weekly_goal_minutes"
        private const val KEY_DEFAULT_INSTRUMENT = "default_instrument"
        private const val KEY_GLOBAL_INSTRUMENT_FILTER = "global_instrument_filter"
        private const val KEY_CUSTOM_INSTRUMENTS = "custom_instruments_csv"
        private const val KEY_CUSTOM_FOCUS_TAGS = "custom_focus_tags_csv"
        private const val KEY_INITIAL_SEED_COMPLETED = "initial_seed_completed"
        private const val KEY_TIMER_IS_RUNNING = "timer_is_running"
        private const val KEY_TIMER_START_EPOCH_MS = "timer_start_epoch_ms"
        private const val KEY_TIMER_ACCUMULATED_SEC = "timer_accumulated_sec"
    }

    private val preferencesFile = File(dataDir, "preferences.properties")
    private val writeMutex = Mutex()
    private val values = MutableStateFlow(readPreferencesFile())

    private fun readPreferencesFile(): Map<String, String> {
        if (!preferencesFile.isFile) return emptyMap()
        return runCatching {
            val properties = Properties()
            preferencesFile.inputStream().use(properties::load)
            properties.stringPropertyNames().associateWith { properties.getProperty(it) }
        }.getOrDefault(emptyMap())
    }

    private suspend fun update(transform: (MutableMap<String, String>) -> Unit) {
        writeMutex.withLock {
            val updated = values.value.toMutableMap()
            transform(updated)
            if (updated == values.value) return@withLock
            withContext(Dispatchers.IO) { persist(updated) }
            values.value = updated
        }
    }

    private fun persist(updated: Map<String, String>) {
        preferencesFile.parentFile?.mkdirs()
        val properties = Properties().apply {
            updated.forEach { (key, value) -> setProperty(key, value) }
        }
        val tempFile = File(preferencesFile.parentFile, "${preferencesFile.name}.tmp")
        tempFile.outputStream().use { out ->
            properties.store(out, "Ostinato desktop preferences")
            out.flush()
        }
        runCatching {
            Files.move(
                tempFile.toPath(),
                preferencesFile.toPath(),
                StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE
            )
        }.recoverCatching {
            Files.move(
                tempFile.toPath(),
                preferencesFile.toPath(),
                StandardCopyOption.REPLACE_EXISTING
            )
        }.getOrThrow()
    }

    val themeModeFlow: Flow<ThemeMode> = values.map { prefs ->
        val raw = prefs[KEY_THEME_MODE] ?: ThemeMode.DAY.name
        // Migrate the Android v2 "NIGHT" value cleanly to NIGHT_STAGE.
        if (raw == "NIGHT") ThemeMode.NIGHT_STAGE
        else runCatching { ThemeMode.valueOf(raw) }.getOrDefault(ThemeMode.DAY)
    }

    val preferredDarkVariantFlow: Flow<DarkVariant> = values.map { prefs ->
        val raw = prefs[KEY_PREFERRED_DARK_VARIANT] ?: DarkVariant.STAGE_AMBER.name
        runCatching { DarkVariant.valueOf(raw) }.getOrDefault(DarkVariant.STAGE_AMBER)
    }

    val reducedAccentsFlow: Flow<Boolean> = values.map { prefs ->
        prefs[KEY_REDUCED_ACCENTS]?.toBooleanStrictOrNull() ?: true
    }

    val keepScreenAwakeFlow: Flow<Boolean> = values.map { prefs ->
        prefs[KEY_KEEP_SCREEN_AWAKE]?.toBooleanStrictOrNull() ?: true
    }

    val weeklyGoalMinutesFlow: Flow<Int> = values.map { prefs ->
        prefs[KEY_WEEKLY_GOAL_MINUTES]?.toIntOrNull() ?: 180
    }

    val defaultInstrumentFlow: Flow<String> = values.map { prefs ->
        prefs[KEY_DEFAULT_INSTRUMENT] ?: "Piano"
    }

    val globalInstrumentFilterFlow: Flow<String> = values.map { prefs ->
        prefs[KEY_GLOBAL_INSTRUMENT_FILTER] ?: "All"
    }

    val customInstrumentsFlow: Flow<List<String>> = values.map { prefs ->
        parseCsv(prefs[KEY_CUSTOM_INSTRUMENTS])
    }

    val allInstrumentsFlow: Flow<List<String>> = customInstrumentsFlow.map { custom ->
        (DEFAULT_INSTRUMENTS + custom).distinctBy { it.lowercase() }
    }

    val customFocusTagsFlow: Flow<List<String>> = values.map { prefs ->
        parseCsv(prefs[KEY_CUSTOM_FOCUS_TAGS])
    }

    val allFocusTagsFlow: Flow<List<String>> = customFocusTagsFlow.map { custom ->
        (BUILT_IN_FOCUS_TAGS + custom).distinctBy { it.lowercase() }
    }

    val initialSeedCompletedFlow: Flow<Boolean> = values.map { prefs ->
        prefs[KEY_INITIAL_SEED_COMPLETED]?.toBooleanStrictOrNull() ?: false
    }

    data class PersistedTimerSnapshot(
        val isRunning: Boolean,
        val startEpochMs: Long,
        val accumulatedSeconds: Int
    )

    val persistedTimerFlow: Flow<PersistedTimerSnapshot> = values.map { prefs ->
        PersistedTimerSnapshot(
            isRunning = prefs[KEY_TIMER_IS_RUNNING]?.toBooleanStrictOrNull() ?: false,
            startEpochMs = prefs[KEY_TIMER_START_EPOCH_MS]?.toLongOrNull() ?: 0L,
            accumulatedSeconds = prefs[KEY_TIMER_ACCUMULATED_SEC]?.toIntOrNull() ?: 0
        )
    }

    suspend fun shouldRunInitialSeed(): Boolean = !initialSeedCompletedFlow.first()

    suspend fun markInitialSeedCompleted() {
        update { it[KEY_INITIAL_SEED_COMPLETED] = "true" }
    }

    suspend fun setThemeMode(mode: ThemeMode) {
        update { prefs ->
            prefs[KEY_THEME_MODE] = mode.name
            if (mode == ThemeMode.NIGHT_STAGE) {
                prefs[KEY_PREFERRED_DARK_VARIANT] = DarkVariant.STAGE_AMBER.name
            } else if (mode == ThemeMode.NIGHT_OLED) {
                prefs[KEY_PREFERRED_DARK_VARIANT] = DarkVariant.OLED_BLACK.name
            }
        }
    }

    suspend fun setPreferredDarkVariant(variant: DarkVariant) {
        update { prefs ->
            prefs[KEY_PREFERRED_DARK_VARIANT] = variant.name
            val currentMode = prefs[KEY_THEME_MODE]
            if (currentMode == ThemeMode.NIGHT_STAGE.name || currentMode == ThemeMode.NIGHT_OLED.name) {
                prefs[KEY_THEME_MODE] = if (variant == DarkVariant.OLED_BLACK) {
                    ThemeMode.NIGHT_OLED.name
                } else {
                    ThemeMode.NIGHT_STAGE.name
                }
            }
        }
    }

    suspend fun cycleVisualMode() {
        update { prefs ->
            val raw = prefs[KEY_THEME_MODE] ?: ThemeMode.DAY.name
            val current = runCatching { ThemeMode.valueOf(raw) }.getOrDefault(ThemeMode.DAY)
            val next = when (current) {
                ThemeMode.DAY -> ThemeMode.NIGHT_STAGE
                ThemeMode.NIGHT_STAGE -> ThemeMode.NIGHT_OLED
                ThemeMode.NIGHT_OLED -> ThemeMode.SYSTEM
                ThemeMode.SYSTEM -> ThemeMode.DAY
            }
            prefs[KEY_THEME_MODE] = next.name
        }
    }

    suspend fun setKeepScreenAwake(enabled: Boolean) {
        update { it[KEY_KEEP_SCREEN_AWAKE] = enabled.toString() }
    }

    suspend fun setReducedAccents(enabled: Boolean) {
        update { it[KEY_REDUCED_ACCENTS] = enabled.toString() }
    }

    suspend fun setWeeklyGoalMinutes(minutes: Int) {
        update { it[KEY_WEEKLY_GOAL_MINUTES] = minutes.coerceIn(15, 2400).toString() }
    }

    suspend fun setDefaultInstrument(instrument: String) {
        update { it[KEY_DEFAULT_INSTRUMENT] = instrument.trim() }
    }

    suspend fun setGlobalInstrumentFilter(filter: String) {
        update { it[KEY_GLOBAL_INSTRUMENT_FILTER] = filter }
    }

    suspend fun addCustomInstrument(instrument: String) {
        val clean = instrument.trim().replace("|", "")
        if (clean.isEmpty()) return
        update { prefs ->
            val existing = parseCsv(prefs[KEY_CUSTOM_INSTRUMENTS]).toMutableList()
            val allKnown = DEFAULT_INSTRUMENTS + existing
            if (allKnown.none { it.equals(clean, ignoreCase = true) }) {
                existing.add(clean)
                prefs[KEY_CUSTOM_INSTRUMENTS] = existing.joinToString("|")
            }
        }
    }

    suspend fun removeCustomInstrument(instrument: String) {
        update { prefs ->
            val updated = parseCsv(prefs[KEY_CUSTOM_INSTRUMENTS])
                .filterNot { it.equals(instrument, ignoreCase = true) }
            prefs[KEY_CUSTOM_INSTRUMENTS] = updated.joinToString("|")
            if (prefs[KEY_GLOBAL_INSTRUMENT_FILTER].equals(instrument, ignoreCase = true)) {
                prefs[KEY_GLOBAL_INSTRUMENT_FILTER] = "All"
            }
        }
    }

    suspend fun addCustomFocusTag(tag: String) {
        val clean = tag.trim().replace("|", "").replace(",", "")
        if (clean.isEmpty()) return
        update { prefs ->
            val existing = parseCsv(prefs[KEY_CUSTOM_FOCUS_TAGS]).toMutableList()
            val allKnown = BUILT_IN_FOCUS_TAGS + existing
            if (allKnown.none { it.equals(clean, ignoreCase = true) }) {
                existing.add(clean)
                prefs[KEY_CUSTOM_FOCUS_TAGS] = existing.joinToString("|")
            }
        }
    }

    suspend fun removeCustomFocusTag(tag: String) {
        update { prefs ->
            val updated = parseCsv(prefs[KEY_CUSTOM_FOCUS_TAGS])
                .filterNot { it.equals(tag, ignoreCase = true) }
            prefs[KEY_CUSTOM_FOCUS_TAGS] = updated.joinToString("|")
        }
    }

    suspend fun saveTimerState(isRunning: Boolean, startEpochMs: Long, accumulatedSec: Int) {
        update { prefs ->
            prefs[KEY_TIMER_IS_RUNNING] = isRunning.toString()
            prefs[KEY_TIMER_START_EPOCH_MS] = startEpochMs.toString()
            prefs[KEY_TIMER_ACCUMULATED_SEC] = accumulatedSec.coerceAtLeast(0).toString()
        }
    }

    suspend fun restorePreferencesFromBackup(
        weeklyGoalMinutes: Int?,
        customInstruments: List<String>,
        customTags: List<String>
    ) {
        update { prefs ->
            if (weeklyGoalMinutes != null) {
                prefs[KEY_WEEKLY_GOAL_MINUTES] = weeklyGoalMinutes.coerceIn(15, 2400).toString()
            }
            prefs[KEY_CUSTOM_INSTRUMENTS] = customInstruments
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .distinct()
                .joinToString("|")
            prefs[KEY_CUSTOM_FOCUS_TAGS] = customTags
                .map { it.trim() }
                .filter { it.isNotEmpty() }
                .distinct()
                .joinToString("|")
        }
    }

    private fun parseCsv(raw: String?): List<String> {
        if (raw.isNullOrBlank()) return emptyList()
        return raw.split("|").map { it.trim() }.filter { it.isNotEmpty() }
    }
}
