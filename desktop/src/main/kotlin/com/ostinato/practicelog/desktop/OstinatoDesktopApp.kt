package com.ostinato.practicelog.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Analytics
import androidx.compose.material.icons.filled.HistoryEdu
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.PlayCircleFilled
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.ostinato.practicelog.data.local.OstinatoDatabase
import com.ostinato.practicelog.data.preferences.UserPreferencesRepository
import com.ostinato.practicelog.data.repository.PracticeRepository
import com.ostinato.practicelog.ui.MainViewModel
import com.ostinato.practicelog.ui.components.OstinatoTopBar
import com.ostinato.practicelog.ui.components.SettingsAndDataSheet
import com.ostinato.practicelog.ui.screens.AnalyticsScreen
import com.ostinato.practicelog.ui.screens.PracticeStudioScreen
import com.ostinato.practicelog.ui.screens.RepertoireScreen
import com.ostinato.practicelog.ui.screens.SessionJournalScreen
import com.ostinato.practicelog.ui.theme.OstinatoTheme
import com.ostinato.practicelog.util.AnalyticsCalculator
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class OstinatoTab(val label: String, val icon: ImageVector) {
    STUDIO("Studio", Icons.Default.PlayCircleFilled),
    JOURNAL("Journal", Icons.Default.HistoryEdu),
    REPERTOIRE("Repertoire", Icons.Default.LibraryMusic),
    ANALYTICS("Stats", Icons.Default.Analytics)
}

private class DesktopEnvironment {
    val preferences = UserPreferencesRepository(AppPaths.dataDir)
    val dao = OstinatoDatabase.createPracticeDao(AppPaths.dataDir)
    val repository = PracticeRepository(dao)
}

@Composable
fun OstinatoDesktopApp() {
    val environment = remember { DesktopEnvironment() }
    val viewModel = remember { MainViewModel(environment.repository, environment.preferences) }

    DisposableEffect(Unit) {
        onDispose { viewModel.metronomeEngine.release() }
    }

    // First run: populate the same demo repertoire, routines and history as the phone app.
    LaunchedEffect(Unit) {
        if (environment.preferences.shouldRunInitialSeed()) {
            runCatching {
                OstinatoDatabase.seedSampleData(environment.dao, forceReseed = false)
                environment.preferences.markInitialSeedCompleted()
            }
        }
    }

    val themeMode by viewModel.themeMode.collectAsState()
    val preferredDarkVariant by viewModel.preferredDarkVariant.collectAsState()
    val reducedAccents by viewModel.reducedAccents.collectAsState()
    val keepScreenAwake by viewModel.keepScreenAwake.collectAsState()
    val weeklyGoalMinutes by viewModel.weeklyGoalMinutes.collectAsState()
    val globalInstrumentFilter by viewModel.globalInstrumentFilter.collectAsState()
    val allInstruments by viewModel.allInstruments.collectAsState()
    val customInstruments by viewModel.customInstruments.collectAsState()
    val allFocusTags by viewModel.allFocusTags.collectAsState()
    val customFocusTags by viewModel.customFocusTags.collectAsState()

    val piecesWithSections by viewModel.piecesWithSections.collectAsState()
    val sessions by viewModel.sessions.collectAsState()
    val routines by viewModel.routines.collectAsState()
    val studioState by viewModel.studioState.collectAsState()
    val isMetronomePlaying by viewModel.isMetronomePlaying.collectAsState()
    val currentBeat by viewModel.currentMetronomeBeat.collectAsState()
    val beatPulseId by viewModel.beatPulseId.collectAsState()

    val filteredPiecesWithSections = remember(piecesWithSections, globalInstrumentFilter) {
        if (globalInstrumentFilter == "All") piecesWithSections
        else piecesWithSections.filter { it.piece.instrument.equals(globalInstrumentFilter, ignoreCase = true) }
    }
    val filteredSessions = remember(sessions, globalInstrumentFilter) {
        if (globalInstrumentFilter == "All") sessions
        else sessions.filter { it.instrument.equals(globalInstrumentFilter, ignoreCase = true) }
    }

    val weeklyStreak = remember(filteredSessions, weeklyGoalMinutes) {
        AnalyticsCalculator.calculateWeeklyConsistencyStreak(filteredSessions, weeklyGoalMinutes)
    }

    var activeTab by remember { mutableStateOf(OstinatoTab.STUDIO) }
    var showSettingsSheet by remember { mutableStateOf(false) }
    var settingsStatusMessage by remember { mutableStateOf<String?>(null) }

    fun saveText(title: String, suggestedName: String, label: String, extension: String, content: String) {
        val saved = DesktopFiles.saveTextFile(title, suggestedName, label, extension, content)
        settingsStatusMessage = if (saved != null) {
            "Saved to ${saved.absolutePath}"
        } else {
            "Export canceled."
        }
    }

    OstinatoTheme(
        themeMode = themeMode,
        preferredDarkVariant = preferredDarkVariant,
        reducedAccents = reducedAccents
    ) {
        Scaffold(
            modifier = Modifier.fillMaxSize(),
            topBar = {
                OstinatoTopBar(
                    currentThemeMode = themeMode,
                    preferredDarkVariant = preferredDarkVariant,
                    weeklyStreak = weeklyStreak,
                    globalInstrumentFilter = globalInstrumentFilter,
                    onSelectThemeMode = viewModel::setThemeMode,
                    onSelectDarkVariant = viewModel::setPreferredDarkVariant,
                    onOpenSettings = {
                        settingsStatusMessage = null
                        showSettingsSheet = true
                    }
                )
            }
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                NavigationRail(
                    modifier = Modifier.fillMaxHeight(),
                    containerColor = MaterialTheme.colorScheme.surface
                ) {
                    Spacer(Modifier.height(8.dp))
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.primaryContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.MusicNote,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                    Spacer(Modifier.height(18.dp))
                    OstinatoTab.entries.forEach { tab ->
                        NavigationRailItem(
                            selected = activeTab == tab,
                            onClick = { activeTab = tab },
                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                            label = { Text(tab.label) }
                        )
                    }
                    Spacer(Modifier.weight(1f))
                }

                VerticalDivider()

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                ) {
                    when (activeTab) {
                        OstinatoTab.STUDIO -> PracticeStudioScreen(
                            studioState = studioState,
                            piecesWithSections = filteredPiecesWithSections.ifEmpty { piecesWithSections },
                            sessions = sessions,
                            routines = routines,
                            allInstruments = allInstruments,
                            allFocusTags = allFocusTags,
                            keepScreenAwakeEnabled = keepScreenAwake,
                            isMetronomePlaying = isMetronomePlaying,
                            currentBeat = currentBeat,
                            beatPulseId = beatPulseId,
                            onToggleTimer = viewModel::toggleTimer,
                            onResetTimer = viewModel::resetTimer,
                            onAdjustMinutes = viewModel::adjustTimerMinutes,
                            onTargetDurationChange = viewModel::setTargetDurationMinutes,
                            onSelectPieceAndSection = viewModel::selectPieceForPractice,
                            onSelectInstrument = viewModel::setSelectedInstrument,
                            onSelectCategory = viewModel::setSelectedCategory,
                            onCustomTitleChange = viewModel::setCustomPieceTitle,
                            onBpmChange = viewModel::setMetronomeBpm,
                            onTimeSignatureChange = viewModel::setTimeSignature,
                            onCycleBeatAccent = viewModel::cycleBeatAccent,
                            onApplyJazzBackbeat = viewModel::applyJazzBackbeatPattern,
                            onSubdivisionChange = viewModel::setSubdivisionMode,
                            onToggleMetronomeMute = viewModel::toggleMetronomeMute,
                            onToggleMetronomePlay = viewModel::toggleMetronomePlayback,
                            onTapTempo = viewModel::registerTapTempo,
                            onMeasuresChange = viewModel::updateMeasuresPracticed,
                            onToggleFocusTag = viewModel::toggleFocusTag,
                            onAddCustomFocusTag = viewModel::addCustomFocusTag,
                            onNotesChange = viewModel::updateSessionNotes,
                            onNextGoalChange = viewModel::updateNextSessionGoal,
                            onAppendNoteTemplate = viewModel::appendNoteTemplate,
                            onMoodRatingChange = viewModel::setMoodRating,
                            onSaveSession = viewModel::saveCurrentPracticeSession,
                            onLogPastSession = viewModel::logPastPracticeSession,
                            onLoadRoutine = viewModel::loadRoutineIntoQueue,
                            onAddAdHocQueueItem = viewModel::addAdHocItemToQueue,
                            onSelectQueueIndex = viewModel::selectQueueItemIndex,
                            onExitQueueMode = viewModel::exitQueueMode,
                            onSaveQueueAsTemplate = viewModel::saveActiveQueueAsRoutineTemplate,
                            onDeleteRoutineTemplate = viewModel::deleteRoutineTemplate,
                            onSetMusicStandMode = viewModel::setMusicStandModeOpen,
                            onDismissBanner = viewModel::dismissSavedBanner
                        )

                        OstinatoTab.JOURNAL -> SessionJournalScreen(
                            sessions = filteredSessions,
                            piecesWithSections = piecesWithSections,
                            allInstruments = allInstruments,
                            allFocusTags = allFocusTags,
                            onLogPastSession = viewModel::logPastPracticeSession,
                            onUpdateSession = viewModel::updateExistingSession,
                            onDeleteSession = viewModel::deleteSession
                        )

                        OstinatoTab.REPERTOIRE -> RepertoireScreen(
                            piecesWithSections = filteredPiecesWithSections,
                            allInstruments = allInstruments,
                            onPracticeNow = { piece, section ->
                                viewModel.selectPieceForPractice(piece, section)
                                activeTab = OstinatoTab.STUDIO
                            },
                            onAddPiece = viewModel::addRepertoirePiece,
                            onUpdatePiece = viewModel::updateRepertoirePiece,
                            onDeletePiece = viewModel::deleteRepertoirePiece,
                            onAddSection = viewModel::addPieceSection,
                            onDeleteSection = viewModel::deletePieceSection
                        )

                        OstinatoTab.ANALYTICS -> AnalyticsScreen(
                            sessions = filteredSessions,
                            piecesWithSections = filteredPiecesWithSections,
                            weeklyGoalMinutes = weeklyGoalMinutes,
                            onUpdateWeeklyGoal = viewModel::updateWeeklyGoalMinutes,
                            onPracticePieceNow = { piece, section ->
                                viewModel.selectPieceForPractice(piece, section)
                                activeTab = OstinatoTab.STUDIO
                            }
                        )
                    }
                }
            }
        }

        if (showSettingsSheet) {
            SettingsAndDataSheet(
                themeMode = themeMode,
                preferredDarkVariant = preferredDarkVariant,
                reducedAccents = reducedAccents,
                keepScreenAwake = keepScreenAwake,
                globalInstrumentFilter = globalInstrumentFilter,
                allInstruments = allInstruments,
                customInstruments = customInstruments,
                customFocusTags = customFocusTags,
                statusMessage = settingsStatusMessage,
                onSelectThemeMode = viewModel::setThemeMode,
                onSelectDarkVariant = viewModel::setPreferredDarkVariant,
                onReducedAccentsChange = viewModel::setReducedAccents,
                onKeepScreenAwakeChange = viewModel::setKeepScreenAwake,
                onSelectGlobalInstrument = viewModel::setGlobalInstrumentFilter,
                onAddCustomInstrument = viewModel::addCustomInstrument,
                onRemoveCustomInstrument = viewModel::removeCustomInstrument,
                onAddCustomFocusTag = viewModel::addCustomFocusTag,
                onRemoveCustomFocusTag = viewModel::removeCustomFocusTag,
                onShareTeacherReport7Days = {
                    saveText(
                        title = "Export 7-day teacher report",
                        suggestedName = "ostinato_practice_report_7days_${fileTimestamp()}.md",
                        label = "Markdown report",
                        extension = "md",
                        content = viewModel.buildTeacherReportMarkdown(daysWindow = 7)
                    )
                },
                onShareTeacherReport30Days = {
                    saveText(
                        title = "Export 30-day teacher report",
                        suggestedName = "ostinato_practice_report_30days_${fileTimestamp()}.md",
                        label = "Markdown report",
                        extension = "md",
                        content = viewModel.buildTeacherReportMarkdown(daysWindow = 30)
                    )
                },
                onShareSessionsCsv = {
                    saveText(
                        title = "Export practice sessions CSV",
                        suggestedName = "ostinato_practice_sessions_${fileTimestamp()}.csv",
                        label = "CSV spreadsheet",
                        extension = "csv",
                        content = viewModel.buildSessionsCsv()
                    )
                },
                onExportBackupJson = {
                    val stamp = fileTimestamp()
                    viewModel.generateBackupJson { json ->
                        saveText(
                            title = "Export Ostinato backup",
                            suggestedName = "ostinato_practice_backup_$stamp.json",
                            label = "JSON backup",
                            extension = "json",
                            content = json
                        )
                    }
                },
                onImportBackupJson = {
                    val picked = DesktopFiles.openTextFile(
                        title = "Import Ostinato backup",
                        extensionLabel = "JSON backup",
                        extensions = arrayOf("json")
                    )
                    when {
                        picked == null -> settingsStatusMessage = "Import canceled."
                        picked.isFailure -> settingsStatusMessage =
                            "Could not open file: ${picked.exceptionOrNull()?.localizedMessage}"
                        else -> {
                            val jsonText = picked.getOrThrow().second
                            viewModel.restoreFromBackupJson(jsonText) { outcome ->
                                settingsStatusMessage = outcome.fold(
                                    onSuccess = { it },
                                    onFailure = { err -> "Invalid backup JSON: ${err.localizedMessage}" }
                                )
                            }
                        }
                    }
                },
                onClearAllData = viewModel::clearAllData,
                onReloadDemoData = {
                    viewModel.reloadDemoData()
                    settingsStatusMessage = "Musician demo repertoire, routines & history reloaded!"
                },
                onDismiss = { showSettingsSheet = false }
            )
        }
    }
}

private fun fileTimestamp(): String =
    SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(Date())
