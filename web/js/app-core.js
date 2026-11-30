/*
 * Ostinato Web — application core.
 * Shared state, rendering chrome, dialogs, timers and event delegation.
 * Views and action handlers are contributed by the app-*.js files.
 */
(function () {
  const OU = window.OU;
  const store = window.OstinatoStore;
  const Analytics = window.OstinatoAnalytics;
  const metro = window.OstinatoMetronome;
  const h = OU.escapeHtml;

  const ui = {
    tab: "studio",
    banner: null,
    journalQuery: "",
    journalPiece: "All",
    statsMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    statsPieceId: null,
    activeBeat: 0,
    tapTimes: [],
    standOpen: false,
    saveTimer: null,
  };

  const view = document.getElementById("view");
  const rail = document.getElementById("rail");
  const topbarActions = document.getElementById("topbarActions");
  const dialogHost = document.getElementById("dialogHost");

  const App = {
    ui,
    h,
    store,
    analytics: Analytics,
    metro,
    views: {},
    actions: {},
    changes: {},
    inputs: {},
    forms: {},
  };
  window.App = App;

  // ------------------------------------------------------------------ helpers

  const catLabel = (category) => OU.CATEGORIES[category]?.label ?? "Repertoire Piece";
  const catShort = (category) => OU.CATEGORIES[category]?.short ?? "Repertoire";
  const statusLabel = (status) => OU.STATUSES[status]?.label ?? "Learning";
  const statusClass = (status) => (status === "MASTERED" ? "sage" : status === "POLISHING" ? "brass" : "");

  function frameTimestamp(epoch) {
    return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(epoch)) +
      " · " + new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(epoch));
  }

  function toast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => el.classList.remove("show"), 3400);
  }

  function scheduleSave() {
    clearTimeout(ui.saveTimer);
    ui.saveTimer = setTimeout(() => store.save(), 450);
  }

  function flushSave() {
    clearTimeout(ui.saveTimer);
    store.save();
  }

  function tagPills(csv) {
    return OU.parseCsvTags(csv).map((tag) => `<span class="pill">${h(tag)}</span>`).join("");
  }

  const moodEmoji = (rating) => ({ 1: "😖", 2: "😕", 3: "😐", 4: "🙂", 5: "🤩" }[Number(rating)] || "🙂");

  function pieceOptions(selectedPieceId, selectedSectionId) {
    const selectedId = selectedPieceId == null ? "custom" : String(selectedPieceId);
    const selectedSec = selectedSectionId == null ? "" : String(selectedSectionId);
    let html = `<option value="custom"${selectedId === "custom" ? " selected" : ""}>Independent technique / warmup</option>`;
    store.piecesWithSections().forEach(({ piece, sections }) => {
      html += `<optgroup label="${h(piece.title)}">`;
      html += `<option value="${piece.id}|"${selectedId === String(piece.id) && !selectedSec ? " selected" : ""}>${h(piece.title)} — full piece</option>`;
      sections.forEach((section) => {
        const selected = selectedId === String(piece.id) && selectedSec === String(section.id);
        html += `<option value="${piece.id}|${section.id}"${selected ? " selected" : ""}>↳ ${h(section.name)}</option>`;
      });
      html += `</optgroup>`;
    });
    return html;
  }

  function allPieceSelectOptions(selectedId, placeholder = "Independent technique") {
    let html = `<option value=""${selectedId == null || selectedId === "" ? " selected" : ""}>${h(placeholder)}</option>`;
    store.piecesWithSections().forEach(({ piece, sections }) => {
      html += `<optgroup label="${h(piece.title)}">`;
      html += `<option value="${piece.id}|"${String(selectedId) === String(piece.id) ? " selected" : ""}>${h(piece.title)} — full piece</option>`;
      sections.forEach((section) => {
        html += `<option value="${piece.id}|${section.id}">↳ ${h(section.name)}</option>`;
      });
      html += `</optgroup>`;
    });
    return html;
  }

  function sectionOptions(pieceId, selectedId) {
    if (!pieceId) return `<option value="">—</option>`;
    const sections = store.sectionsForPiece(pieceId);
    if (!sections.length) return `<option value="">No movements yet</option>`;
    return `<option value="">Full piece</option>` + sections.map((section) =>
      `<option value="${section.id}"${String(selectedId) === String(section.id) ? " selected" : ""}>${h(section.name)}</option>`
    ).join("");
  }

  function durationLabel(minutes) {
    const total = Math.max(0, Math.round(Number(minutes) || 0));
    const hours = Math.floor(total / 60);
    const mins = total % 60;
    if (!hours) return `${mins}m`;
    return mins ? `${hours}h ${mins}m` : `${hours}h`;
  }

  Object.assign(App, {
    catLabel, catShort, statusLabel, statusClass, frameTimestamp,
    toast, scheduleSave, flushSave, tagPills, moodEmoji,
    pieceOptions, allPieceSelectOptions, sectionOptions, durationLabel,
  });

  // ------------------------------------------------------------------- theme

  function applyTheme() {
    const pref = store.prefs.themeMode;
    let resolved = pref;
    if (pref === "SYSTEM") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "NIGHT_STAGE" : "DAY";
    }
    const theme = resolved === "DAY" ? "day" : resolved === "NIGHT_OLED" ? "night-oled" : "night-stage";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.setProperty(
      "--ambient",
      store.prefs.reducedAccents ? "0" : "1"
    );
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "day" ? "#FDFBF6" : theme === "night-oled" ? "#000000" : "#101318");
    App.theme = theme;
  }

  App.applyTheme = applyTheme;

  // ----------------------------------------------------------------- topbars

  function renderTopbar() {
    const streak = Analytics.streak(store.filteredSessions(), store.prefs.weeklyGoalMinutes);
    const instruments = ["All", ...store.allInstruments()];
    const filter = store.prefs.globalInstrumentFilter || "All";
    const mode = store.prefs.themeMode;
    const icon = mode === "DAY" ? "☀" : mode === "NIGHT_STAGE" ? "☾" : mode === "NIGHT_OLED" ? "●" : "◐";
    const modeName = {
      DAY: "Day (Sheet Music Paper)",
      NIGHT_STAGE: "Night (Stage Amber)",
      NIGHT_OLED: "Night (OLED Pit)",
      SYSTEM: "System auto",
    }[mode] || "Day";

    topbarActions.innerHTML = `
      <button class="streak-chip" data-action="goto-stats" title="Weekly consistency streak — open stats">
        <span aria-hidden="true">🔥</span><strong>${streak}</strong><span>week${streak === 1 ? "" : "s"}</span>
      </button>
      <label class="meta-chip" title="Filter repertoire, journal and stats by instrument">
        <span class="faint" aria-hidden="true">🎻</span>
        <select data-action="set-instrument-filter" aria-label="Instrument filter">
          ${instruments.map((name) => `<option value="${h(name)}"${name === filter ? " selected" : ""}>${name === "All" ? "All instruments" : h(name)}</option>`).join("")}
        </select>
      </label>
      <button class="icon-btn" data-action="cycle-theme" title="Visual mode: ${h(modeName)}" aria-label="Cycle visual mode">${icon}</button>
      <button class="icon-btn primary" data-action="open-settings" title="Settings & data" aria-label="Settings and data">⚙</button>
    `;
  }

  const TABS = [
    { id: "studio", label: "Studio", icon: "▶" },
    { id: "journal", label: "Journal", icon: "☰" },
    { id: "repertoire", label: "Repertoire", icon: "♫" },
    { id: "stats", label: "Stats", icon: "▤" },
  ];

  function renderRail() {
    rail.innerHTML = `
      <div class="rail-label">Workspace</div>
      ${TABS.map((tab) => `
        <button class="rail-btn${ui.tab === tab.id ? " active" : ""}" data-action="nav" data-tab="${tab.id}" aria-current="${ui.tab === tab.id ? "page" : "false"}">
          <span class="rail-icon" aria-hidden="true">${tab.icon}</span>
          <span>${tab.label}</span>
        </button>
      `).join("")}
      <div class="rail-footer">
        <div>${store.sessions.length} session${store.sessions.length === 1 ? "" : "s"} · ${store.pieces.length} piece${store.pieces.length === 1 ? "" : "s"}</div>
        <div style="margin-top:4px">Offline · data stays on this device</div>
        <div style="margin-top:4px">v1.0 · web</div>
      </div>
    `;
  }

  function render(resetScroll = false) {
    applyTheme();
    renderTopbar();
    renderRail();
    const scrollTop = view.scrollTop;
    const builder = App.views[ui.tab] || App.views.studio;
    view.innerHTML = `<div class="view-inner">${builder ? builder() : ""}</div>`;
    view.scrollTop = resetScroll ? 0 : scrollTop;
    syncMetronome();
    updateTimerUI();
    updateBeatDots();
    updateMetroButtons();
    if (ui.standOpen) renderStand();
  }

  App.render = render;
  App.renderTopbar = renderTopbar;

  // --------------------------------------------------------------- metronome

  function syncMetronome() {
    const s = store.studio;
    metro.configure({
      bpm: s.metronomeBpm,
      beatsPerMeasure: s.beatsPerMeasure,
      beatPattern: s.beatPattern,
      subdivisionMode: s.subdivisionMode,
      isMuted: s.metronomeMuted,
    });
  }

  function updateMetroButtons() {
    document.querySelectorAll("[data-metro-toggle]").forEach((button) => {
      button.textContent = metro.playing ? "■ Stop metronome" : "▶ Start metronome";
      button.classList.toggle("primary", !metro.playing);
    });
  }

  function updateBeatDots() {
    document.querySelectorAll("[data-beat-index]").forEach((dot) => {
      const index = Number(dot.dataset.beatIndex);
      dot.classList.toggle("active", metro.playing && index === ui.activeBeat);
    });
  }

  function updateBpmUI() {
    const bpm = store.studio.metronomeBpm;
    const value = document.getElementById("bpmValue");
    if (value) value.textContent = bpm;
    const range = document.getElementById("bpmRange");
    if (range && Number(range.value) !== bpm) range.value = bpm;
    const tempo = document.getElementById("bpmTempo");
    if (tempo) tempo.textContent = OU.tempoMarkingForBpm(bpm);
  }

  Object.assign(App, { syncMetronome, updateMetroButtons, updateBeatDots, updateBpmUI });

  metro.subscribe((event) => {
    if (event.type === "beat") {
      ui.activeBeat = event.beat;
      updateBeatDots();
      const standBeat = document.getElementById("standBeat");
      if (standBeat) standBeat.textContent = `${event.beat} / ${store.studio.beatsPerMeasure}`;
    } else if (event.type === "started") {
      ui.activeBeat = 1;
      updateBeatDots();
      updateMetroButtons();
    } else if (event.type === "stopped") {
      ui.activeBeat = 0;
      updateBeatDots();
      updateMetroButtons();
    }
  });

  // ------------------------------------------------------------------- timer

  function updateTimerUI() {
    const elapsed = store.getElapsedSeconds();
    const clock = document.getElementById("timerClock");
    if (clock) {
      clock.textContent = OU.formatClock(elapsed);
      clock.classList.toggle("running", store.timer.isRunning);
    }
    const label = document.getElementById("timerStatus");
    if (label) {
      label.textContent = store.timer.isRunning
        ? "Recording practice time"
        : elapsed > 0 ? "Paused" : "Ready when you are";
    }
    const toggle = document.getElementById("timerToggle");
    if (toggle) toggle.textContent = store.timer.isRunning ? "❚❚ Pause" : "▶ Start";

    const target = store.studio.targetDurationMinutes;
    const fill = document.getElementById("timerProgress");
    if (fill) {
      const pct = target > 0 ? Math.min(100, (elapsed / (target * 60)) * 100) : 0;
      fill.style.width = `${pct}%`;
    }
    const targetLabel = document.getElementById("timerTargetLabel");
    if (targetLabel) {
      targetLabel.textContent = target > 0
        ? `${OU.formatMinutes(elapsed / 60)} of ${target}m target`
        : "No target set";
    }
    const queueElapsed = document.getElementById("queueActiveElapsed");
    if (queueElapsed) queueElapsed.textContent = OU.formatClock(elapsed);

    const standClock = document.getElementById("standClock");
    if (standClock) {
      standClock.textContent = OU.formatClock(elapsed);
      standClock.classList.toggle("running", store.timer.isRunning);
    }
    const standTarget = document.getElementById("standTarget");
    if (standTarget) {
      standTarget.textContent = target > 0 ? `${OU.formatMinutes(elapsed / 60)} / ${target}m` : "Free practice";
    }
  }

  App.updateTimerUI = updateTimerUI;

  // ----------------------------------------------------------------- dialogs

  function mountDialog(html, { wide = false, onReady = null } = {}) {
    dialogHost.innerHTML = `<dialog${wide ? ' class="wide"' : ""} id="appDialog">${html}</dialog>`;
    const dialog = dialogHost.querySelector("dialog");
    dialog.addEventListener("close", () => {
      if (dialogHost.contains(dialog)) dialogHost.innerHTML = "";
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.showModal();
    if (onReady) onReady(dialog);
    return dialog;
  }

  function closeDialog() {
    const dialog = dialogHost.querySelector("dialog");
    if (dialog) dialog.close();
  }

  function dialogHead(title, subtitle) {
    return `
      <div class="dialog-head">
        <div>
          <h2 class="dialog-title">${h(title)}</h2>
          ${subtitle ? `<div class="dialog-sub">${h(subtitle)}</div>` : ""}
        </div>
        <button class="icon-btn" data-action="close-dialog" aria-label="Close" type="button">✕</button>
      </div>
    `;
  }

  Object.assign(App, { mountDialog, closeDialog, dialogHead });
  App.actions["close-dialog"] = closeDialog;

  // ------------------------------------------------------------------- stand

  function renderStand() {
    if (!ui.standOpen) return;
    const s = store.studio;
    let overlay = document.getElementById("standOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "standOverlay";
      overlay.className = "stand-overlay";
      document.body.appendChild(overlay);
    }
    const section = s.sectionName ? ` — ${h(s.sectionName)}` : "";
    const beats = s.beatPattern.map((level, index) => `
      <div class="stand-beat${level === "MUTE" ? " mute" : ""}" data-beat-index="${index + 1}">${index + 1}</div>
    `).join("");
    overlay.innerHTML = `
      <div class="stand-top">
        <div>
          <div class="card-kicker">${s.isQueueMode ? `Routine · ${h(s.activeRoutineName)}` : "Now practicing"}</div>
          <h2 class="stand-piece">${h(s.customPieceTitle || "Choose a piece")}${section}</h2>
          <div class="stand-meta">${h(s.customComposer || "Independent practice")} · ${h(s.selectedInstrument)} · ${catShort(s.selectedCategory)}</div>
        </div>
        <button class="icon-btn" data-action="close-stand" aria-label="Close music stand mode">✕</button>
      </div>
      <div class="stand-center">
        <div>
          <div class="timer-label">Practice time</div>
          <div class="stand-time" id="standClock">${OU.formatClock(store.getElapsedSeconds())}</div>
          <div class="stand-meta" id="standTarget"></div>
        </div>
        <div style="text-align:right">
          <div class="timer-label">Metronome</div>
          <div class="stand-bpm">${s.metronomeBpm} <span class="bpm-unit">BPM</span></div>
          <div class="bpm-tempo" style="margin-top:4px">${OU.tempoMarkingForBpm(s.metronomeBpm)}</div>
          <div class="stand-beats">${beats}</div>
          <div class="stand-meta" style="margin-top:10px">Beat <span id="standBeat">${ui.activeBeat} / ${s.beatsPerMeasure}</span></div>
        </div>
      </div>
      <div class="stand-notes">${h(s.sessionNotes || "Keep the body loose, listen deeply, and let the phrase breathe.")}</div>
      ${s.nextSessionGoal ? `<div class="stand-goal" style="margin-top:18px"><strong>Next goal:</strong> ${h(s.nextSessionGoal)}</div>` : ""}
      <div class="stand-foot">
        <button class="btn primary" data-action="toggle-timer" id="standTimerBtn">${store.timer.isRunning ? "❚❚ Pause timer" : "▶ Start timer"}</button>
        <button class="btn" data-action="toggle-metronome">${metro.playing ? "■ Stop metronome" : "▶ Start metronome"}</button>
        <button class="btn" data-action="adjust-bpm" data-delta="-2">− 2 BPM</button>
        <button class="btn" data-action="adjust-bpm" data-delta="2">+ 2 BPM</button>
        <button class="btn ghost" data-action="close-stand">Exit music stand</button>
      </div>
    `;
    updateTimerUI();
    updateBeatDots();
  }

  App.renderStand = renderStand;

  // --------------------------------------------------------------- delegation

  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const action = el.dataset.action;
    const handler = App.actions[action];
    if (handler) {
      event.preventDefault();
      handler(el, event);
    }
  });

  document.addEventListener("change", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const handler = App.changes[el.dataset.action];
    if (handler) handler(el, event);
  });

  document.addEventListener("input", (event) => {
    const el = event.target.closest("[data-action]");
    if (!el) return;
    const handler = App.inputs[el.dataset.action];
    if (handler) handler(el, event);
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    // Use the attribute: a control named "id" shadows form.id with a DOM element.
    const formId = form.getAttribute ? form.getAttribute("id") : form.id;
    if (!formId) return;
    const handler = App.forms[formId];
    if (!handler) return;
    event.preventDefault();
    handler(form, event);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && ui.standOpen) {
      ui.standOpen = false;
      document.getElementById("standOverlay")?.remove();
      document.body.style.overflow = "";
      return;
    }
    if (event.key === " " && ui.tab === "studio" && !ui.standOpen) {
      const tag = (event.target.tagName || "").toLowerCase();
      if (["input", "textarea", "select", "button"].includes(tag)) return;
      event.preventDefault();
      store.toggleTimer();
      updateTimerUI();
      updateTimerButtons();
    }
  });

  function updateTimerButtons() {
    const toggle = document.getElementById("timerToggle");
    if (toggle) toggle.textContent = store.timer.isRunning ? "❚❚ Pause" : "▶ Start";
    const stand = document.getElementById("standTimerBtn");
    if (stand) stand.textContent = store.timer.isRunning ? "❚❚ Pause timer" : "▶ Start timer";
    const status = document.getElementById("timerStatus");
    if (status) status.textContent = store.timer.isRunning ? "Recording practice time" : store.getElapsedSeconds() > 0 ? "Paused" : "Ready when you are";
  }

  App.updateTimerButtons = updateTimerButtons;

  // -------------------------------------------------------------------- boot

  function start() {
    applyTheme();
    render(true);
    window.setInterval(updateTimerUI, 250);
    window.addEventListener("beforeunload", flushSave);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener?.("change", () => {
      if (store.prefs.themeMode === "SYSTEM") render();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flushSave();
    });
  }

  App.start = start;
})();
