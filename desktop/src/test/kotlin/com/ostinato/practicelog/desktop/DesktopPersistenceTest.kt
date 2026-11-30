package com.ostinato.practicelog.desktop

import com.ostinato.practicelog.data.local.OstinatoDatabase
import com.ostinato.practicelog.data.local.PieceCategory
import com.ostinato.practicelog.data.local.PieceStatus
import com.ostinato.practicelog.data.preferences.DarkVariant
import com.ostinato.practicelog.data.preferences.ThemeMode
import com.ostinato.practicelog.data.preferences.UserPreferencesRepository
import com.ostinato.practicelog.data.repository.PracticeRepository
import com.ostinato.practicelog.util.BackupAndReportManager
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files

class DesktopPersistenceTest {

    private fun tempDir() = Files.createTempDirectory("ostinato-desktop-test").toFile()

    @Test
    fun `demo seed persists and re-opens from SQLite`() = runBlocking {
        val dir = tempDir()
        try {
            val dao = OstinatoDatabase.createPracticeDao(dir)
            OstinatoDatabase.seedSampleData(dao)

            val pieces = dao.observeAllPiecesWithSections().first()
            assertEquals(5, pieces.size)
            assertTrue(pieces.any { it.sortedSections.size == 3 })

            val sessions = dao.observeAllSessions().first()
            assertEquals(14, sessions.size)
            assertEquals(sessions, sessions.sortedByDescending { it.timestampEpochMillis })

            // Re-open the same database file to prove the schema and rows survive a restart.
            val reopened = OstinatoDatabase.createPracticeDao(dir)
            assertEquals(5, reopened.getPieceCount())
            assertEquals(14, reopened.observeAllSessions().first().size)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `saving a session updates piece best and last bpm`() = runBlocking {
        val dir = tempDir()
        try {
            val dao = OstinatoDatabase.createPracticeDao(dir)
            val repository = PracticeRepository(dao)
            val pieceId = repository.addPiece(
                title = "Test Concerto",
                composer = "Test Composer",
                instrument = "Piano",
                category = PieceCategory.REPERTOIRE,
                keySignature = "C Major",
                timeSignatureBeats = 4,
                timeSignatureNoteValue = 4,
                initialBpm = 90,
                targetBpm = 140,
                status = PieceStatus.LEARNING,
                practiceNotes = "",
                nextSessionGoal = ""
            )

            repository.logPracticeSession(
                pieceId = pieceId,
                sectionId = null,
                pieceTitle = "Test Concerto",
                sectionName = "",
                composer = "Test Composer",
                instrument = "Piano",
                category = PieceCategory.REPERTOIRE,
                durationMinutes = 20,
                durationSecondsTotal = 1200,
                practicedBpm = 118,
                targetBpmSnapshot = 140,
                measuresPracticed = "m. 1–16",
                focusTags = listOf("Rhythm"),
                sessionNotes = "Solid run.",
                nextSessionGoal = "Try 124",
                moodRating = 5
            )

            val piece = dao.getPieceById(pieceId)
            assertNotNull(piece)
            assertEquals(118, piece!!.bestBpm)
            assertEquals(118, piece.lastPracticedBpm)
            assertEquals(20, piece.totalMinutesPracticed)
            assertEquals(1, dao.observeAllSessions().first().size)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun `json backup round-trips through a second database`() = runBlocking {
        val sourceDir = tempDir()
        val targetDir = tempDir()
        try {
            val sourceDao = OstinatoDatabase.createPracticeDao(sourceDir)
            OstinatoDatabase.seedSampleData(sourceDao)
            val sourceRepository = PracticeRepository(sourceDao)

            val payload = sourceRepository.captureDatabaseSnapshot(
                weeklyGoalMinutes = 240,
                customInstruments = listOf("Lute", "Glass Harmonica"),
                customFocusTags = listOf("Col legno")
            )
            val json = BackupAndReportManager.serializeBackupToJson(payload)
            val parsed = BackupAndReportManager.parseBackupFromJson(json)

            assertEquals(payload.pieces.size, parsed.pieces.size)
            assertEquals(payload.sessions.size, parsed.sessions.size)
            assertEquals(240, parsed.weeklyGoalMinutes)
            assertEquals(listOf("Lute", "Glass Harmonica"), parsed.customInstruments)

            val targetDao = OstinatoDatabase.createPracticeDao(targetDir)
            val targetRepository = PracticeRepository(targetDao)
            targetRepository.restoreDatabaseSnapshot(parsed)

            assertEquals(payload.pieces.size, targetDao.getPieceCount())
            assertEquals(payload.sessions.size, targetDao.observeAllSessions().first().size)
            assertEquals(
                payload.routineItems.size,
                targetDao.getAllRoutineItemsSnapshot().size
            )
            assertEquals(
                parsed.pieces.map { it.title }.sorted(),
                targetDao.getAllPiecesSnapshot().map { it.title }.sorted()
            )
            assertEquals(
                parsed.pieces.map { it.id }.sorted(),
                targetDao.getAllPiecesSnapshot().map { it.id }.sorted()
            )
        } finally {
            sourceDir.deleteRecursively()
            targetDir.deleteRecursively()
        }
    }

    @Test
    fun `preferences persist atomically`() = runBlocking {
        val dir = tempDir()
        try {
            val preferences = UserPreferencesRepository(dir)
            preferences.setThemeMode(ThemeMode.NIGHT_OLED)
            preferences.setPreferredDarkVariant(DarkVariant.OLED_BLACK)
            preferences.setWeeklyGoalMinutes(300)
            preferences.addCustomInstrument("Lute")
            preferences.saveTimerState(isRunning = true, startEpochMs = 1234L, accumulatedSec = 90)

            val reloaded = UserPreferencesRepository(dir)
            assertEquals(ThemeMode.NIGHT_OLED, reloaded.themeModeFlow.first())
            assertEquals(DarkVariant.OLED_BLACK, reloaded.preferredDarkVariantFlow.first())
            assertEquals(300, reloaded.weeklyGoalMinutesFlow.first())
            assertTrue(reloaded.allInstrumentsFlow.first().contains("Lute"))
            val timer = reloaded.persistedTimerFlow.first()
            assertTrue(timer.isRunning)
            assertEquals(1234L, timer.startEpochMs)
            assertEquals(90, timer.accumulatedSeconds)
        } finally {
            dir.deleteRecursively()
        }
    }
}
