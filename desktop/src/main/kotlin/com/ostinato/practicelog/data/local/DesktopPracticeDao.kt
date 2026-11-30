package com.ostinato.practicelog.data.local

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.sql.Connection
import java.sql.DriverManager
import java.sql.PreparedStatement
import java.sql.ResultSet
import java.sql.Statement

/**
 * Desktop implementation of [PracticeDao] backed by a plain SQLite database.
 *
 * Room's generated Android implementation is replaced with SQLite JDBC. Small
 * databases are read into a single immutable snapshot after every write, and the
 * room-style `Flow` queries are derived from that snapshot. This keeps the shared
 * repository and view model completely unchanged.
 */
class SqlitePracticeDao(private val dbFile: File) : PracticeDao {

    private data class DbSnapshot(
        val pieces: List<RepertoirePieceEntity> = emptyList(),
        val sections: List<PieceSectionEntity> = emptyList(),
        val sessions: List<PracticeSessionEntity> = emptyList(),
        val routines: List<RoutineTemplateEntity> = emptyList(),
        val routineItems: List<RoutineTemplateItemEntity> = emptyList()
    )

    private val writeMutex = Mutex()
    private val snapshot = MutableStateFlow(DbSnapshot())

    init {
        dbFile.absoluteFile.parentFile?.mkdirs()
        connect().use { connection ->
            connection.createStatement().use { statement ->
                statement.executeUpdate(CREATE_PIECES)
                statement.executeUpdate(CREATE_SECTIONS)
                statement.executeUpdate(CREATE_SESSIONS)
                statement.executeUpdate(CREATE_ROUTINES)
                statement.executeUpdate(CREATE_ROUTINE_ITEMS)
                statement.executeUpdate("CREATE INDEX IF NOT EXISTS index_piece_sections_pieceId ON piece_sections(pieceId)")
                statement.executeUpdate("CREATE INDEX IF NOT EXISTS index_practice_sessions_pieceId ON practice_sessions(pieceId)")
                statement.executeUpdate("CREATE INDEX IF NOT EXISTS index_practice_sessions_sectionId ON practice_sessions(sectionId)")
                statement.executeUpdate("CREATE INDEX IF NOT EXISTS index_practice_sessions_timestampEpochMillis ON practice_sessions(timestampEpochMillis)")
                statement.executeUpdate("CREATE INDEX IF NOT EXISTS index_routine_template_items_routineId ON routine_template_items(routineId)")
            }
        }
        snapshot.value = readSnapshot()
    }

    private fun connect(): Connection =
        DriverManager.getConnection("jdbc:sqlite:${dbFile.absolutePath}").apply {
            createStatement().use { it.execute("PRAGMA foreign_keys = ON") }
        }

    private suspend fun write(block: (Connection) -> Unit) {
        writeMutex.withLock {
            withContext(Dispatchers.IO) {
                connect().use { connection ->
                    connection.autoCommit = false
                    try {
                        block(connection)
                        connection.commit()
                    } catch (error: Throwable) {
                        runCatching { connection.rollback() }
                        throw error
                    }
                }
                snapshot.value = readSnapshot()
            }
        }
    }

    private fun readSnapshot(): DbSnapshot = connect().use { connection ->
        DbSnapshot(
            pieces = connection.prepareStatement(
                "SELECT * FROM repertoire_pieces " +
                    "ORDER BY CASE status WHEN 'LEARNING' THEN 1 WHEN 'POLISHING' THEN 2 ELSE 3 END, title ASC"
            ).use { it.queryAll(::readPiece) },
            sections = connection.prepareStatement(
                "SELECT * FROM piece_sections ORDER BY pieceId ASC, orderIndex ASC, id ASC"
            ).use { it.queryAll(::readSection) },
            sessions = connection.prepareStatement(
                "SELECT * FROM practice_sessions ORDER BY timestampEpochMillis DESC"
            ).use { it.queryAll(::readSession) },
            routines = connection.prepareStatement(
                "SELECT * FROM routine_templates ORDER BY createdAtEpochMillis DESC"
            ).use { it.queryAll(::readRoutine) },
            routineItems = connection.prepareStatement(
                "SELECT * FROM routine_template_items ORDER BY routineId ASC, orderIndex ASC, id ASC"
            ).use { it.queryAll(::readRoutineItem) }
        )
    }

    private fun <T> PreparedStatement.queryAll(mapper: (ResultSet) -> T): List<T> =
        executeQuery().use { resultSet ->
            buildList {
                while (resultSet.next()) add(mapper(resultSet))
            }
        }

    // --- Flow queries ---

    override fun observeAllPieces(): Flow<List<RepertoirePieceEntity>> =
        snapshot.map { it.pieces }.distinctUntilChanged()

    override fun observeAllPiecesWithSections(): Flow<List<PieceWithSections>> =
        snapshot.map { current ->
            current.pieces.map { piece ->
                PieceWithSections(
                    piece = piece,
                    sections = current.sections.filter { it.pieceId == piece.id }
                )
            }
        }.distinctUntilChanged()

    override fun observeAllSessions(): Flow<List<PracticeSessionEntity>> =
        snapshot.map { it.sessions }.distinctUntilChanged()

    override fun observeSessionsForPiece(pieceId: Long): Flow<List<PracticeSessionEntity>> =
        snapshot.map { current -> current.sessions.filter { it.pieceId == pieceId } }.distinctUntilChanged()

    override fun observeAllRoutinesWithItems(): Flow<List<RoutineWithItems>> =
        snapshot.map { current ->
            current.routines.map { routine ->
                RoutineWithItems(
                    routine = routine,
                    items = current.routineItems.filter { it.routineId == routine.id }
                )
            }
        }.distinctUntilChanged()

    // --- Snapshot reads ---

    override suspend fun getAllPiecesSnapshot(): List<RepertoirePieceEntity> = snapshot.value.pieces

    override suspend fun getPieceById(pieceId: Long): RepertoirePieceEntity? =
        snapshot.value.pieces.firstOrNull { it.id == pieceId }

    override suspend fun getPieceCount(): Int = snapshot.value.pieces.size

    override suspend fun getAllSectionsSnapshot(): List<PieceSectionEntity> = snapshot.value.sections

    override suspend fun getSectionById(sectionId: Long): PieceSectionEntity? =
        snapshot.value.sections.firstOrNull { it.id == sectionId }

    override suspend fun getSectionsForPiece(pieceId: Long): List<PieceSectionEntity> =
        snapshot.value.sections.filter { it.pieceId == pieceId }

    override suspend fun getAllSessionsSnapshot(): List<PracticeSessionEntity> = snapshot.value.sessions

    override suspend fun getAllRoutineTemplatesSnapshot(): List<RoutineTemplateEntity> =
        snapshot.value.routines

    override suspend fun getAllRoutineItemsSnapshot(): List<RoutineTemplateItemEntity> =
        snapshot.value.routineItems

    // --- Writes ---

    override suspend fun insertPiece(piece: RepertoirePieceEntity): Long {
        var insertedId = piece.id
        write { connection ->
            insertedId = connection.insertOrReplace(
                sql = """
                    INSERT OR REPLACE INTO repertoire_pieces
                    (id, title, composer, instrument, category, keySignature, timeSignatureBeats,
                     timeSignatureNoteValue, bestBpm, lastPracticedBpm, targetBpm, status,
                     practiceNotes, nextSessionGoal, totalMinutesPracticed,
                     lastPracticedAtEpochMillis, createdAtEpochMillis)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
                id = piece.id
            ) { statement ->
                statement.setString(2, piece.title)
                statement.setString(3, piece.composer)
                statement.setString(4, piece.instrument)
                statement.setString(5, piece.category)
                statement.setString(6, piece.keySignature)
                statement.setInt(7, piece.timeSignatureBeats)
                statement.setInt(8, piece.timeSignatureNoteValue)
                statement.setInt(9, piece.bestBpm)
                statement.setInt(10, piece.lastPracticedBpm)
                statement.setInt(11, piece.targetBpm)
                statement.setString(12, piece.status)
                statement.setString(13, piece.practiceNotes)
                statement.setString(14, piece.nextSessionGoal)
                statement.setInt(15, piece.totalMinutesPracticed)
                statement.setNullableLong(16, piece.lastPracticedAtEpochMillis)
                statement.setLong(17, piece.createdAtEpochMillis)
            }
        }
        return insertedId
    }

    override suspend fun updatePiece(piece: RepertoirePieceEntity) {
        write { connection ->
            connection.prepareStatement(
                """
                UPDATE repertoire_pieces SET
                    title = ?, composer = ?, instrument = ?, category = ?, keySignature = ?,
                    timeSignatureBeats = ?, timeSignatureNoteValue = ?, bestBpm = ?,
                    lastPracticedBpm = ?, targetBpm = ?, status = ?, practiceNotes = ?,
                    nextSessionGoal = ?, totalMinutesPracticed = ?, lastPracticedAtEpochMillis = ?,
                    createdAtEpochMillis = ?
                WHERE id = ?
                """.trimIndent()
            ).use { statement ->
                statement.setString(1, piece.title)
                statement.setString(2, piece.composer)
                statement.setString(3, piece.instrument)
                statement.setString(4, piece.category)
                statement.setString(5, piece.keySignature)
                statement.setInt(6, piece.timeSignatureBeats)
                statement.setInt(7, piece.timeSignatureNoteValue)
                statement.setInt(8, piece.bestBpm)
                statement.setInt(9, piece.lastPracticedBpm)
                statement.setInt(10, piece.targetBpm)
                statement.setString(11, piece.status)
                statement.setString(12, piece.practiceNotes)
                statement.setString(13, piece.nextSessionGoal)
                statement.setInt(14, piece.totalMinutesPracticed)
                statement.setNullableLong(15, piece.lastPracticedAtEpochMillis)
                statement.setLong(16, piece.createdAtEpochMillis)
                statement.setLong(17, piece.id)
                statement.executeUpdate()
            }
        }
    }

    override suspend fun deletePiece(piece: RepertoirePieceEntity) {
        deleteById("repertoire_pieces", piece.id)
    }

    override suspend fun insertSection(section: PieceSectionEntity): Long {
        var insertedId = section.id
        write { connection ->
            insertedId = connection.insertOrReplace(
                sql = """
                    INSERT OR REPLACE INTO piece_sections
                    (id, pieceId, name, orderIndex, bestBpm, lastPracticedBpm, targetBpm,
                     timeSignatureBeats, timeSignatureNoteValue, sectionNotes, nextSessionGoal,
                     totalMinutesPracticed, lastPracticedAtEpochMillis)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
                id = section.id
            ) { statement ->
                statement.setLong(2, section.pieceId)
                statement.setString(3, section.name)
                statement.setInt(4, section.orderIndex)
                statement.setInt(5, section.bestBpm)
                statement.setInt(6, section.lastPracticedBpm)
                statement.setInt(7, section.targetBpm)
                statement.setInt(8, section.timeSignatureBeats)
                statement.setInt(9, section.timeSignatureNoteValue)
                statement.setString(10, section.sectionNotes)
                statement.setString(11, section.nextSessionGoal)
                statement.setInt(12, section.totalMinutesPracticed)
                statement.setNullableLong(13, section.lastPracticedAtEpochMillis)
            }
        }
        return insertedId
    }

    override suspend fun updateSection(section: PieceSectionEntity) {
        write { connection ->
            connection.prepareStatement(
                """
                UPDATE piece_sections SET
                    pieceId = ?, name = ?, orderIndex = ?, bestBpm = ?, lastPracticedBpm = ?,
                    targetBpm = ?, timeSignatureBeats = ?, timeSignatureNoteValue = ?,
                    sectionNotes = ?, nextSessionGoal = ?, totalMinutesPracticed = ?,
                    lastPracticedAtEpochMillis = ?
                WHERE id = ?
                """.trimIndent()
            ).use { statement ->
                statement.setLong(1, section.pieceId)
                statement.setString(2, section.name)
                statement.setInt(3, section.orderIndex)
                statement.setInt(4, section.bestBpm)
                statement.setInt(5, section.lastPracticedBpm)
                statement.setInt(6, section.targetBpm)
                statement.setInt(7, section.timeSignatureBeats)
                statement.setInt(8, section.timeSignatureNoteValue)
                statement.setString(9, section.sectionNotes)
                statement.setString(10, section.nextSessionGoal)
                statement.setInt(11, section.totalMinutesPracticed)
                statement.setNullableLong(12, section.lastPracticedAtEpochMillis)
                statement.setLong(13, section.id)
                statement.executeUpdate()
            }
        }
    }

    override suspend fun deleteSection(section: PieceSectionEntity) {
        deleteById("piece_sections", section.id)
    }

    override suspend fun insertSession(session: PracticeSessionEntity): Long {
        var insertedId = session.id
        write { connection ->
            insertedId = connection.insertOrReplace(
                sql = """
                    INSERT OR REPLACE INTO practice_sessions
                    (id, pieceId, sectionId, pieceTitle, sectionName, composer, instrument,
                     category, durationMinutes, durationSecondsTotal, practicedBpm,
                     targetBpmSnapshot, measuresPracticed, focusTags, sessionNotes,
                     nextSessionGoal, moodRating, routineName, timestampEpochMillis)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent(),
                id = session.id
            ) { statement ->
                statement.setNullableLong(2, session.pieceId)
                statement.setNullableLong(3, session.sectionId)
                statement.setString(4, session.pieceTitle)
                statement.setString(5, session.sectionName)
                statement.setString(6, session.composer)
                statement.setString(7, session.instrument)
                statement.setString(8, session.category)
                statement.setInt(9, session.durationMinutes)
                statement.setInt(10, session.durationSecondsTotal)
                statement.setInt(11, session.practicedBpm)
                statement.setInt(12, session.targetBpmSnapshot)
                statement.setString(13, session.measuresPracticed)
                statement.setString(14, session.focusTags)
                statement.setString(15, session.sessionNotes)
                statement.setString(16, session.nextSessionGoal)
                statement.setInt(17, session.moodRating)
                statement.setString(18, session.routineName)
                statement.setLong(19, session.timestampEpochMillis)
            }
        }
        return insertedId
    }

    override suspend fun updateSession(session: PracticeSessionEntity) {
        write { connection ->
            connection.prepareStatement(
                """
                UPDATE practice_sessions SET
                    pieceId = ?, sectionId = ?, pieceTitle = ?, sectionName = ?, composer = ?,
                    instrument = ?, category = ?, durationMinutes = ?, durationSecondsTotal = ?,
                    practicedBpm = ?, targetBpmSnapshot = ?, measuresPracticed = ?, focusTags = ?,
                    sessionNotes = ?, nextSessionGoal = ?, moodRating = ?, routineName = ?,
                    timestampEpochMillis = ?
                WHERE id = ?
                """.trimIndent()
            ).use { statement ->
                statement.setNullableLong(1, session.pieceId)
                statement.setNullableLong(2, session.sectionId)
                statement.setString(3, session.pieceTitle)
                statement.setString(4, session.sectionName)
                statement.setString(5, session.composer)
                statement.setString(6, session.instrument)
                statement.setString(7, session.category)
                statement.setInt(8, session.durationMinutes)
                statement.setInt(9, session.durationSecondsTotal)
                statement.setInt(10, session.practicedBpm)
                statement.setInt(11, session.targetBpmSnapshot)
                statement.setString(12, session.measuresPracticed)
                statement.setString(13, session.focusTags)
                statement.setString(14, session.sessionNotes)
                statement.setString(15, session.nextSessionGoal)
                statement.setInt(16, session.moodRating)
                statement.setString(17, session.routineName)
                statement.setLong(18, session.timestampEpochMillis)
                statement.setLong(19, session.id)
                statement.executeUpdate()
            }
        }
    }

    override suspend fun deleteSession(session: PracticeSessionEntity) {
        deleteById("practice_sessions", session.id)
    }

    override suspend fun insertRoutineTemplate(routine: RoutineTemplateEntity): Long {
        var insertedId = routine.id
        write { connection ->
            insertedId = connection.insertOrReplace(
                sql = """
                    INSERT OR REPLACE INTO routine_templates
                    (id, name, description, instrument, createdAtEpochMillis)
                    VALUES (?, ?, ?, ?, ?)
                """.trimIndent(),
                id = routine.id
            ) { statement ->
                statement.setString(2, routine.name)
                statement.setString(3, routine.description)
                statement.setString(4, routine.instrument)
                statement.setLong(5, routine.createdAtEpochMillis)
            }
        }
        return insertedId
    }

    override suspend fun insertRoutineItems(items: List<RoutineTemplateItemEntity>) {
        if (items.isEmpty()) return
        write { connection ->
            connection.prepareStatement(
                """
                INSERT OR REPLACE INTO routine_template_items
                (id, routineId, orderIndex, pieceId, sectionId, customTitle, category,
                 targetMinutes, suggestedBpm, notesPrompt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """.trimIndent()
            ).use { statement ->
                items.forEach { item ->
                    statement.clearParameters()
                    if (item.id == 0L) statement.setNull(1, java.sql.Types.INTEGER)
                    else statement.setLong(1, item.id)
                    statement.setLong(2, item.routineId)
                    statement.setInt(3, item.orderIndex)
                    statement.setNullableLong(4, item.pieceId)
                    statement.setNullableLong(5, item.sectionId)
                    statement.setString(6, item.customTitle)
                    statement.setString(7, item.category)
                    statement.setInt(8, item.targetMinutes)
                    statement.setInt(9, item.suggestedBpm)
                    statement.setString(10, item.notesPrompt)
                    statement.executeUpdate()
                }
            }
        }
    }

    override suspend fun deleteItemsForRoutine(routineId: Long) {
        write { connection ->
            connection.prepareStatement("DELETE FROM routine_template_items WHERE routineId = ?").use {
                it.setLong(1, routineId)
                it.executeUpdate()
            }
        }
    }

    override suspend fun deleteRoutineTemplate(routine: RoutineTemplateEntity) {
        deleteById("routine_templates", routine.id)
    }

    override suspend fun deleteAllSessions() = deleteAll("practice_sessions")

    override suspend fun deleteAllSections() = deleteAll("piece_sections")

    override suspend fun deleteAllPieces() = deleteAll("repertoire_pieces")

    override suspend fun deleteAllRoutineItems() = deleteAll("routine_template_items")

    override suspend fun deleteAllRoutineTemplates() = deleteAll("routine_templates")

    private suspend fun deleteById(table: String, id: Long) {
        write { connection ->
            connection.prepareStatement("DELETE FROM $table WHERE id = ?").use {
                it.setLong(1, id)
                it.executeUpdate()
            }
        }
    }

    private suspend fun deleteAll(table: String) {
        write { connection ->
            connection.createStatement().use { it.executeUpdate("DELETE FROM $table") }
        }
    }

    private fun Connection.insertOrReplace(
        sql: String,
        id: Long,
        bind: (PreparedStatement) -> Unit
    ): Long = prepareStatement(sql, Statement.RETURN_GENERATED_KEYS).use { statement ->
        if (id == 0L) statement.setNull(1, java.sql.Types.INTEGER) else statement.setLong(1, id)
        bind(statement)
        statement.executeUpdate()
        statement.generatedKeys.use { keys ->
            if (keys.next()) keys.getLong(1) else id
        }
    }

    private fun PreparedStatement.setNullableLong(index: Int, value: Long?) {
        if (value == null) setNull(index, java.sql.Types.INTEGER) else setLong(index, value)
    }

    private fun ResultSet.nullableLong(column: String): Long? {
        val value = getLong(column)
        return if (wasNull()) null else value
    }

    // --- Row mapping ---

    private fun readPiece(rs: ResultSet) = RepertoirePieceEntity(
        id = rs.getLong("id"),
        title = rs.getString("title"),
        composer = rs.getString("composer"),
        instrument = rs.getString("instrument"),
        category = rs.getString("category"),
        keySignature = rs.getString("keySignature"),
        timeSignatureBeats = rs.getInt("timeSignatureBeats"),
        timeSignatureNoteValue = rs.getInt("timeSignatureNoteValue"),
        bestBpm = rs.getInt("bestBpm"),
        lastPracticedBpm = rs.getInt("lastPracticedBpm"),
        targetBpm = rs.getInt("targetBpm"),
        status = rs.getString("status"),
        practiceNotes = rs.getString("practiceNotes"),
        nextSessionGoal = rs.getString("nextSessionGoal"),
        totalMinutesPracticed = rs.getInt("totalMinutesPracticed"),
        lastPracticedAtEpochMillis = rs.nullableLong("lastPracticedAtEpochMillis"),
        createdAtEpochMillis = rs.getLong("createdAtEpochMillis")
    )

    private fun readSection(rs: ResultSet) = PieceSectionEntity(
        id = rs.getLong("id"),
        pieceId = rs.getLong("pieceId"),
        name = rs.getString("name"),
        orderIndex = rs.getInt("orderIndex"),
        bestBpm = rs.getInt("bestBpm"),
        lastPracticedBpm = rs.getInt("lastPracticedBpm"),
        targetBpm = rs.getInt("targetBpm"),
        timeSignatureBeats = rs.getInt("timeSignatureBeats"),
        timeSignatureNoteValue = rs.getInt("timeSignatureNoteValue"),
        sectionNotes = rs.getString("sectionNotes"),
        nextSessionGoal = rs.getString("nextSessionGoal"),
        totalMinutesPracticed = rs.getInt("totalMinutesPracticed"),
        lastPracticedAtEpochMillis = rs.nullableLong("lastPracticedAtEpochMillis")
    )

    private fun readSession(rs: ResultSet) = PracticeSessionEntity(
        id = rs.getLong("id"),
        pieceId = rs.nullableLong("pieceId"),
        sectionId = rs.nullableLong("sectionId"),
        pieceTitle = rs.getString("pieceTitle"),
        sectionName = rs.getString("sectionName"),
        composer = rs.getString("composer"),
        instrument = rs.getString("instrument"),
        category = rs.getString("category"),
        durationMinutes = rs.getInt("durationMinutes"),
        durationSecondsTotal = rs.getInt("durationSecondsTotal"),
        practicedBpm = rs.getInt("practicedBpm"),
        targetBpmSnapshot = rs.getInt("targetBpmSnapshot"),
        measuresPracticed = rs.getString("measuresPracticed"),
        focusTags = rs.getString("focusTags"),
        sessionNotes = rs.getString("sessionNotes"),
        nextSessionGoal = rs.getString("nextSessionGoal"),
        moodRating = rs.getInt("moodRating"),
        routineName = rs.getString("routineName"),
        timestampEpochMillis = rs.getLong("timestampEpochMillis")
    )

    private fun readRoutine(rs: ResultSet) = RoutineTemplateEntity(
        id = rs.getLong("id"),
        name = rs.getString("name"),
        description = rs.getString("description"),
        instrument = rs.getString("instrument"),
        createdAtEpochMillis = rs.getLong("createdAtEpochMillis")
    )

    private fun readRoutineItem(rs: ResultSet) = RoutineTemplateItemEntity(
        id = rs.getLong("id"),
        routineId = rs.getLong("routineId"),
        orderIndex = rs.getInt("orderIndex"),
        pieceId = rs.nullableLong("pieceId"),
        sectionId = rs.nullableLong("sectionId"),
        customTitle = rs.getString("customTitle"),
        category = rs.getString("category"),
        targetMinutes = rs.getInt("targetMinutes"),
        suggestedBpm = rs.getInt("suggestedBpm"),
        notesPrompt = rs.getString("notesPrompt")
    )

    private companion object {
        const val CREATE_PIECES = """
            CREATE TABLE IF NOT EXISTS repertoire_pieces (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                title TEXT NOT NULL,
                composer TEXT NOT NULL,
                instrument TEXT NOT NULL,
                category TEXT NOT NULL,
                keySignature TEXT NOT NULL,
                timeSignatureBeats INTEGER NOT NULL,
                timeSignatureNoteValue INTEGER NOT NULL,
                bestBpm INTEGER NOT NULL,
                lastPracticedBpm INTEGER NOT NULL,
                targetBpm INTEGER NOT NULL,
                status TEXT NOT NULL,
                practiceNotes TEXT NOT NULL,
                nextSessionGoal TEXT NOT NULL,
                totalMinutesPracticed INTEGER NOT NULL,
                lastPracticedAtEpochMillis INTEGER,
                createdAtEpochMillis INTEGER NOT NULL
            )
        """

        const val CREATE_SECTIONS = """
            CREATE TABLE IF NOT EXISTS piece_sections (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                pieceId INTEGER NOT NULL,
                name TEXT NOT NULL,
                orderIndex INTEGER NOT NULL,
                bestBpm INTEGER NOT NULL,
                lastPracticedBpm INTEGER NOT NULL,
                targetBpm INTEGER NOT NULL,
                timeSignatureBeats INTEGER NOT NULL,
                timeSignatureNoteValue INTEGER NOT NULL,
                sectionNotes TEXT NOT NULL,
                nextSessionGoal TEXT NOT NULL,
                totalMinutesPracticed INTEGER NOT NULL,
                lastPracticedAtEpochMillis INTEGER,
                FOREIGN KEY(pieceId) REFERENCES repertoire_pieces(id) ON DELETE CASCADE
            )
        """

        const val CREATE_SESSIONS = """
            CREATE TABLE IF NOT EXISTS practice_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                pieceId INTEGER,
                sectionId INTEGER,
                pieceTitle TEXT NOT NULL,
                sectionName TEXT NOT NULL,
                composer TEXT NOT NULL,
                instrument TEXT NOT NULL,
                category TEXT NOT NULL,
                durationMinutes INTEGER NOT NULL,
                durationSecondsTotal INTEGER NOT NULL,
                practicedBpm INTEGER NOT NULL,
                targetBpmSnapshot INTEGER NOT NULL,
                measuresPracticed TEXT NOT NULL,
                focusTags TEXT NOT NULL,
                sessionNotes TEXT NOT NULL,
                nextSessionGoal TEXT NOT NULL,
                moodRating INTEGER NOT NULL,
                routineName TEXT NOT NULL,
                timestampEpochMillis INTEGER NOT NULL
            )
        """

        const val CREATE_ROUTINES = """
            CREATE TABLE IF NOT EXISTS routine_templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                instrument TEXT NOT NULL,
                createdAtEpochMillis INTEGER NOT NULL
            )
        """

        const val CREATE_ROUTINE_ITEMS = """
            CREATE TABLE IF NOT EXISTS routine_template_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                routineId INTEGER NOT NULL,
                orderIndex INTEGER NOT NULL,
                pieceId INTEGER,
                sectionId INTEGER,
                customTitle TEXT NOT NULL,
                category TEXT NOT NULL,
                targetMinutes INTEGER NOT NULL,
                suggestedBpm INTEGER NOT NULL,
                notesPrompt TEXT NOT NULL,
                FOREIGN KEY(routineId) REFERENCES routine_templates(id) ON DELETE CASCADE
            )
        """
    }
}
