/*
 * Ostinato Web — local-first data store.
 *
 * Everything lives in localStorage. The shape intentionally mirrors the Room
 * entities so the JSON backup exchanged with the Android and desktop apps is
 * interchangeable (schemaVersion 2).
 */
(function () {
  const OU = window.OU;
  const STORAGE_KEY = "ostinato.web.v2";
  const BACKUP_SCHEMA_VERSION = 2;

  const clone = (value) => JSON.parse(JSON.stringify(value));

  const DEFAULT_STUDIO = () => ({
    isQueueMode: false,
    activeRoutineName: "",
    queueItems: [],
    activeQueueIndex: 0,
    selectedPieceId: null,
    selectedSectionId: null,
    customPieceTitle: "",
    sectionName: "",
    customComposer: "",
    selectedInstrument: "Piano",
    selectedCategory: "REPERTOIRE",
    targetDurationMinutes: 0,
    metronomeBpm: 92,
    targetBpm: 120,
    beatsPerMeasure: 4,
    noteValuePerBeat: 4,
    beatPattern: OU.defaultBeatPattern(4),
    subdivisionMode: "QUARTER",
    metronomeMuted: false,
    measuresPracticed: "",
    selectedFocusTags: ["Technique", "Dynamics"],
    sessionNotes: "",
    nextSessionGoal: "",
    moodRating: 4,
  });

  const DEFAULT_PREFS = () => ({
    themeMode: "DAY",
    darkVariant: "STAGE_AMBER",
    reducedAccents: true,
    keepScreenAwake: true,
    weeklyGoalMinutes: 180,
    globalInstrumentFilter: "All",
    customInstruments: [],
    customFocusTags: [],
  });

  class Store {
    constructor() {
      this.state = this.load();
      this.listeners = new Set();
      this.ensureInitialSelection();
    }

    // ---------------------------------------------------------------- storage

    freshState(seed = true) {
      const base = seed
        ? window.OstinatoSeed.buildSeed()
        : { pieces: [], sections: [], sessions: [], routines: [], routineItems: [] };
      const counters = {
        piece: maxId(base.pieces),
        section: maxId(base.sections),
        session: maxId(base.sessions),
        routine: maxId(base.routines),
        routineItem: maxId(base.routineItems),
      };
      return {
        version: 1,
        seedCompleted: seed,
        prefs: {
          ...DEFAULT_PREFS(),
          weeklyGoalMinutes: base.weeklyGoalMinutes ?? 180,
          customInstruments: base.customInstruments ?? [],
          customFocusTags: base.customFocusTags ?? [],
        },
        pieces: base.pieces,
        sections: base.sections,
        sessions: base.sessions,
        routines: base.routines,
        routineItems: base.routineItems,
        counters,
        studio: DEFAULT_STUDIO(),
        timer: { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 },
      };
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return this.freshState(true);
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.pieces)) return this.freshState(true);
        const merged = this.freshState(false);
        const state = {
          ...merged,
          ...parsed,
          prefs: { ...DEFAULT_PREFS(), ...(parsed.prefs || {}) },
          studio: { ...DEFAULT_STUDIO(), ...(parsed.studio || {}) },
          timer: { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0, ...(parsed.timer || {}) },
        };
        state.counters = {
          piece: Math.max(parsed.counters?.piece || 0, maxId(state.pieces)),
          section: Math.max(parsed.counters?.section || 0, maxId(state.sections)),
          session: Math.max(parsed.counters?.session || 0, maxId(state.sessions)),
          routine: Math.max(parsed.counters?.routine || 0, maxId(state.routines)),
          routineItem: Math.max(parsed.counters?.routineItem || 0, maxId(state.routineItems)),
        };
        state.studio.beatPattern = OU.normalizePattern(
          state.studio.beatPattern,
          state.studio.beatsPerMeasure
        );
        state.studio.selectedFocusTags = Array.isArray(state.studio.selectedFocusTags)
          ? state.studio.selectedFocusTags
          : ["Technique", "Dynamics"];
        return state;
      } catch (error) {
        console.warn("Ostinato: could not read local data, starting fresh.", error);
        return this.freshState(true);
      }
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch (error) {
        console.warn("Ostinato: could not persist local data.", error);
      }
      this.listeners.forEach((fn) => {
        try { fn(this.state); } catch (error) { console.warn(error); }
      });
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    // ---------------------------------------------------------------- getters

    get prefs() { return this.state.prefs; }
    get studio() { return this.state.studio; }
    get timer() { return this.state.timer; }

    get pieces() {
      return [...this.state.pieces].sort(comparePieces);
    }

    get sessions() {
      return [...this.state.sessions].sort((a, b) => b.timestampEpochMillis - a.timestampEpochMillis);
    }

    get routines() {
      return [...this.state.routines]
        .sort((a, b) => b.createdAtEpochMillis - a.createdAtEpochMillis)
        .map((routine) => ({
          ...routine,
          items: this.state.routineItems
            .filter((item) => item.routineId === routine.id)
            .sort((a, b) => a.orderIndex - b.orderIndex || a.id - b.id),
        }));
    }

    getPiece(id) {
      return this.state.pieces.find((p) => p.id === Number(id)) || null;
    }

    getSection(id) {
      return this.state.sections.find((s) => s.id === Number(id)) || null;
    }

    sectionsForPiece(id) {
      return this.state.sections
        .filter((s) => s.pieceId === Number(id))
        .sort((a, b) => a.orderIndex - b.orderIndex || a.id - b.id);
    }

    piecesWithSections() {
      return this.pieces.map((piece) => ({ piece, sections: this.sectionsForPiece(piece.id) }));
    }

    filteredPiecesWithSections() {
      const filter = this.prefs.globalInstrumentFilter;
      const list = this.piecesWithSections();
      if (!filter || filter === "All") return list;
      return list.filter(({ piece }) => piece.instrument.toLowerCase() === filter.toLowerCase());
    }

    filteredSessions() {
      const filter = this.prefs.globalInstrumentFilter;
      const list = this.sessions;
      if (!filter || filter === "All") return list;
      return list.filter((s) => s.instrument.toLowerCase() === filter.toLowerCase());
    }

    allInstruments() {
      return [...new Set([...OU.DEFAULT_INSTRUMENTS, ...this.prefs.customInstruments])]
        .filter(Boolean);
    }

    allFocusTags() {
      return [...new Set([...OU.BUILT_IN_FOCUS_TAGS, ...this.prefs.customFocusTags])]
        .filter(Boolean);
    }

    ensureInitialSelection() {
      const studio = this.state.studio;
      const first = this.pieces[0];
      if (!first) return;
      if (studio.selectedPieceId == null && !studio.customPieceTitle) {
        this.applyPieceToStudio(first.id, null, { keepTimer: true });
      }
    }

    // ---------------------------------------------------------------- prefs

    setPref(key, value) {
      this.state.prefs[key] = value;
      this.save();
    }

    setThemeMode(mode) {
      this.state.prefs.themeMode = mode;
      if (mode === "NIGHT_STAGE") this.state.prefs.darkVariant = "STAGE_AMBER";
      if (mode === "NIGHT_OLED") this.state.prefs.darkVariant = "OLED_BLACK";
      this.save();
    }

    setDarkVariant(variant) {
      this.state.prefs.darkVariant = variant;
      const mode = this.state.prefs.themeMode;
      if (mode === "NIGHT_STAGE" || mode === "NIGHT_OLED") {
        this.state.prefs.themeMode = variant === "OLED_BLACK" ? "NIGHT_OLED" : "NIGHT_STAGE";
      }
      this.save();
    }

    cycleVisualMode() {
      const order = ["DAY", "NIGHT_STAGE", "NIGHT_OLED", "SYSTEM"];
      const current = order.indexOf(this.state.prefs.themeMode);
      this.setThemeMode(order[(current + 1) % order.length]);
    }

    addCustomInstrument(value) {
      const clean = String(value || "").trim().replaceAll("|", "");
      if (!clean) return;
      const known = [...OU.DEFAULT_INSTRUMENTS, ...this.state.prefs.customInstruments];
      if (!known.some((item) => item.toLowerCase() === clean.toLowerCase())) {
        this.state.prefs.customInstruments.push(clean);
        this.save();
      }
    }

    removeCustomInstrument(value) {
      this.state.prefs.customInstruments = this.state.prefs.customInstruments
        .filter((item) => item.toLowerCase() !== String(value).toLowerCase());
      if (String(this.state.prefs.globalInstrumentFilter).toLowerCase() === String(value).toLowerCase()) {
        this.state.prefs.globalInstrumentFilter = "All";
      }
      this.save();
    }

    addCustomFocusTag(value) {
      const clean = String(value || "").trim().replaceAll("|", "").replaceAll(",", "");
      if (!clean) return;
      const known = [...OU.BUILT_IN_FOCUS_TAGS, ...this.state.prefs.customFocusTags];
      if (!known.some((item) => item.toLowerCase() === clean.toLowerCase())) {
        this.state.prefs.customFocusTags.push(clean);
        this.save();
      }
    }

    removeCustomFocusTag(value) {
      this.state.prefs.customFocusTags = this.state.prefs.customFocusTags
        .filter((item) => item.toLowerCase() !== String(value).toLowerCase());
      this.save();
    }

    // ---------------------------------------------------------------- studio

    setStudio(patch, { save = true } = {}) {
      Object.assign(this.state.studio, patch);
      this.state.studio.beatPattern = OU.normalizePattern(
        this.state.studio.beatPattern,
        this.state.studio.beatsPerMeasure
      );
      if (save) this.save();
    }

    applyPieceToStudio(pieceId, sectionId = null, { keepTimer = false } = {}) {
      const piece = this.getPiece(pieceId);
      if (!piece) return;
      const section = sectionId ? this.getSection(sectionId) : null;
      const beats = section?.timeSignatureBeats ?? piece.timeSignatureBeats;
      const noteVal = section?.timeSignatureNoteValue ?? piece.timeSignatureNoteValue;
      const startBpm = section?.lastPracticedBpm ?? piece.lastPracticedBpm;
      const targetBpm = section?.targetBpm ?? piece.targetBpm;

      const patch = {
        isQueueMode: false,
        activeRoutineName: "",
        queueItems: [],
        activeQueueIndex: 0,
        selectedPieceId: piece.id,
        selectedSectionId: section?.id ?? null,
        customPieceTitle: piece.title,
        sectionName: section?.name ?? "",
        customComposer: piece.composer,
        selectedInstrument: piece.instrument,
        selectedCategory: piece.category,
        metronomeBpm: startBpm,
        targetBpm,
        beatsPerMeasure: beats,
        noteValuePerBeat: noteVal,
        beatPattern: OU.defaultBeatPattern(beats),
        subdivisionMode: noteVal === 8 && beats % 3 === 0 ? "QUARTER" : this.state.studio.subdivisionMode,
        measuresPracticed: "",
        nextSessionGoal: "",
      };
      Object.assign(this.state.studio, patch);
      if (!keepTimer) {
        this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      }
      this.save();
    }

    clearPieceSelection() {
      Object.assign(this.state.studio, {
        isQueueMode: false,
        activeRoutineName: "",
        queueItems: [],
        activeQueueIndex: 0,
        selectedPieceId: null,
        selectedSectionId: null,
        customPieceTitle: "Warmup & Scale Technique",
        sectionName: "",
        customComposer: "",
        selectedCategory: "TECHNIQUE",
        targetBpm: 120,
        measuresPracticed: "",
        nextSessionGoal: "",
      });
      this.save();
    }

    setMetronomeBpm(value) {
      const bpm = OU.clamp(Math.round(Number(value) || 92), 20, 300);
      this.state.studio.metronomeBpm = bpm;
      this.syncQueueField({ practicedBpm: bpm });
      this.save();
    }

    setTimeSignature(beats, noteValue) {
      const clamped = OU.clamp(Math.round(Number(beats) || 4), 1, 16);
      this.state.studio.beatsPerMeasure = clamped;
      this.state.studio.noteValuePerBeat = Number(noteValue) || 4;
      this.state.studio.beatPattern = OU.defaultBeatPattern(clamped);
      this.save();
    }

    cycleBeatAccent(beatOneBased) {
      const idx = Number(beatOneBased) - 1;
      const pattern = this.state.studio.beatPattern;
      if (idx < 0 || idx >= pattern.length) return;
      pattern[idx] = OU.cycleAccent(pattern[idx]);
      this.save();
    }

    applyJazzBackbeat() {
      this.state.studio.beatsPerMeasure = 4;
      this.state.studio.noteValuePerBeat = 4;
      this.state.studio.beatPattern = ["MUTE", "ACCENT", "MUTE", "ACCENT"];
      this.state.studio.subdivisionMode = "SWING_EIGHTH";
      this.save();
    }

    setSubdivision(mode) {
      if (!OU.SUBDIVISIONS[mode]) return;
      this.state.studio.subdivisionMode = mode;
      this.save();
    }

    toggleMetronomeMute() {
      this.state.studio.metronomeMuted = !this.state.studio.metronomeMuted;
      this.save();
    }

    toggleFocusTag(tag) {
      const tags = new Set(this.state.studio.selectedFocusTags);
      if (tags.has(tag)) tags.delete(tag); else tags.add(tag);
      this.state.studio.selectedFocusTags = [...tags];
      this.save();
    }

    appendNoteTemplate(text) {
      const current = this.state.studio.sessionNotes;
      const prefix = current.trim() ? "\n• " : "• ";
      this.state.studio.sessionNotes = current + prefix + text;
      this.save();
    }

    // ---------------------------------------------------------------- timer

    getElapsedSeconds(now = Date.now()) {
      const timer = this.state.timer;
      if (timer.isRunning && timer.startEpochMs > 0) {
        return timer.accumulatedSeconds + Math.max(0, Math.floor((now - timer.startEpochMs) / 1000));
      }
      return timer.accumulatedSeconds;
    }

    startTimer() {
      if (this.state.timer.isRunning) return;
      this.state.timer = {
        isRunning: true,
        startEpochMs: Date.now(),
        accumulatedSeconds: this.getElapsedSeconds(),
      };
      this.save();
    }

    pauseTimer() {
      if (this.state.timer.isRunning) {
        this.state.timer.accumulatedSeconds = this.getElapsedSeconds();
        this.state.timer.isRunning = false;
        this.state.timer.startEpochMs = 0;
      } else {
        this.state.timer.accumulatedSeconds = this.getElapsedSeconds();
      }
      this.save();
    }

    toggleTimer() {
      if (this.state.timer.isRunning) this.pauseTimer(); else this.startTimer();
    }

    resetTimer() {
      this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      this.save();
    }

    adjustTimerMinutes(delta) {
      const elapsed = Math.max(0, this.getElapsedSeconds() + delta * 60);
      const running = this.state.timer.isRunning;
      this.state.timer = {
        isRunning: running,
        startEpochMs: running ? Date.now() : 0,
        accumulatedSeconds: elapsed,
      };
      this.save();
    }

    setTargetDuration(minutes) {
      this.state.studio.targetDurationMinutes = OU.clamp(Math.round(Number(minutes) || 0), 0, 240);
      this.syncQueueField({ targetMinutes: this.state.studio.targetDurationMinutes });
      this.save();
    }

    // ---------------------------------------------------------------- queue

    syncQueueField(patch) {
      const studio = this.state.studio;
      if (!studio.isQueueMode) return;
      const idx = studio.activeQueueIndex;
      const item = studio.queueItems[idx];
      if (!item) return;
      Object.assign(item, patch);
    }

    syncCurrentFieldsBackToQueue() {
      const s = this.state.studio;
      if (!s.isQueueMode) return;
      const item = s.queueItems[s.activeQueueIndex];
      if (!item) return;
      Object.assign(item, {
        title: s.customPieceTitle || item.title,
        instrument: s.selectedInstrument,
        elapsedSeconds: this.getElapsedSeconds(),
        targetMinutes: s.targetDurationMinutes > 0 ? s.targetDurationMinutes : item.targetMinutes,
        practicedBpm: s.metronomeBpm,
        measuresPracticed: s.measuresPracticed,
        selectedFocusTags: [...s.selectedFocusTags],
        sessionNotes: s.sessionNotes,
        nextSessionGoal: s.nextSessionGoal,
        moodRating: s.moodRating,
      });
    }

    applyQueueItemToStudio(index) {
      const s = this.state.studio;
      const item = s.queueItems[index];
      if (!item) return;
      this.state.timer = {
        isRunning: false,
        startEpochMs: 0,
        accumulatedSeconds: item.elapsedSeconds || 0,
      };
      Object.assign(s, {
        activeQueueIndex: index,
        selectedPieceId: item.pieceId ?? null,
        selectedSectionId: item.sectionId ?? null,
        customPieceTitle: item.title,
        sectionName: item.sectionName || "",
        customComposer: item.composer || "",
        selectedInstrument: item.instrument,
        selectedCategory: item.category,
        targetDurationMinutes: item.targetMinutes,
        metronomeBpm: item.practicedBpm,
        targetBpm: item.targetBpm,
        beatsPerMeasure: item.timeSignatureBeats,
        noteValuePerBeat: item.timeSignatureNoteValue,
        beatPattern: OU.defaultBeatPattern(item.timeSignatureBeats),
        measuresPracticed: item.measuresPracticed || "",
        selectedFocusTags: item.selectedFocusTags?.length ? [...item.selectedFocusTags] : ["Technique"],
        sessionNotes: item.sessionNotes || "",
        nextSessionGoal: item.nextSessionGoal || "",
        moodRating: item.moodRating || 4,
      });
      this.save();
    }

    selectQueueIndex(index) {
      const s = this.state.studio;
      if (!s.isQueueMode || index < 0 || index >= s.queueItems.length || index === s.activeQueueIndex) return;
      this.pauseTimer();
      this.syncCurrentFieldsBackToQueue();
      this.applyQueueItemToStudio(index);
    }

    exitQueueMode() {
      this.pauseTimer();
      Object.assign(this.state.studio, {
        isQueueMode: false,
        activeRoutineName: "",
        queueItems: [],
        activeQueueIndex: 0,
        targetDurationMinutes: 0,
      });
      this.save();
    }

    loadRoutineIntoQueue(routineId) {
      const routine = this.routines.find((r) => r.id === Number(routineId));
      if (!routine || routine.items.length === 0) return;
      this.pauseTimer();
      const items = routine.items.map((item) => {
        const piece = item.pieceId ? this.getPiece(item.pieceId) : null;
        const section = item.sectionId ? this.getSection(item.sectionId) : null;
        const beats = section?.timeSignatureBeats ?? piece?.timeSignatureBeats ?? 4;
        const noteVal = section?.timeSignatureNoteValue ?? piece?.timeSignatureNoteValue ?? 4;
        return {
          uid: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          pieceId: piece?.id ?? null,
          sectionId: section?.id ?? null,
          title: piece?.title || item.customTitle,
          sectionName: section?.name || "",
          composer: piece?.composer || "",
          instrument: piece?.instrument || routine.instrument || "Piano",
          category: piece?.category || item.category || "TECHNIQUE",
          targetMinutes: item.targetMinutes,
          elapsedSeconds: 0,
          practicedBpm: section?.lastPracticedBpm ?? piece?.lastPracticedBpm ?? item.suggestedBpm,
          targetBpm: section?.targetBpm ?? piece?.targetBpm ?? item.suggestedBpm,
          timeSignatureBeats: beats,
          timeSignatureNoteValue: noteVal,
          measuresPracticed: "",
          selectedFocusTags: ["Technique"],
          sessionNotes: "",
          nextSessionGoal: "",
          moodRating: 4,
          notesPrompt: item.notesPrompt || "",
          isLogged: false,
        };
      });
      Object.assign(this.state.studio, {
        isQueueMode: true,
        activeRoutineName: routine.name,
        queueItems: items,
        activeQueueIndex: 0,
      });
      this.applyQueueItemToStudio(0);
      this.banner = `Loaded routine: ${routine.name}`;
    }

    addAdHocQueueItem(pieceId, sectionId, customTitle, targetMinutes) {
      const s = this.state.studio;
      const piece = pieceId ? this.getPiece(pieceId) : null;
      const section = sectionId ? this.getSection(sectionId) : null;
      const existing = s.isQueueMode ? s.queueItems : [];
      this.syncCurrentFieldsBackToQueue();
      const item = {
        uid: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        pieceId: piece?.id ?? null,
        sectionId: section?.id ?? null,
        title: piece?.title || customTitle || "Practice Block",
        sectionName: section?.name || "",
        composer: piece?.composer || "",
        instrument: piece?.instrument || s.selectedInstrument,
        category: piece?.category || "TECHNIQUE",
        targetMinutes: OU.clamp(Number(targetMinutes) || 10, 1, 180),
        elapsedSeconds: 0,
        practicedBpm: section?.lastPracticedBpm ?? piece?.lastPracticedBpm ?? s.metronomeBpm,
        targetBpm: section?.targetBpm ?? piece?.targetBpm ?? s.targetBpm,
        timeSignatureBeats: section?.timeSignatureBeats ?? piece?.timeSignatureBeats ?? 4,
        timeSignatureNoteValue: section?.timeSignatureNoteValue ?? piece?.timeSignatureNoteValue ?? 4,
        measuresPracticed: "",
        selectedFocusTags: ["Technique"],
        sessionNotes: "",
        nextSessionGoal: "",
        moodRating: 4,
        notesPrompt: "",
        isLogged: false,
      };
      s.isQueueMode = true;
      s.activeRoutineName = s.activeRoutineName || "Custom Practice Queue";
      s.queueItems = [...existing, item];
      if (existing.length === 0) s.activeQueueIndex = 0;
      this.save();
      if (existing.length === 0) this.applyQueueItemToStudio(0);
    }

    // ---------------------------------------------------------------- pieces

    addPiece(data) {
      const id = ++this.state.counters.piece;
      const initial = OU.clamp(Number(data.initialBpm) || 80, 20, 320);
      const piece = {
        id,
        title: String(data.title || "").trim() || "Untitled Piece",
        composer: String(data.composer || "").trim(),
        instrument: String(data.instrument || "").trim() || "Piano",
        category: OU.CATEGORIES[data.category] ? data.category : "REPERTOIRE",
        keySignature: String(data.keySignature || "").trim(),
        timeSignatureBeats: OU.clamp(Number(data.timeSignatureBeats) || 4, 1, 16),
        timeSignatureNoteValue: [2, 4, 8, 16].includes(Number(data.timeSignatureNoteValue)) ? Number(data.timeSignatureNoteValue) : 4,
        bestBpm: initial,
        lastPracticedBpm: initial,
        targetBpm: OU.clamp(Number(data.targetBpm) || 120, 20, 320),
        status: OU.STATUSES[data.status] ? data.status : "LEARNING",
        practiceNotes: String(data.practiceNotes || "").trim(),
        nextSessionGoal: String(data.nextSessionGoal || "").trim(),
        totalMinutesPracticed: 0,
        lastPracticedAtEpochMillis: null,
        createdAtEpochMillis: Date.now(),
      };
      this.state.pieces.push(piece);
      this.save();
      return piece;
    }

    updatePiece(piece) {
      const idx = this.state.pieces.findIndex((p) => p.id === piece.id);
      if (idx >= 0) this.state.pieces[idx] = { ...this.state.pieces[idx], ...piece };
      this.save();
    }

    deletePiece(id) {
      this.state.pieces = this.state.pieces.filter((p) => p.id !== Number(id));
      this.state.sections = this.state.sections.filter((s) => s.pieceId !== Number(id));
      this.state.routineItems = this.state.routineItems.map((item) =>
        item.pieceId === Number(id) ? { ...item, pieceId: null, sectionId: null } : item
      );
      if (this.state.studio.selectedPieceId === Number(id)) {
        this.state.studio.selectedPieceId = null;
        this.state.studio.selectedSectionId = null;
        this.state.studio.customPieceTitle = "Warmup & Scale Technique";
        this.state.studio.selectedCategory = "TECHNIQUE";
      }
      this.save();
    }

    addSection(pieceId, data) {
      const id = ++this.state.counters.section;
      const initial = OU.clamp(Number(data.initialBpm) || 80, 20, 320);
      const existing = this.sectionsForPiece(pieceId);
      const section = {
        id,
        pieceId: Number(pieceId),
        name: String(data.name || "").trim() || "Movement",
        orderIndex: existing.length,
        bestBpm: initial,
        lastPracticedBpm: initial,
        targetBpm: OU.clamp(Number(data.targetBpm) || 120, 20, 320),
        timeSignatureBeats: OU.clamp(Number(data.timeSignatureBeats) || 4, 1, 16),
        timeSignatureNoteValue: [2, 4, 8, 16].includes(Number(data.timeSignatureNoteValue)) ? Number(data.timeSignatureNoteValue) : 4,
        sectionNotes: String(data.sectionNotes || "").trim(),
        nextSessionGoal: String(data.nextSessionGoal || "").trim(),
        totalMinutesPracticed: 0,
        lastPracticedAtEpochMillis: null,
      };
      this.state.sections.push(section);
      this.save();
      return section;
    }

    updateSection(section) {
      const idx = this.state.sections.findIndex((s) => s.id === section.id);
      if (idx >= 0) this.state.sections[idx] = { ...this.state.sections[idx], ...section };
      this.save();
    }

    deleteSection(id) {
      this.state.sections = this.state.sections.filter((s) => s.id !== Number(id));
      this.state.routineItems = this.state.routineItems.map((item) =>
        item.sectionId === Number(id) ? { ...item, sectionId: null } : item
      );
      this.save();
    }

    // ---------------------------------------------------------------- sessions

    logSession(input) {
      const now = input.timestampEpochMillis ?? Date.now();
      const minutes = Math.max(1, Math.round(Number(input.durationMinutes) || 1));
      const seconds = Math.max(minutes * 60, Math.round(Number(input.durationSecondsTotal) || 0));
      const bpm = OU.clamp(Math.round(Number(input.practicedBpm) || 90), 20, 320);
      const goal = String(input.nextSessionGoal || "").trim();
      const id = ++this.state.counters.session;
      const session = {
        id,
        pieceId: input.pieceId ?? null,
        sectionId: input.sectionId ?? null,
        pieceTitle: String(input.pieceTitle || "").trim() || "General Technique & Warmup",
        sectionName: String(input.sectionName || "").trim(),
        composer: String(input.composer || "").trim(),
        instrument: String(input.instrument || "").trim() || "Piano",
        category: OU.CATEGORIES[input.category] ? input.category : "REPERTOIRE",
        durationMinutes: minutes,
        durationSecondsTotal: seconds,
        practicedBpm: bpm,
        targetBpmSnapshot: OU.clamp(Number(input.targetBpmSnapshot) || 120, 20, 320),
        measuresPracticed: String(input.measuresPracticed || "").trim(),
        focusTags: (input.focusTags || []).map((t) => String(t).trim()).filter(Boolean).join(","),
        sessionNotes: String(input.sessionNotes || "").trim(),
        nextSessionGoal: goal,
        moodRating: OU.clamp(Number(input.moodRating) || 4, 1, 5),
        routineName: String(input.routineName || "").trim(),
        timestampEpochMillis: now,
      };
      this.state.sessions.push(session);

      if (session.sectionId != null) {
        const section = this.getSection(session.sectionId);
        if (section) {
          const newer = !section.lastPracticedAtEpochMillis || now >= section.lastPracticedAtEpochMillis;
          Object.assign(section, {
            bestBpm: Math.max(section.bestBpm, bpm),
            lastPracticedBpm: newer ? bpm : section.lastPracticedBpm,
            nextSessionGoal: goal && newer ? goal : section.nextSessionGoal,
            totalMinutesPracticed: (section.totalMinutesPracticed || 0) + minutes,
            lastPracticedAtEpochMillis: Math.max(section.lastPracticedAtEpochMillis || 0, now),
          });
        }
      }

      if (session.pieceId != null) {
        const piece = this.getPiece(session.pieceId);
        if (piece) {
          const newer = !piece.lastPracticedAtEpochMillis || now >= piece.lastPracticedAtEpochMillis;
          Object.assign(piece, {
            bestBpm: session.sectionId == null ? Math.max(piece.bestBpm, bpm) : piece.bestBpm,
            lastPracticedBpm: session.sectionId == null && newer ? bpm : piece.lastPracticedBpm,
            nextSessionGoal: goal && newer ? goal : piece.nextSessionGoal,
            totalMinutesPracticed: (piece.totalMinutesPracticed || 0) + minutes,
            lastPracticedAtEpochMillis: Math.max(piece.lastPracticedAtEpochMillis || 0, now),
          });
        }
      }

      this.save();
      return session;
    }

    updateSession(id, patch) {
      const session = this.state.sessions.find((s) => s.id === Number(id));
      if (!session) return;
      Object.assign(session, {
        sessionNotes: String(patch.sessionNotes ?? session.sessionNotes).trim(),
        measuresPracticed: String(patch.measuresPracticed ?? session.measuresPracticed).trim(),
        nextSessionGoal: String(patch.nextSessionGoal ?? session.nextSessionGoal).trim(),
        focusTags: String(patch.focusTags ?? session.focusTags).trim(),
        practicedBpm: OU.clamp(Number(patch.practicedBpm) || session.practicedBpm, 20, 320),
      });
      this.save();
    }

    deleteSession(id) {
      this.state.sessions = this.state.sessions.filter((s) => s.id !== Number(id));
      this.save();
    }

    saveCurrentSession() {
      const s = this.state.studio;
      this.pauseTimer();
      const elapsed = this.getElapsedSeconds();
      const fallback = s.targetDurationMinutes > 0 ? s.targetDurationMinutes : 15;
      const minutes = elapsed >= 60 ? Math.round((elapsed + 30) / 60) : fallback;
      const seconds = elapsed >= 60 ? elapsed : minutes * 60;
      const tags = s.selectedFocusTags.length ? [...s.selectedFocusTags] : ["Technique"];
      const session = this.logSession({
        pieceId: s.selectedPieceId,
        sectionId: s.selectedSectionId,
        pieceTitle: s.customPieceTitle || "Technique & Sight-Reading",
        sectionName: s.sectionName,
        composer: s.customComposer,
        instrument: s.selectedInstrument,
        category: s.selectedCategory,
        durationMinutes: minutes,
        durationSecondsTotal: seconds,
        practicedBpm: s.metronomeBpm,
        targetBpmSnapshot: s.targetBpm,
        measuresPracticed: s.measuresPracticed,
        focusTags: tags,
        sessionNotes: s.sessionNotes || `Practiced at ${s.metronomeBpm} BPM focusing on ${tags.join(", ") || "tone and consistency"}.`,
        nextSessionGoal: s.nextSessionGoal,
        moodRating: s.moodRating,
        routineName: s.activeRoutineName,
      });

      this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      s.elapsedSeconds = 0;
      s.measuresPracticed = "";
      s.sessionNotes = "";
      s.nextSessionGoal = "";

      if (s.isQueueMode && s.queueItems[s.activeQueueIndex]) {
        this.syncCurrentFieldsBackToQueue();
        const item = s.queueItems[s.activeQueueIndex];
        item.isLogged = true;
        item.elapsedSeconds = 0;
        const nextIdx = s.queueItems.findIndex((item) => !item.isLogged);
        this.banner = nextIdx >= 0
          ? `Logged ${minutes}m (${s.customPieceTitle})! Ready for the next block.`
          : `Full routine "${s.activeRoutineName}" completed & logged!`;
        this.save();
        if (nextIdx >= 0) this.applyQueueItemToStudio(nextIdx);
      } else {
        this.banner = `Logged ${minutes}m @ ${s.metronomeBpm} BPM (best & last BPM updated)!`;
        this.save();
      }
      return session;
    }

    logPastSession(data) {
      return this.logSession({
        pieceId: data.pieceId ?? null,
        sectionId: data.sectionId ?? null,
        pieceTitle: data.pieceTitle,
        sectionName: data.sectionName,
        composer: data.composer,
        instrument: data.instrument,
        category: data.category,
        durationMinutes: OU.clamp(Number(data.durationMinutes) || 15, 1, 600),
        durationSecondsTotal: OU.clamp(Number(data.durationMinutes) || 15, 1, 600) * 60,
        practicedBpm: data.practicedBpm,
        targetBpmSnapshot: data.targetBpmSnapshot,
        measuresPracticed: data.measuresPracticed,
        focusTags: data.focusTags,
        sessionNotes: data.sessionNotes,
        nextSessionGoal: data.nextSessionGoal,
        moodRating: data.moodRating,
        timestampEpochMillis: data.timestampEpochMillis,
      });
    }

    // ---------------------------------------------------------------- routines

    saveRoutine(existingId, name, description, instrument, items) {
      const cleanName = String(name || "").trim();
      if (!cleanName || !items.length) return null;
      let routineId = existingId ? Number(existingId) : null;
      if (routineId) {
        const routine = this.state.routines.find((r) => r.id === routineId);
        if (routine) Object.assign(routine, { name: cleanName, description: String(description || "").trim(), instrument: String(instrument || "").trim() });
        this.state.routineItems = this.state.routineItems.filter((item) => item.routineId !== routineId);
      } else {
        routineId = ++this.state.counters.routine;
        this.state.routines.push({
          id: routineId,
          name: cleanName,
          description: String(description || "").trim(),
          instrument: String(instrument || "").trim(),
          createdAtEpochMillis: Date.now(),
        });
      }
      items.forEach((item, index) => {
        const id = ++this.state.counters.routineItem;
        this.state.routineItems.push({
          id,
          routineId,
          orderIndex: index,
          pieceId: item.pieceId ?? null,
          sectionId: item.sectionId ?? null,
          customTitle: String(item.customTitle || "").trim() || `Practice Block ${index + 1}`,
          category: OU.CATEGORIES[item.category] ? item.category : "TECHNIQUE",
          targetMinutes: OU.clamp(Number(item.targetMinutes) || 10, 1, 240),
          suggestedBpm: OU.clamp(Number(item.suggestedBpm) || 92, 20, 320),
          notesPrompt: String(item.notesPrompt || ""),
        });
      });
      this.save();
      return routineId;
    }

    saveActiveQueueAsRoutine(name, description) {
      const s = this.state.studio;
      const items = s.isQueueMode && s.queueItems.length
        ? s.queueItems.map((q) => ({
            pieceId: q.pieceId,
            sectionId: q.sectionId,
            customTitle: q.title,
            category: q.category,
            targetMinutes: Math.max(5, q.targetMinutes),
            suggestedBpm: q.practicedBpm,
            notesPrompt: q.notesPrompt || "",
          }))
        : [{
            pieceId: s.selectedPieceId,
            sectionId: s.selectedSectionId,
            customTitle: s.customPieceTitle || "Practice Block",
            category: s.selectedCategory,
            targetMinutes: s.targetDurationMinutes || 15,
            suggestedBpm: s.metronomeBpm,
            notesPrompt: "",
          }];
      return this.saveRoutine(null, name, description, s.selectedInstrument, items);
    }

    deleteRoutine(id) {
      this.state.routines = this.state.routines.filter((r) => r.id !== Number(id));
      this.state.routineItems = this.state.routineItems.filter((item) => item.routineId !== Number(id));
      this.save();
    }

    // ---------------------------------------------------------------- reset

    clearAllData() {
      this.state.pieces = [];
      this.state.sections = [];
      this.state.sessions = [];
      this.state.routines = [];
      this.state.routineItems = [];
      this.state.counters = { piece: 0, section: 0, session: 0, routine: 0, routineItem: 0 };
      this.state.studio = DEFAULT_STUDIO();
      this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      this.banner = "All demo & practice data cleared. Ready for a fresh start!";
      this.save();
    }

    reloadDemoData() {
      const seed = window.OstinatoSeed.buildSeed();
      this.state.pieces = seed.pieces;
      this.state.sections = seed.sections;
      this.state.sessions = seed.sessions;
      this.state.routines = seed.routines;
      this.state.routineItems = seed.routineItems;
      this.state.counters = {
        piece: maxId(seed.pieces),
        section: maxId(seed.sections),
        session: maxId(seed.sessions),
        routine: maxId(seed.routines),
        routineItem: maxId(seed.routineItems),
      };
      this.state.prefs.customInstruments = seed.customInstruments;
      this.state.prefs.customFocusTags = seed.customFocusTags;
      this.state.prefs.weeklyGoalMinutes = seed.weeklyGoalMinutes;
      this.state.studio = DEFAULT_STUDIO();
      this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      this.ensureInitialSelection();
      this.banner = "Musician demo repertoire, routines & history loaded!";
      this.save();
    }

    // ---------------------------------------------------------------- backup

    serializeBackup() {
      const payload = {
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAtEpochMillis: Date.now(),
        weeklyGoalMinutes: this.prefs.weeklyGoalMinutes,
        customInstruments: this.prefs.customInstruments,
        customFocusTags: this.prefs.customFocusTags,
        pieces: this.state.pieces.map((p) => {
          const o = { ...p };
          if (o.lastPracticedAtEpochMillis == null) delete o.lastPracticedAtEpochMillis;
          return o;
        }),
        sections: this.state.sections.map((s) => {
          const o = { ...s };
          if (o.lastPracticedAtEpochMillis == null) delete o.lastPracticedAtEpochMillis;
          return o;
        }),
        sessions: this.state.sessions.map((s) => {
          const o = { ...s };
          if (o.pieceId == null) delete o.pieceId;
          if (o.sectionId == null) delete o.sectionId;
          return o;
        }),
        routines: this.state.routines,
        routineItems: this.state.routineItems.map((item) => {
          const o = { ...item };
          if (o.pieceId == null) delete o.pieceId;
          if (o.sectionId == null) delete o.sectionId;
          return o;
        }),
      };
      return JSON.stringify(payload, null, 2);
    }

    parseBackup(text) {
      const root = JSON.parse(text);
      if (!root || typeof root !== "object") throw new Error("Backup is not a JSON object.");
      const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
      const str = (v, fallback = "") => (v == null ? fallback : String(v));
      const nullableLong = (v) => (v == null || v === "" ? null : num(v));

      const pieces = (Array.isArray(root.pieces) ? root.pieces : []).map((o, i) => {
        const fallbackBpm = num(o.currentBpm, 80);
        return {
          id: num(o.id, i + 1),
          title: str(o.title, "Untitled Piece"),
          composer: str(o.composer),
          instrument: str(o.instrument, "Piano"),
          category: OU.CATEGORIES[o.category] ? o.category : "REPERTOIRE",
          keySignature: str(o.keySignature),
          timeSignatureBeats: num(o.timeSignatureBeats, 4),
          timeSignatureNoteValue: num(o.timeSignatureNoteValue, 4),
          bestBpm: num(o.bestBpm, fallbackBpm),
          lastPracticedBpm: num(o.lastPracticedBpm, fallbackBpm),
          targetBpm: num(o.targetBpm, 120),
          status: OU.STATUSES[o.status] ? o.status : "LEARNING",
          practiceNotes: str(o.practiceNotes),
          nextSessionGoal: str(o.nextSessionGoal),
          totalMinutesPracticed: num(o.totalMinutesPracticed, 0),
          lastPracticedAtEpochMillis: nullableLong(o.lastPracticedAtEpochMillis),
          createdAtEpochMillis: num(o.createdAtEpochMillis, Date.now()),
        };
      });

      const sections = (Array.isArray(root.sections) ? root.sections : []).map((o, i) => ({
        id: num(o.id, i + 1),
        pieceId: num(o.pieceId),
        name: str(o.name, "Movement"),
        orderIndex: num(o.orderIndex, i),
        bestBpm: num(o.bestBpm, 80),
        lastPracticedBpm: num(o.lastPracticedBpm, 80),
        targetBpm: num(o.targetBpm, 120),
        timeSignatureBeats: num(o.timeSignatureBeats, 4),
        timeSignatureNoteValue: num(o.timeSignatureNoteValue, 4),
        sectionNotes: str(o.sectionNotes),
        nextSessionGoal: str(o.nextSessionGoal),
        totalMinutesPracticed: num(o.totalMinutesPracticed, 0),
        lastPracticedAtEpochMillis: nullableLong(o.lastPracticedAtEpochMillis),
      }));

      const sessions = (Array.isArray(root.sessions) ? root.sessions : []).map((o, i) => {
        const mins = num(o.durationMinutes, 15);
        return {
          id: num(o.id, i + 1),
          pieceId: nullableLong(o.pieceId),
          sectionId: nullableLong(o.sectionId),
          pieceTitle: str(o.pieceTitle, "Practice Session"),
          sectionName: str(o.sectionName),
          composer: str(o.composer),
          instrument: str(o.instrument, "Piano"),
          category: OU.CATEGORIES[o.category] ? o.category : "REPERTOIRE",
          durationMinutes: mins,
          durationSecondsTotal: num(o.durationSecondsTotal, mins * 60),
          practicedBpm: num(o.practicedBpm, 90),
          targetBpmSnapshot: num(o.targetBpmSnapshot, 120),
          measuresPracticed: str(o.measuresPracticed),
          focusTags: str(o.focusTags),
          sessionNotes: str(o.sessionNotes),
          nextSessionGoal: str(o.nextSessionGoal),
          moodRating: num(o.moodRating, 4),
          routineName: str(o.routineName),
          timestampEpochMillis: num(o.timestampEpochMillis, Date.now()),
        };
      });

      const routines = (Array.isArray(root.routines) ? root.routines : []).map((o, i) => ({
        id: num(o.id, i + 1),
        name: str(o.name, "Practice Routine"),
        description: str(o.description),
        instrument: str(o.instrument),
        createdAtEpochMillis: num(o.createdAtEpochMillis, Date.now()),
      }));

      const routineItems = (Array.isArray(root.routineItems) ? root.routineItems : []).map((o, i) => ({
        id: num(o.id, i + 1),
        routineId: num(o.routineId),
        orderIndex: num(o.orderIndex, i),
        pieceId: nullableLong(o.pieceId),
        sectionId: nullableLong(o.sectionId),
        customTitle: str(o.customTitle, "Block"),
        category: OU.CATEGORIES[o.category] ? o.category : "TECHNIQUE",
        targetMinutes: num(o.targetMinutes, 10),
        suggestedBpm: num(o.suggestedBpm, 90),
        notesPrompt: str(o.notesPrompt),
      }));

      return {
        pieces, sections, sessions, routines, routineItems,
        weeklyGoalMinutes: num(root.weeklyGoalMinutes, 180),
        customInstruments: toStringList(root.customInstruments),
        customFocusTags: toStringList(root.customFocusTags),
      };
    }

    restoreBackup(text) {
      const payload = this.parseBackup(text);
      this.state.pieces = payload.pieces;
      this.state.sections = payload.sections;
      this.state.sessions = payload.sessions;
      this.state.routines = payload.routines;
      this.state.routineItems = payload.routineItems;
      this.state.counters = {
        piece: maxId(payload.pieces),
        section: maxId(payload.sections),
        session: maxId(payload.sessions),
        routine: maxId(payload.routines),
        routineItem: maxId(payload.routineItems),
      };
      this.state.prefs.weeklyGoalMinutes = OU.clamp(payload.weeklyGoalMinutes || 180, 15, 2400);
      this.state.prefs.customInstruments = payload.customInstruments;
      this.state.prefs.customFocusTags = payload.customFocusTags;
      this.state.studio = DEFAULT_STUDIO();
      this.state.timer = { isRunning: false, startEpochMs: 0, accumulatedSeconds: 0 };
      this.ensureInitialSelection();
      this.save();
      return payload;
    }

    // ---------------------------------------------------------------- reports

    teacherReport(daysWindow = 7) {
      const now = Date.now();
      const cutoff = now - daysWindow * 86400000;
      const recent = this.sessions.filter((s) => s.timestampEpochMillis >= cutoff);
      const streak = Analytics.streak(this.filteredSessions(), this.prefs.weeklyGoalMinutes, now);
      const totalMins = recent.reduce((sum, s) => sum + s.durationMinutes, 0);
      const hours = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      const lines = [];
      lines.push(`# Ostinato Practice Report (Last ${daysWindow} Days)`);
      lines.push(`Generated: ${OU.formatDate(now, { month: "short", day: "numeric", year: "numeric" })}`);
      lines.push(`Total Practice Time: **${hours}h ${mins}m** across **${recent.length} sessions**`);
      lines.push(`Weekly Consistency Streak: **${streak} week(s)**`);
      lines.push("");
      const activePieces = this.pieces.filter((p) => p.status !== "MASTERED");
      if (activePieces.length) {
        lines.push("## Current Repertoire & Tempo Progress");
        activePieces.forEach((p) => {
          lines.push(`- **${p.title}** (${p.instrument}, ${OU.STATUSES[p.status].label}): Best ${p.bestBpm} BPM / Last ${p.lastPracticedBpm} BPM → Target ${p.targetBpm} BPM`);
          if (p.nextSessionGoal) lines.push(`  - Next Focus: ${p.nextSessionGoal}`);
        });
        lines.push("");
      }
      lines.push("## Detailed Session Log");
      if (!recent.length) {
        lines.push(`_No sessions logged in the last ${daysWindow} days._`);
      } else {
        recent.forEach((s) => {
          const secSuffix = s.sectionName ? ` — ${s.sectionName}` : "";
          const measuresSuffix = s.measuresPracticed ? ` [${s.measuresPracticed}]` : "";
          lines.push(`### ${new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(s.timestampEpochMillis))} • ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(s.timestampEpochMillis))}`);
          lines.push(`- **Piece**: ${s.pieceTitle}${secSuffix}${measuresSuffix} (${s.instrument})`);
          lines.push(`- **Duration & Tempo**: ${s.durationMinutes} min @ ${s.practicedBpm} BPM (Target ${s.targetBpmSnapshot} BPM)`);
          if (s.focusTags) lines.push(`- **Focus**: ${s.focusTags}`);
          if (s.sessionNotes) lines.push(`- **Notes**: ${s.sessionNotes}`);
          if (s.nextSessionGoal) lines.push(`- **Next Session Goal**: ${s.nextSessionGoal}`);
          lines.push("");
        });
      }
      return lines.join("\n").trim();
    }

    sessionsCsv() {
      const header = "Date,Instrument,Category,Piece,Movement_Section,Measures,Duration_Min,Practiced_BPM,Target_BPM,Rating,Focus_Tags,Session_Notes,Next_Goal";
      const rows = this.sessions.map((s) => {
        const d = new Date(s.timestampEpochMillis);
        const pad = (v) => String(v).padStart(2, "0");
        const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        return [
          stamp, s.instrument, OU.CATEGORIES[s.category]?.short ?? "Repertoire",
          s.pieceTitle, s.sectionName, s.measuresPracticed, s.durationMinutes,
          s.practicedBpm, s.targetBpmSnapshot, s.moodRating, s.focusTags,
          s.sessionNotes, s.nextSessionGoal,
        ].map(OU.escapeCsv).join(",");
      });
      return [header, ...rows].join("\n") + "\n";
    }
  }

  // ---------------------------------------------------------------- analytics

  const Analytics = {
    weekMinutes(sessions, now = Date.now()) {
      const start = OU.startOfWeekMonday(now);
      const end = OU.addWeeks(start, 1);
      return sessions
        .filter((s) => s.timestampEpochMillis >= start && s.timestampEpochMillis < end)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
    },

    streak(sessions, goal, now = Date.now()) {
      if (!sessions.length || goal <= 0) return 0;
      const byWeek = new Map();
      sessions.forEach((s) => {
        const key = OU.startOfWeekMonday(s.timestampEpochMillis);
        byWeek.set(key, (byWeek.get(key) || 0) + s.durationMinutes);
      });
      const currentMonday = OU.startOfWeekMonday(now);
      let streak = 0;
      let cursor = (byWeek.get(currentMonday) || 0) >= goal
        ? (streak = 1, OU.addWeeks(currentMonday, -1))
        : OU.addWeeks(currentMonday, -1);
      while ((byWeek.get(cursor) || 0) >= goal) {
        streak += 1;
        cursor = OU.addWeeks(cursor, -1);
      }
      return streak;
    },

    last7Days(sessions, now = Date.now()) {
      const byDay = new Map();
      sessions.forEach((s) => {
        const key = OU.dateKey(s.timestampEpochMillis);
        byDay.set(key, (byDay.get(key) || 0) + s.durationMinutes);
      });
      return Array.from({ length: 7 }, (_, i) => {
        const epoch = OU.addDays(OU.startOfDay(now), i - 6);
        return {
          dayLabel: OU.dayLabelShort(epoch),
          dateKey: OU.dateKey(epoch),
          minutesPracticed: byDay.get(OU.dateKey(epoch)) || 0,
          isToday: i === 6,
        };
      });
    },

    heatmap(sessions, year, monthZero, now = Date.now()) {
      const byDay = new Map();
      sessions.forEach((s) => {
        const key = OU.dateKey(s.timestampEpochMillis);
        byDay.set(key, byDay.get(key) || { minutes: 0, count: 0 });
        const entry = byDay.get(key);
        entry.minutes += s.durationMinutes;
        entry.count += 1;
      });
      const todayKey = OU.dateKey(now);
      const first = new Date(year, monthZero, 1);
      const leading = (first.getDay() + 6) % 7;
      const daysInMonth = new Date(year, monthZero + 1, 0).getDate();
      const cells = [];
      const push = (date, current) => {
        const key = OU.dateKey(date.getTime());
        const entry = byDay.get(key) || { minutes: 0, count: 0 };
        cells.push({
          dayOfMonth: date.getDate(),
          dateKey: key,
          totalMinutes: entry.minutes,
          sessionCount: entry.count,
          isToday: key === todayKey,
          isCurrentMonth: current,
        });
      };
      for (let i = leading; i >= 1; i -= 1) push(new Date(year, monthZero, 1 - i), false);
      for (let day = 1; day <= daysInMonth; day += 1) push(new Date(year, monthZero, day), true);
      // Trailing days: continue from the final real day of the month.
      let extra = 1;
      while (cells.length % 7 !== 0) {
        push(new Date(year, monthZero, daysInMonth + extra), false);
        extra += 1;
      }
      return cells;
    },

    breakdown(sessions) {
      const total = Math.max(1, sessions.reduce((sum, s) => sum + s.durationMinutes, 0));
      const byCategory = Object.keys(OU.CATEGORIES).map((key) => {
        const minutes = sessions.filter((s) => s.category === key).reduce((sum, s) => sum + s.durationMinutes, 0);
        return { label: OU.CATEGORIES[key].short, minutes, fraction: Math.min(1, minutes / total) };
      }).sort((a, b) => b.minutes - a.minutes);

      const instMap = new Map();
      sessions.forEach((s) => instMap.set(s.instrument || "Other", (instMap.get(s.instrument || "Other") || 0) + s.durationMinutes));
      const byInstrument = [...instMap.entries()]
        .map(([label, minutes]) => ({ label, minutes, fraction: Math.min(1, minutes / total) }))
        .sort((a, b) => b.minutes - a.minutes);

      const pieceMap = new Map();
      sessions.forEach((s) => pieceMap.set(s.pieceTitle, (pieceMap.get(s.pieceTitle) || 0) + s.durationMinutes));
      const topPieces = [...pieceMap.entries()]
        .map(([label, minutes]) => ({ label, minutes, fraction: Math.min(1, minutes / total) }))
        .sort((a, b) => b.minutes - a.minutes)
        .slice(0, 5);

      return { byCategory, byInstrument, topPieces };
    },

    rustyPieces(pieces, now = Date.now(), thresholdDays = 5) {
      return pieces
        .filter((p) => p.category !== "TECHNIQUE" || p.status !== "MASTERED")
        .map((piece) => {
          if (!piece.lastPracticedAtEpochMillis) return { piece, daysSincePracticed: null };
          const days = Math.max(0, Math.floor((now - piece.lastPracticedAtEpochMillis) / 86400000));
          return days >= thresholdDays ? { piece, daysSincePracticed: days } : null;
        })
        .filter(Boolean)
        .sort((a, b) => {
          const av = a.daysSincePracticed ?? Number.MAX_SAFE_INTEGER;
          const bv = b.daysSincePracticed ?? Number.MAX_SAFE_INTEGER;
          if (bv !== av) return bv - av;
          return (a.piece.status === "MASTERED" ? 1 : 0) - (b.piece.status === "MASTERED" ? 1 : 0);
        });
    },

    bpmProgression(pieceId, sectionId, sessions) {
      return sessions
        .filter((s) => s.pieceId === Number(pieceId) && (sectionId == null || s.sectionId === Number(sectionId)))
        .sort((a, b) => a.timestampEpochMillis - b.timestampEpochMillis)
        .map((s) => ({
          dateLabel: OU.shortDate(s.timestampEpochMillis),
          bpm: s.practicedBpm,
          measures: s.measuresPracticed,
          sessionNotes: s.sessionNotes,
        }));
    },
  };

  // ---------------------------------------------------------------- helpers

  function maxId(list) {
    return (list || []).reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
  }

  function comparePieces(a, b) {
    const rank = { LEARNING: 1, POLISHING: 2, MASTERED: 3 };
    const diff = (rank[a.status] || 3) - (rank[b.status] || 3);
    if (diff !== 0) return diff;
    return String(a.title).localeCompare(String(b.title));
  }

  function toStringList(value) {
    if (!Array.isArray(value)) return [];
    return value.map((v) => String(v).trim()).filter(Boolean);
  }

  // Expose
  window.OstinatoStore = new Store();
  window.OstinatoAnalytics = Analytics;
})();
