/*
 * Ostinato Web — Practice Studio.
 * Timer, metronome, practice details, routine queue and music stand mode.
 */
(function () {
  const OU = window.OU;
  const store = window.OstinatoStore;
  const metro = window.OstinatoMetronome;
  const App = window.App;
  const ui = App.ui;
  const h = App.h;
  const { catShort, tagPills, moodEmoji } = App;

  function studioView() {
    const s = store.studio;
    const section = s.selectedSectionId ? store.getSection(s.selectedSectionId) : null;
    const queueItem = s.isQueueMode ? s.queueItems[s.activeQueueIndex] : null;
    const title = queueItem?.title || s.customPieceTitle || "Choose a piece to begin";
    const composer = queueItem?.composer || s.customComposer || "Independent practice";
    const instrument = queueItem?.instrument || s.selectedInstrument;
    const category = queueItem?.category || s.selectedCategory;
    const beats = s.beatsPerMeasure;
    const target = s.targetDurationMinutes;
    const banner = store.banner;
    store.banner = null;

    return `
      ${banner ? `<div class="banner"><span>${h(banner)}</span><button data-action="dismiss-banner" aria-label="Dismiss">✕</button></div>` : ""}
      <div class="page-head">
        <div>
          <h1 class="page-title">Practice Studio</h1>
          <p class="page-sub">A focused room for slow work, tempo building and honest listening.</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-action="open-past-session">＋ Log past session</button>
          <button class="btn secondary" data-action="open-stand">▣ Music stand mode</button>
        </div>
      </div>

      <div class="studio-grid">
        <div class="studio-main">
          <section class="card hero-card">
            <div class="hero-top">
              <div style="min-width:0">
                <div class="card-kicker">${s.isQueueMode ? `Routine · ${h(s.activeRoutineName)} · block ${s.activeQueueIndex + 1} of ${s.queueItems.length}` : "Now practicing"}</div>
                <h2 class="hero-piece" id="heroTitle">${h(title)}${section ? ` <span class="faint" style="font-weight:500">— ${h(section.name)}</span>` : ""}</h2>
                <div class="hero-meta">
                  <span>${h(composer)}</span>
                  <span class="pill">${h(instrument)}</span>
                  <span class="pill primary">${h(catShort(category))}</span>
                  <span class="pill outline">${beats}/${s.noteValuePerBeat}</span>
                  ${queueItem?.notesPrompt ? `<span class="faint small">${h(queueItem.notesPrompt)}</span>` : ""}
                </div>
              </div>
              ${s.isQueueMode ? `<button class="btn sm ghost" data-action="exit-queue">Exit routine</button>` : ""}
            </div>

            <div class="row" style="margin-top:16px">
              <select class="grow" data-action="pick-piece" aria-label="Choose repertoire piece or movement">
                ${App.pieceOptions(s.selectedPieceId, s.selectedSectionId)}
              </select>
              <button class="btn sm" data-action="add-adhoc-block" title="Add the current block to a practice queue">＋ Queue block</button>
            </div>

            <div class="timer-row">
              <div>
                <div class="timer-label" id="timerStatus">${store.timer.isRunning ? "Recording practice time" : store.getElapsedSeconds() > 0 ? "Paused" : "Ready when you are"}</div>
                <div class="timer-clock${store.timer.isRunning ? " running" : ""}" id="timerClock">${OU.formatClock(store.getElapsedSeconds())}</div>
                <div class="small faint" id="timerTargetLabel">${target > 0 ? `${OU.formatMinutes(store.getElapsedSeconds() / 60)} of ${target}m target` : "No target set"}</div>
              </div>
              <div class="timer-controls">
                <button class="btn primary" data-action="toggle-timer" id="timerToggle">${store.timer.isRunning ? "❚❚ Pause" : "▶ Start"}</button>
                <button class="btn" data-action="reset-timer" title="Reset the stopwatch">↺</button>
                <button class="btn" data-action="adjust-minutes" data-delta="-1">−1m</button>
                <button class="btn" data-action="adjust-minutes" data-delta="1">+1m</button>
                <select data-action="set-target-duration" aria-label="Target duration" style="width:auto;min-width:126px">
                  ${[0, 5, 10, 15, 20, 30, 45, 60, 90].map((mins) => `<option value="${mins}"${mins === target ? " selected" : ""}>${mins === 0 ? "No target" : `${mins} min target`}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="progress-track" style="margin-top:16px"><div class="progress-fill" id="timerProgress" style="width:${target > 0 ? Math.min(100, (store.getElapsedSeconds() / (target * 60)) * 100) : 0}%"></div></div>
          </section>

          ${s.isQueueMode ? queueCard() : ""}

          <section class="card pad">
            <div class="card-header">
              <div>
                <p class="card-kicker">Precision</p>
                <h3 class="card-title">Metronome</h3>
              </div>
              <div class="row">
                <button class="chip${s.metronomeMuted ? " on" : ""}" data-action="toggle-mute">${s.metronomeMuted ? "🔇 Muted" : "🔊 Sound on"}</button>
                <button class="chip" data-action="tap-tempo">Tap tempo</button>
              </div>
            </div>

            <div class="row between top">
              <div class="bpm-display">
                <span class="bpm-value" id="bpmValue">${s.metronomeBpm}</span>
                <span class="bpm-unit">BPM</span>
                <span class="bpm-tempo" id="bpmTempo">${OU.tempoMarkingForBpm(s.metronomeBpm)}</span>
              </div>
              <div class="row">
                <button class="btn icon-only" data-action="adjust-bpm" data-delta="-1" aria-label="Decrease tempo">−</button>
                <button class="btn icon-only" data-action="adjust-bpm" data-delta="1" aria-label="Increase tempo">＋</button>
              </div>
            </div>

            <input type="range" min="20" max="300" step="1" value="${s.metronomeBpm}" id="bpmRange" data-action="bpm-range" aria-label="Tempo in beats per minute" style="margin-top:10px">

            <div class="metronome-grid" style="margin-top:14px">
              <label class="field">
                <span>Beats per measure</span>
                <select data-action="time-signature-beats">
                  ${Array.from({ length: 16 }, (_, i) => i + 1).map((n) => `<option value="${n}"${n === beats ? " selected" : ""}>${n}</option>`).join("")}
                </select>
              </label>
              <label class="field">
                <span>Note value</span>
                <select data-action="time-signature-note">
                  ${[2, 4, 8, 16].map((n) => `<option value="${n}"${n === s.noteValuePerBeat ? " selected" : ""}>${n}${n === 2 ? " (half)" : n === 4 ? " (quarter)" : n === 8 ? " (eighth)" : " (16th)"}</option>`).join("")}
                </select>
              </label>
              <label class="field span">
                <span>Subdivision</span>
                <select data-action="subdivision">
                  ${Object.entries(OU.SUBDIVISIONS).map(([key, value]) => `<option value="${key}"${key === s.subdivisionMode ? " selected" : ""}>${h(value.label)}</option>`).join("")}
                </select>
              </label>
            </div>

            <div class="beat-strip" aria-label="Beat accent pattern">
              ${s.beatPattern.map((level, index) => `
                <button class="beat-dot${level === "ACCENT" ? " accent" : level === "MUTE" ? " mute" : ""}" data-action="cycle-beat" data-beat="${index + 1}" data-beat-index="${index + 1}" title="Beat ${index + 1} — ${level.toLowerCase()}. Click to cycle.">
                  ${index + 1}<span class="level">${level === "ACCENT" ? "ACC" : level === "MUTE" ? "—" : "·"}</span>
                </button>
              `).join("")}
            </div>

            <div class="row between" style="margin-top:16px">
              <div class="row">
                <button class="btn primary" data-action="toggle-metronome" data-metro-toggle>${metro.playing ? "■ Stop metronome" : "▶ Start metronome"}</button>
                <button class="btn sm" data-action="jazz-backbeat" title="Mute beats 1 and 3, accent 2 and 4, swing eighths">Jazz 2 & 4</button>
              </div>
              <span class="small faint">Click a beat to cycle accent · normal · mute</span>
            </div>
          </section>
        </div>

        <div class="studio-side">
          <section class="card pad">
            <div class="card-header">
              <div>
                <p class="card-kicker">Session notes</p>
                <h3 class="card-title">What are you working on?</h3>
              </div>
              <button class="chip" data-action="open-past-session">Past log</button>
            </div>

            <div class="stack">
              <label class="field">
                <span>Measures / passages</span>
                <input type="text" data-action="studio-field" data-field="measuresPracticed" value="${h(s.measuresPracticed)}" placeholder="e.g. m. 15–22, slow with drone">
              </label>

              <div class="field">
                <span>Focus tags</span>
                <div class="chip-row">
                  ${store.allFocusTags().map((tag) => `
                    <button class="chip${s.selectedFocusTags.includes(tag) ? " on" : ""}" data-action="toggle-tag" data-tag="${h(tag)}">${h(tag)}</button>
                  `).join("")}
                </div>
              </div>

              <label class="field">
                <span>Practice reflection</span>
                <textarea data-action="studio-field" data-field="sessionNotes" placeholder="What worked? What felt tense? What did you hear?">${h(s.sessionNotes)}</textarea>
              </label>

              <div class="chip-row">
                ${OU.QUICK_NOTE_TEMPLATES.map((text) => `<button class="chip add" data-action="append-template" data-text="${h(text)}">＋ ${h(text)}</button>`).join("")}
              </div>

              <label class="field">
                <span>Next session goal</span>
                <input type="text" data-action="studio-field" data-field="nextSessionGoal" value="${h(s.nextSessionGoal)}" placeholder="One clear intention for next time">
              </label>

              <div class="field">
                <span>How did it feel?</span>
                <div class="mood-row">
                  ${[1, 2, 3, 4, 5].map((rating) => `<button class="mood-btn${s.moodRating === rating ? " on" : ""}" data-action="set-mood" data-mood="${rating}" title="${rating} / 5" aria-label="Mood ${rating} of 5">${moodEmoji(rating)}</button>`).join("")}
                </div>
              </div>

              <div class="save-bar">
                <div>
                  <div style="font-weight:700;font-size:13px">Ready to log ${target > 0 ? `${target}m target` : "this session"}?</div>
                  <div class="tiny faint">BPM, best tempo and repertoire totals update automatically.</div>
                </div>
                <button class="btn primary" data-action="save-session">✓ Save session</button>
              </div>
            </div>
          </section>

          <section class="card pad">
            <div class="card-header">
              <div>
                <p class="card-kicker">Routines</p>
                <h3 class="card-title">Practice blueprints</h3>
              </div>
              <button class="chip" data-action="save-routine">＋ Save current</button>
            </div>
            ${routineList()}
          </section>
        </div>
      </div>
    `;
  }

  function queueCard() {
    const s = store.studio;
    const done = s.queueItems.filter((item) => item.isLogged).length;
    return `
      <section class="card pad">
        <div class="card-header">
          <div>
            <p class="card-kicker">Routine queue</p>
            <h3 class="card-title">${h(s.activeRoutineName || "Custom practice queue")}</h3>
          </div>
          <div class="row">
            <span class="pill sage">${done}/${s.queueItems.length} logged</span>
            <button class="chip" data-action="save-routine">Save as routine</button>
            <button class="chip" data-action="exit-queue">Exit</button>
          </div>
        </div>
        <div class="queue-list">
          ${s.queueItems.map((item, index) => `
            <button class="queue-item${index === s.activeQueueIndex ? " active" : ""}${item.isLogged ? " logged" : ""}" data-action="queue-select" data-index="${index}">
              <span class="queue-check">${item.isLogged ? "✓" : index === s.activeQueueIndex ? "▶" : index + 1}</span>
              <span class="grow">
                <span class="queue-title">${h(item.title)}${item.sectionName ? ` — ${h(item.sectionName)}` : ""}</span>
                <span class="queue-meta">${item.targetMinutes}m · ${item.practicedBpm} BPM · ${h(item.instrument)}${index === s.activeQueueIndex ? ` · <span id="queueActiveElapsed">${OU.formatClock(store.getElapsedSeconds())}</span>` : ""}</span>
              </span>
              <span class="pill">${h(App.catShort(item.category))}</span>
            </button>
          `).join("")}
        </div>
      </section>
    `;
  }

  function routineList() {
    const routines = store.routines;
    if (!routines.length) {
      return `<div class="small faint" style="padding:6px 0 10px">No routines yet. Load a queue and save it as your first practice blueprint.</div>`;
    }
    return routines.map((routine) => {
      const minutes = routine.items.reduce((sum, item) => sum + item.targetMinutes, 0);
      return `
        <div class="routine-row">
          <div style="min-width:0">
            <div style="font-weight:650;font-size:13px">${h(routine.name)}</div>
            <div class="tiny faint">${minutes}m · ${routine.items.length} block${routine.items.length === 1 ? "" : "s"}${routine.instrument ? ` · ${h(routine.instrument)}` : ""}</div>
          </div>
          <div class="row" style="flex-wrap:nowrap">
            <button class="btn sm secondary" data-action="load-routine" data-id="${routine.id}">Start</button>
            <button class="btn sm ghost" data-action="delete-routine" data-id="${routine.id}" aria-label="Delete ${h(routine.name)}">✕</button>
          </div>
        </div>
      `;
    }).join("");
  }

  // --------------------------------------------------------------- interactions

  function updateStandBpm() {
    if (!ui.standOpen) return;
    const overlay = document.getElementById("standOverlay");
    if (!overlay) return;
    const bpm = overlay.querySelector(".stand-bpm");
    if (bpm) bpm.innerHTML = `${store.studio.metronomeBpm} <span class="bpm-unit">BPM</span>`;
    const tempo = overlay.querySelector(".bpm-tempo");
    if (tempo) tempo.textContent = OU.tempoMarkingForBpm(store.studio.metronomeBpm);
  }

  Object.assign(App.actions, {
    nav(el) {
      ui.tab = el.dataset.tab;
      App.flushSave();
      App.render(true);
    },

    "goto-stats"() {
      ui.tab = "stats";
      App.render(true);
    },

    "cycle-theme"() {
      store.cycleVisualMode();
      App.render();
    },

    "open-settings"() {
      App.openSettings();
    },

    "dismiss-banner"() {
      store.banner = null;
      App.render();
    },

    "toggle-timer"() {
      store.toggleTimer();
      App.updateTimerButtons();
      App.updateTimerUI();
      if (ui.standOpen) App.renderStand();
    },

    "reset-timer"() {
      store.resetTimer();
      App.updateTimerButtons();
      App.updateTimerUI();
    },

    "adjust-minutes"(el) {
      store.adjustTimerMinutes(Number(el.dataset.delta) || 0);
      App.updateTimerUI();
    },

    "adjust-bpm"(el) {
      const delta = Number(el.dataset.delta) || 0;
      store.setMetronomeBpm(store.studio.metronomeBpm + delta);
      App.syncMetronome();
      App.updateBpmUI();
      updateStandBpm();
    },

    "tap-tempo"() {
      const now = performance.now();
      if (ui.tapTimes.length && now - ui.tapTimes[ui.tapTimes.length - 1] > 2500) ui.tapTimes = [];
      ui.tapTimes.push(now);
      if (ui.tapTimes.length > 5) ui.tapTimes.shift();
      if (ui.tapTimes.length >= 2) {
        const intervals = ui.tapTimes.slice(1).map((time, index) => time - ui.tapTimes[index]);
        const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
        if (average > 0) {
          store.setMetronomeBpm(OU.clamp(Math.round(60000 / average), 20, 300));
          App.syncMetronome();
          App.updateBpmUI();
          updateStandBpm();
        }
      }
      App.toast(ui.tapTimes.length < 2 ? "Keep tapping…" : `Tempo set to ${store.studio.metronomeBpm} BPM`);
    },

    "toggle-metronome"() {
      metro.toggle();
      App.updateMetroButtons();
      App.updateBeatDots();
      const stand = document.querySelector('#standOverlay [data-action="toggle-metronome"]');
      if (stand) stand.textContent = metro.playing ? "■ Stop metronome" : "▶ Start metronome";
    },

    "toggle-mute"() {
      store.toggleMetronomeMute();
      App.syncMetronome();
      App.render();
    },

    "cycle-beat"(el) {
      store.cycleBeatAccent(el.dataset.beat);
      App.render();
    },

    "jazz-backbeat"() {
      store.applyJazzBackbeat();
      App.syncMetronome();
      App.render();
    },

    "toggle-tag"(el) {
      store.toggleFocusTag(el.dataset.tag);
      App.render();
    },

    "append-template"(el) {
      store.appendNoteTemplate(el.dataset.text);
      const textarea = document.querySelector('[data-field="sessionNotes"]');
      if (textarea) {
        textarea.value = store.studio.sessionNotes;
        textarea.focus();
      }
    },

    "set-mood"(el) {
      store.setStudio({ moodRating: Number(el.dataset.mood) });
      App.render();
    },

    "save-session"() {
      const session = store.saveCurrentSession();
      App.render();
      App.toast(`Saved ${session.durationMinutes} min of ${session.pieceTitle}.`);
    },

    "load-routine"(el) {
      store.loadRoutineIntoQueue(Number(el.dataset.id));
      ui.tab = "studio";
      App.render(true);
      App.toast(`Routine loaded: ${store.studio.activeRoutineName}`);
    },

    "delete-routine"(el) {
      const routine = store.routines.find((item) => item.id === Number(el.dataset.id));
      if (!routine) return;
      if (!window.confirm(`Delete routine “${routine.name}”? This does not delete any practice history.`)) return;
      store.deleteRoutine(routine.id);
      App.render();
      App.toast("Routine deleted.");
    },

    "queue-select"(el) {
      store.selectQueueIndex(Number(el.dataset.index));
      App.render();
    },

    "exit-queue"() {
      store.exitQueueMode();
      App.render();
      App.toast("Routine queue closed. Your logged sessions are safe.");
    },

    "open-stand"() {
      ui.standOpen = true;
      App.renderStand();
      document.body.style.overflow = "hidden";
    },

    "close-stand"() {
      ui.standOpen = false;
      document.getElementById("standOverlay")?.remove();
      document.body.style.overflow = "";
    },

    "add-adhoc-block"() {
      const s = store.studio;
      const label = s.sectionName ? `${s.customPieceTitle} — ${s.sectionName}` : s.customPieceTitle;
      if (!s.isQueueMode) {
        store.addAdHocQueueItem(s.selectedPieceId, s.selectedSectionId, label, s.targetDurationMinutes || 15);
        App.toast("Practice queue started with the current block.");
      } else {
        store.addAdHocQueueItem(s.selectedPieceId, s.selectedSectionId, label, s.targetDurationMinutes || 15);
        App.toast("Current block added to the routine queue.");
      }
      App.render();
    },

    "save-routine"() {
      openSaveRoutineDialog();
    },

    "open-past-session"() {
      openPastSessionDialog();
    },
  });

  Object.assign(App.changes, {
    "set-instrument-filter"(el) {
      store.setPref("globalInstrumentFilter", el.value);
      App.render();
    },

    "pick-piece"(el) {
      if (el.value === "custom") {
        store.clearPieceSelection();
      } else {
        const [pieceId, sectionId] = el.value.split("|");
        store.applyPieceToStudio(Number(pieceId), sectionId ? Number(sectionId) : null);
      }
      App.render();
    },

    "set-target-duration"(el) {
      store.setTargetDuration(Number(el.value));
      App.updateTimerUI();
    },

    "time-signature-beats"(el) {
      store.setTimeSignature(Number(el.value), store.studio.noteValuePerBeat);
      App.syncMetronome();
      App.render();
    },

    "time-signature-note"(el) {
      store.setTimeSignature(store.studio.beatsPerMeasure, Number(el.value));
      App.syncMetronome();
      App.render();
    },

    "subdivision"(el) {
      store.setSubdivision(el.value);
      App.syncMetronome();
    },
  });

  Object.assign(App.inputs, {
    "bpm-range"(el) {
      store.setMetronomeBpm(Number(el.value));
      App.syncMetronome();
      App.updateBpmUI();
      updateStandBpm();
    },

    "studio-field"(el) {
      const field = el.dataset.field;
      if (!field) return;
      store.studio[field] = el.value;
      App.scheduleSave();
      if (field === "customPieceTitle") {
        const title = document.getElementById("heroTitle");
        if (title) title.textContent = el.value || "Choose a piece to begin";
      }
    },
  });

  // ------------------------------------------------------------------ dialogs

  function openSaveRoutineDialog() {
    const s = store.studio;
    const defaultName = s.activeRoutineName || (s.customPieceTitle ? `${s.customPieceTitle} routine` : "My practice routine");
    const dialog = App.mountDialog(`
      ${App.dialogHead("Save practice routine", "Turn the current queue — or this single block — into a reusable blueprint.")}
      <form id="routineForm">
        <div class="dialog-body">
          <div class="form-grid">
            <label class="field full"><span>Routine name</span><input name="name" required value="${h(defaultName)}" placeholder="e.g. 45-Min Piano Daily Routine"></label>
            <label class="field full"><span>Description</span><input name="description" value="" placeholder="What is this routine for?"></label>
            <div class="full small muted">${s.isQueueMode ? `Saving ${s.queueItems.length} queue blocks (${s.queueItems.reduce((sum, item) => sum + item.targetMinutes, 0)} minutes).` : "Saving the current single practice block as a one-item routine."}</div>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn primary">Save routine</button>
        </div>
      </form>
    `);
    dialog.querySelector('[name="name"]')?.focus();
  }

  App.forms.routineForm = (form) => {
    const data = new FormData(form);
    const id = store.saveActiveQueueAsRoutine(data.get("name"), data.get("description"));
    App.closeDialog();
    App.render();
    if (id) App.toast("Routine saved to your blueprints.");
  };

  function openPastSessionDialog() {
    const s = store.studio;
    const now = Date.now();
    const selectedPiece = s.selectedPieceId ? store.getPiece(s.selectedPieceId) : null;
    const selectedSection = s.selectedSectionId ? store.getSection(s.selectedSectionId) : null;
    const bpm = selectedSection?.lastPracticedBpm ?? selectedPiece?.lastPracticedBpm ?? s.metronomeBpm;
    const target = selectedSection?.targetBpm ?? selectedPiece?.targetBpm ?? s.targetBpm;
    const dialog = App.mountDialog(`
      ${App.dialogHead("Log a past practice session", "Backfill a session you already played — history feeds your streak, BPM curves and mastery.")}
      <form id="pastSessionForm">
        <div class="dialog-body">
          <div class="form-grid">
            <label class="field"><span>Date & time</span><input type="datetime-local" name="timestamp" value="${OU.localDateTimeInputValue(now)}" required></label>
            <label class="field"><span>Duration (minutes)</span><input type="number" name="duration" min="1" max="600" value="${s.targetDurationMinutes || 30}" required></label>
            <label class="field"><span>Piece</span><select name="piece" id="pastPiece">${App.allPieceSelectOptions(selectedPiece?.id ?? null, "Independent technique / warmup")}</select></label>
            <label class="field"><span>Movement / section</span><select name="section" id="pastSection">${App.sectionOptions(selectedPiece?.id ?? null, selectedSection?.id ?? null)}</select></label>
            <label class="field"><span>Custom title (if no piece)</span><input name="customTitle" value="${selectedPiece ? "" : h(s.customPieceTitle)}" placeholder="e.g. Open-string bow warmup"></label>
            <label class="field"><span>Instrument</span><select name="instrument">${store.allInstruments().map((name) => `<option${name === s.selectedInstrument ? " selected" : ""}>${h(name)}</option>`).join("")}</select></label>
            <label class="field"><span>Category</span><select name="category">${Object.entries(OU.CATEGORIES).map(([key, value]) => `<option value="${key}"${key === s.selectedCategory ? " selected" : ""}>${h(value.label)}</option>`).join("")}</select></label>
            <label class="field"><span>Practiced BPM</span><input type="number" name="bpm" min="20" max="320" value="${bpm}"></label>
            <label class="field"><span>Target BPM</span><input type="number" name="targetBpm" min="20" max="320" value="${target}"></label>
            <label class="field"><span>Mood</span><select name="mood">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}"${n === s.moodRating ? " selected" : ""}>${moodEmoji(n)} ${n} / 5</option>`).join("")}</select></label>
            <label class="field full"><span>Measures / passages</span><input name="measures" value="${h(s.measuresPracticed)}" placeholder="e.g. m. 15–22"></label>
            <label class="field full"><span>Focus tags (comma separated)</span><input name="tags" value="${h(s.selectedFocusTags.join(", "))}" placeholder="Technique, Dynamics, Slow Practice"></label>
            <label class="field full"><span>Session notes</span><textarea name="notes" placeholder="What happened in this session?">${h(s.sessionNotes)}</textarea></label>
            <label class="field full"><span>Next session goal</span><input name="goal" value="${h(s.nextSessionGoal)}" placeholder="One clear intention for next time"></label>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn primary">Save past session</button>
        </div>
      </form>
    `, {
      wide: true,
      onReady(dlg) {
        const pieceSelect = dlg.querySelector("#pastPiece");
        const sectionSelect = dlg.querySelector("#pastSection");
        const bpmInput = dlg.querySelector('[name="bpm"]');
        const targetInput = dlg.querySelector('[name="targetBpm"]');
        const instrumentSelect = dlg.querySelector('[name="instrument"]');
        const categorySelect = dlg.querySelector('[name="category"]');

        const applyDefaults = () => {
          const piece = pieceSelect.value ? store.getPiece(Number(pieceSelect.value)) : null;
          const section = sectionSelect.value ? store.getSection(Number(sectionSelect.value)) : null;
          if (piece) {
            instrumentSelect.value = piece.instrument;
            categorySelect.value = piece.category;
            bpmInput.value = section?.lastPracticedBpm ?? piece.lastPracticedBpm;
            targetInput.value = section?.targetBpm ?? piece.targetBpm;
          }
        };

        pieceSelect.addEventListener("change", () => {
          sectionSelect.innerHTML = App.sectionOptions(pieceSelect.value ? Number(pieceSelect.value) : null, null);
          applyDefaults();
        });
        sectionSelect.addEventListener("change", applyDefaults);
      },
    });
    dialog.querySelector('[name="duration"]')?.focus();
  }

  App.forms.pastSessionForm = (form) => {
    const data = new FormData(form);
    const pieceId = data.get("piece") ? Number(data.get("piece")) : null;
    const sectionId = data.get("section") ? Number(data.get("section")) : null;
    const piece = pieceId ? store.getPiece(pieceId) : null;
    const section = sectionId ? store.getSection(sectionId) : null;
    const timestamp = new Date(data.get("timestamp")).getTime();
    const customTitle = String(data.get("customTitle") || "").trim();

    store.logPastSession({
      pieceId,
      sectionId,
      pieceTitle: piece?.title || customTitle || "Past Practice Session",
      sectionName: section?.name || "",
      composer: piece?.composer || "",
      instrument: String(data.get("instrument") || "Piano"),
      category: piece?.category || String(data.get("category") || "REPERTOIRE"),
      durationMinutes: Number(data.get("duration")),
      practicedBpm: Number(data.get("bpm")),
      targetBpmSnapshot: section?.targetBpm ?? piece?.targetBpm ?? Number(data.get("targetBpm")),
      measuresPracticed: String(data.get("measures") || ""),
      focusTags: OU.parseCsvTags(String(data.get("tags") || "")),
      sessionNotes: String(data.get("notes") || ""),
      nextSessionGoal: String(data.get("goal") || ""),
      moodRating: Number(data.get("mood")),
      timestampEpochMillis: Number.isFinite(timestamp) ? timestamp : Date.now(),
    });
    App.closeDialog();
    App.render();
    App.toast("Past session added to your journal.");
  };

  App.views.studio = studioView;
  App.openPastSessionDialog = openPastSessionDialog;
})();
