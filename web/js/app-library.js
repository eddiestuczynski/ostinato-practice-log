/*
 * Ostinato Web — Repertoire library and Session Journal.
 */
(function () {
  const OU = window.OU;
  const store = window.OstinatoStore;
  const App = window.App;
  const ui = App.ui;
  const h = App.h;
  const { catShort, tagPills, moodEmoji } = App;

  // ----------------------------------------------------------------- repertoire

  function repertoireView() {
    const list = store.filteredPiecesWithSections();
    const filter = store.prefs.globalInstrumentFilter;
    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">Repertoire</h1>
          <p class="page-sub">${list.length} piece${list.length === 1 ? "" : "s"}${filter && filter !== "All" ? ` on ${h(filter)}` : ""} · best tempos, movements and next-session intentions.</p>
        </div>
        <div class="page-actions">
          <button class="btn primary" data-action="add-piece">＋ Add piece</button>
        </div>
      </div>
      ${list.length === 0 ? `
        <div class="empty">
          <div class="empty-icon">♫</div>
          <h2 style="margin:0 0 6px">No pieces here yet</h2>
          <p style="margin:0 0 16px">Add your first repertoire piece, étude or technique item to start tracking tempo and practice history.</p>
          <button class="btn primary" data-action="add-piece">Add your first piece</button>
        </div>
      ` : `<div class="piece-grid">${list.map(pieceCard).join("")}</div>`}
    `;
  }

  function pieceCard({ piece, sections }) {
    const progress = OU.masteryProgress(piece.bestBpm, piece.targetBpm);
    const pct = Math.round(progress * 100);
    return `
      <article class="card piece-card status-${h(piece.status)}">
        <div>
          <h3 class="piece-title">${h(piece.title)}</h3>
          <div class="piece-composer">${h(piece.composer || "Unknown composer")} · ${h(piece.instrument)}</div>
        </div>
        <div class="piece-badges">
          <span class="pill primary">${h(catShort(piece.category))}</span>
          <span class="pill ${App.statusClass(piece.status)}">${h(App.statusLabel(piece.status))}</span>
          ${piece.keySignature ? `<span class="pill">${h(piece.keySignature)}</span>` : ""}
          <span class="pill outline">${piece.timeSignatureBeats}/${piece.timeSignatureNoteValue}</span>
        </div>

        <div class="piece-bpm">
          <div class="item"><div class="k">Best</div><div class="v">${piece.bestBpm}<small> BPM</small></div></div>
          <div class="item"><div class="k">Last</div><div class="v">${piece.lastPracticedBpm}<small> BPM</small></div></div>
          <div class="item"><div class="k">Target</div><div class="v">${piece.targetBpm}<small> BPM</small></div></div>
        </div>
        <div>
          <div class="row between small" style="margin-bottom:5px">
            <span class="faint">Tempo mastery</span><strong class="num">${pct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill${piece.status === "MASTERED" ? " sage" : piece.status === "POLISHING" ? " brass" : ""}" style="width:${pct}%"></div></div>
        </div>

        ${piece.practiceNotes ? `<div class="piece-notes">${h(piece.practiceNotes)}</div>` : ""}
        ${piece.nextSessionGoal ? `<div class="session-goal"><strong>Next:</strong> ${h(piece.nextSessionGoal)}</div>` : ""}
        <div class="tiny faint">${piece.lastPracticedAtEpochMillis ? `Last practiced ${OU.relativeDay(piece.lastPracticedAtEpochMillis)} · ${OU.formatMinutes(piece.totalMinutesPracticed)} total` : `Never practiced · ${OU.formatMinutes(piece.totalMinutesPracticed)} total`}</div>

        ${sections.length ? `
          <div class="section-list">
            ${sections.map((section) => `
              <div class="section-row">
                <span class="name">${h(section.name)}</span>
                <span class="bpm num">${section.lastPracticedBpm} → ${section.targetBpm}</span>
                <button class="btn sm secondary" data-action="practice-piece" data-id="${piece.id}" data-section="${section.id}">Practice</button>
                <button class="btn sm ghost" data-action="edit-section" data-id="${section.id}" aria-label="Edit ${h(section.name)}">Edit</button>
                <button class="btn sm ghost" data-action="delete-section" data-id="${section.id}" aria-label="Delete ${h(section.name)}">✕</button>
              </div>
            `).join("")}
          </div>
        ` : ""}

        <div class="piece-actions">
          <button class="btn secondary" data-action="practice-piece" data-id="${piece.id}">▶ Practice now</button>
          <button class="btn sm" data-action="add-section" data-id="${piece.id}">＋ Movement</button>
          <button class="btn sm ghost" data-action="edit-piece" data-id="${piece.id}">Edit</button>
          <button class="btn sm danger" data-action="delete-piece" data-id="${piece.id}">Delete</button>
        </div>
      </article>
    `;
  }

  // -------------------------------------------------------------------- journal

  function filteredJournalSessions() {
    let list = store.filteredSessions();
    if (ui.journalPiece !== "All") {
      list = list.filter((session) => String(session.pieceId ?? "none") === String(ui.journalPiece));
    }
    const q = ui.journalQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((session) => [
        session.pieceTitle, session.sectionName, session.composer, session.instrument,
        session.sessionNotes, session.focusTags, session.measuresPracticed, session.nextSessionGoal,
        OU.CATEGORIES[session.category]?.short,
      ].some((value) => String(value || "").toLowerCase().includes(q)));
    }
    return list;
  }

  function journalView() {
    const sessions = store.filteredSessions();
    const pieceChoices = new Map();
    sessions.forEach((session) => {
      const key = String(session.pieceId ?? "none");
      if (!pieceChoices.has(key)) pieceChoices.set(key, session.pieceTitle);
    });
    const totalMinutes = sessions.reduce((sum, session) => sum + session.durationMinutes, 0);

    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">Session Journal</h1>
          <p class="page-sub">${sessions.length} session${sessions.length === 1 ? "" : "s"} · ${OU.formatMinutes(totalMinutes)} of focused work, newest first.</p>
        </div>
        <div class="page-actions">
          <button class="btn primary" data-action="open-past-session">＋ Log past session</button>
        </div>
      </div>

      <div class="filter-bar">
        <input type="search" data-action="journal-search" value="${h(ui.journalQuery)}" placeholder="Search notes, pieces, tags, measures…" aria-label="Search sessions">
        <select data-action="journal-piece" aria-label="Filter by piece">
          <option value="All"${ui.journalPiece === "All" ? " selected" : ""}>All pieces</option>
          ${[...pieceChoices.entries()].map(([key, title]) => `<option value="${h(key)}"${ui.journalPiece === key ? " selected" : ""}>${h(title)}</option>`).join("")}
        </select>
        ${ui.journalQuery || ui.journalPiece !== "All" ? `<button class="chip" data-action="clear-journal-filter">Clear filters</button>` : ""}
        <span class="grow"></span>
        <span class="small faint" id="journalCount">${filteredJournalSessions().length} shown</span>
      </div>

      <div class="journal-list" id="journalList">${journalListHTML()}</div>
    `;
  }

  function journalListHTML() {
    const sessions = filteredJournalSessions();
    if (!sessions.length) {
      return `
        <div class="empty">
          <div class="empty-icon">☰</div>
          <h2 style="margin:0 0 6px">No sessions match</h2>
          <p style="margin:0 0 16px">Adjust the filters, or log a session you already played.</p>
          <button class="btn primary" data-action="open-past-session">Log past session</button>
        </div>
      `;
    }
    return sessions.map(sessionCard).join("");
  }

  function sessionCard(session) {
    const tags = tagPills(session.focusTags);
    const section = session.sectionName ? ` — ${h(session.sectionName)}` : "";
    return `
      <article class="card session-card">
        <div class="session-head">
          <div style="min-width:0">
            <h3 class="session-title">${h(session.pieceTitle)}${section}</h3>
            <div class="session-sub">${h(session.composer || "Independent practice")} · ${h(session.instrument)} · ${h(catShort(session.category))}${session.routineName ? ` · ${h(session.routineName)}` : ""}</div>
          </div>
          <div style="text-align:right">
            <div class="session-duration">${session.durationMinutes}m</div>
            <div class="tiny faint num">${session.practicedBpm} / ${session.targetBpmSnapshot} BPM</div>
          </div>
        </div>
        <div class="session-meta">
          <span>${h(App.frameTimestamp(session.timestampEpochMillis))}</span>
          <span title="Mood">${moodEmoji(session.moodRating)} ${session.moodRating}/5</span>
          ${session.measuresPracticed ? `<span>📍 ${h(session.measuresPracticed)}</span>` : ""}
          ${tags ? `<span class="row" style="gap:4px">${tags}</span>` : ""}
        </div>
        ${session.sessionNotes ? `<p class="session-notes">${h(session.sessionNotes)}</p>` : ""}
        ${session.nextSessionGoal ? `<div class="session-goal"><strong>Next goal:</strong> ${h(session.nextSessionGoal)}</div>` : ""}
        <div class="session-actions">
          <button class="btn sm ghost" data-action="edit-session" data-id="${session.id}">Edit notes</button>
          <button class="btn sm danger" data-action="delete-session" data-id="${session.id}">Delete</button>
        </div>
      </article>
    `;
  }

  function refreshJournal() {
    const list = document.getElementById("journalList");
    if (list) list.innerHTML = journalListHTML();
    const count = document.getElementById("journalCount");
    if (count) count.textContent = `${filteredJournalSessions().length} shown`;
  }

  // -------------------------------------------------------------------- actions

  Object.assign(App.actions, {
    "add-piece"() {
      openPieceDialog(null);
    },

    "edit-piece"(el) {
      openPieceDialog(Number(el.dataset.id));
    },

    "delete-piece"(el) {
      const piece = store.getPiece(Number(el.dataset.id));
      if (!piece) return;
      if (!window.confirm(`Delete “${piece.title}” and its movements? Logged sessions stay in your journal.`)) return;
      store.deletePiece(piece.id);
      App.render();
      App.toast("Piece removed. Practice history is preserved.");
    },

    "practice-piece"(el) {
      const piece = store.getPiece(Number(el.dataset.id));
      if (!piece) return;
      const sectionId = el.dataset.section ? Number(el.dataset.section) : null;
      store.applyPieceToStudio(piece.id, sectionId);
      ui.tab = "studio";
      App.render(true);
      const section = sectionId ? store.getSection(sectionId) : null;
      App.toast(`Studio ready: ${piece.title}${section ? ` — ${section.name}` : ""}`);
    },

    "add-section"(el) {
      openSectionDialog(Number(el.dataset.id), null);
    },

    "edit-section"(el) {
      const section = store.getSection(Number(el.dataset.id));
      if (section) openSectionDialog(section.pieceId, section.id);
    },

    "delete-section"(el) {
      const section = store.getSection(Number(el.dataset.id));
      if (!section) return;
      if (!window.confirm(`Delete movement “${section.name}”?`)) return;
      store.deleteSection(section.id);
      App.render();
      App.toast("Movement deleted.");
    },

    "edit-session"(el) {
      openSessionEditDialog(Number(el.dataset.id));
    },

    "delete-session"(el) {
      const session = store.sessions.find((item) => item.id === Number(el.dataset.id));
      if (!session) return;
      if (!window.confirm(`Delete this ${session.durationMinutes}-minute session from ${OU.formatDate(session.timestampEpochMillis)}?`)) return;
      store.deleteSession(session.id);
      App.render();
      App.toast("Session deleted.");
    },

    "clear-journal-filter"() {
      ui.journalQuery = "";
      ui.journalPiece = "All";
      App.render();
    },
  });

  Object.assign(App.inputs, {
    "journal-search"(el) {
      ui.journalQuery = el.value;
      refreshJournal();
    },
  });

  Object.assign(App.changes, {
    "journal-piece"(el) {
      ui.journalPiece = el.value;
      refreshJournal();
    },
  });

  // -------------------------------------------------------------------- dialogs

  function openPieceDialog(pieceId) {
    const piece = pieceId ? store.getPiece(pieceId) : null;
    const editing = Boolean(piece);
    const instruments = store.allInstruments();
    const dialog = App.mountDialog(`
      ${App.dialogHead(editing ? "Edit piece" : "Add repertoire piece", editing ? "Update tempo, status and intentions." : "Track a piece, étude or technique item.")}
      <form id="pieceForm">
        <div class="dialog-body">
          <input type="hidden" name="id" value="${piece?.id ?? ""}">
          <div class="form-grid">
            <label class="field full"><span>Title</span><input name="title" required value="${h(piece?.title ?? "")}" placeholder="e.g. Partita No. 2 in D Minor"></label>
            <label class="field"><span>Composer / source</span><input name="composer" value="${h(piece?.composer ?? "")}" placeholder="e.g. J.S. Bach"></label>
            <label class="field"><span>Instrument</span><select name="instrument">${instruments.map((name) => `<option${name === (piece?.instrument ?? store.studio.selectedInstrument) ? " selected" : ""}>${h(name)}</option>`).join("")}</select></label>
            <label class="field"><span>Category</span><select name="category">${Object.entries(OU.CATEGORIES).map(([key, value]) => `<option value="${key}"${key === (piece?.category ?? "REPERTOIRE") ? " selected" : ""}>${h(value.label)}</option>`).join("")}</select></label>
            <label class="field"><span>Status</span><select name="status">${Object.entries(OU.STATUSES).map(([key, value]) => `<option value="${key}"${key === (piece?.status ?? "LEARNING") ? " selected" : ""}>${h(value.label)}</option>`).join("")}</select></label>
            <label class="field"><span>Key signature</span><input name="keySignature" value="${h(piece?.keySignature ?? "")}" placeholder="e.g. D Minor"></label>
            <div class="field"><span>Time signature</span><div class="row" style="gap:8px"><select name="beats" style="flex:1">${Array.from({ length: 16 }, (_, i) => i + 1).map((n) => `<option value="${n}"${n === (piece?.timeSignatureBeats ?? 4) ? " selected" : ""}>${n}</option>`).join("")}</select><span class="faint">/</span><select name="noteValue" style="flex:1">${[2, 4, 8, 16].map((n) => `<option value="${n}"${n === (piece?.timeSignatureNoteValue ?? 4) ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>
            ${editing ? `
              <label class="field"><span>Best BPM</span><input type="number" name="bestBpm" min="20" max="320" value="${piece.bestBpm}"></label>
              <label class="field"><span>Last practiced BPM</span><input type="number" name="lastBpm" min="20" max="320" value="${piece.lastPracticedBpm}"></label>
            ` : `
              <label class="field"><span>Starting BPM</span><input type="number" name="bestBpm" min="20" max="320" value="92"></label>
            `}
            <label class="field"><span>Target BPM</span><input type="number" name="targetBpm" min="20" max="320" value="${piece?.targetBpm ?? 120}"></label>
            <label class="field full"><span>Practice notes</span><textarea name="practiceNotes" placeholder="Technical focus, fingering ideas, sound image…">${h(piece?.practiceNotes ?? "")}</textarea></label>
            <label class="field full"><span>Next session goal</span><input name="nextSessionGoal" value="${h(piece?.nextSessionGoal ?? "")}" placeholder="One clear intention for this piece"></label>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn primary">${editing ? "Save changes" : "Add piece"}</button>
        </div>
      </form>
    `, { wide: true });
    dialog.querySelector('[name="title"]')?.focus();
  }

  App.forms.pieceForm = (form) => {
    const data = new FormData(form);
    const id = data.get("id") ? Number(data.get("id")) : null;
    if (id) {
      const existing = store.getPiece(id);
      if (!existing) return;
      store.updatePiece({
        ...existing,
        title: String(data.get("title") || "").trim(),
        composer: String(data.get("composer") || "").trim(),
        instrument: String(data.get("instrument") || "Piano"),
        category: String(data.get("category") || "REPERTOIRE"),
        status: String(data.get("status") || "LEARNING"),
        keySignature: String(data.get("keySignature") || "").trim(),
        timeSignatureBeats: OU.clamp(Number(data.get("beats")) || 4, 1, 16),
        timeSignatureNoteValue: [2, 4, 8, 16].includes(Number(data.get("noteValue"))) ? Number(data.get("noteValue")) : 4,
        bestBpm: OU.clamp(Number(data.get("bestBpm")) || existing.bestBpm, 20, 320),
        lastPracticedBpm: OU.clamp(Number(data.get("lastBpm")) || existing.lastPracticedBpm, 20, 320),
        targetBpm: OU.clamp(Number(data.get("targetBpm")) || existing.targetBpm, 20, 320),
        practiceNotes: String(data.get("practiceNotes") || "").trim(),
        nextSessionGoal: String(data.get("nextSessionGoal") || "").trim(),
      });
      App.closeDialog();
      App.render();
      App.toast("Piece updated.");
    } else {
      store.addPiece({
        title: data.get("title"),
        composer: data.get("composer"),
        instrument: data.get("instrument"),
        category: data.get("category"),
        status: data.get("status"),
        keySignature: data.get("keySignature"),
        timeSignatureBeats: data.get("beats"),
        timeSignatureNoteValue: data.get("noteValue"),
        initialBpm: data.get("bestBpm"),
        targetBpm: data.get("targetBpm"),
        practiceNotes: data.get("practiceNotes"),
        nextSessionGoal: data.get("nextSessionGoal"),
      });
      App.closeDialog();
      App.render();
      App.toast("Piece added to your repertoire.");
    }
  };

  function openSectionDialog(pieceId, sectionId) {
    const piece = store.getPiece(pieceId);
    if (!piece) return;
    const section = sectionId ? store.getSection(sectionId) : null;
    const editing = Boolean(section);
    const dialog = App.mountDialog(`
      ${App.dialogHead(editing ? "Edit movement" : "Add movement", piece.title)}
      <form id="sectionForm">
        <div class="dialog-body">
          <input type="hidden" name="pieceId" value="${pieceId}">
          <input type="hidden" name="id" value="${section?.id ?? ""}">
          <div class="form-grid">
            <label class="field full"><span>Movement / section name</span><input name="name" required value="${h(section?.name ?? "")}" placeholder="e.g. I. Allemande"></label>
            <label class="field"><span>Best BPM</span><input type="number" name="bestBpm" min="20" max="320" value="${section?.bestBpm ?? piece.lastPracticedBpm}"></label>
            <label class="field"><span>Last practiced BPM</span><input type="number" name="lastBpm" min="20" max="320" value="${section?.lastPracticedBpm ?? piece.lastPracticedBpm}"></label>
            <label class="field"><span>Target BPM</span><input type="number" name="targetBpm" min="20" max="320" value="${section?.targetBpm ?? piece.targetBpm}"></label>
            <div class="field"><span>Time signature</span><div class="row" style="gap:8px"><select name="beats" style="flex:1">${Array.from({ length: 16 }, (_, i) => i + 1).map((n) => `<option value="${n}"${n === (section?.timeSignatureBeats ?? piece.timeSignatureBeats) ? " selected" : ""}>${n}</option>`).join("")}</select><span class="faint">/</span><select name="noteValue" style="flex:1">${[2, 4, 8, 16].map((n) => `<option value="${n}"${n === (section?.timeSignatureNoteValue ?? piece.timeSignatureNoteValue) ? " selected" : ""}>${n}</option>`).join("")}</select></div></div>
            <label class="field full"><span>Section notes</span><textarea name="sectionNotes" placeholder="Bowings, fingerings, character…">${h(section?.sectionNotes ?? "")}</textarea></label>
            <label class="field full"><span>Next session goal</span><input name="nextSessionGoal" value="${h(section?.nextSessionGoal ?? "")}"></label>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn primary">${editing ? "Save movement" : "Add movement"}</button>
        </div>
      </form>
    `);
    dialog.querySelector('[name="name"]')?.focus();
  }

  App.forms.sectionForm = (form) => {
    const data = new FormData(form);
    const id = data.get("id") ? Number(data.get("id")) : null;
    const pieceId = Number(data.get("pieceId"));
    if (id) {
      const existing = store.getSection(id);
      if (!existing) return;
      store.updateSection({
        ...existing,
        name: String(data.get("name") || "").trim() || "Movement",
        bestBpm: OU.clamp(Number(data.get("bestBpm")) || existing.bestBpm, 20, 320),
        lastPracticedBpm: OU.clamp(Number(data.get("lastBpm")) || existing.lastPracticedBpm, 20, 320),
        targetBpm: OU.clamp(Number(data.get("targetBpm")) || existing.targetBpm, 20, 320),
        timeSignatureBeats: OU.clamp(Number(data.get("beats")) || 4, 1, 16),
        timeSignatureNoteValue: [2, 4, 8, 16].includes(Number(data.get("noteValue"))) ? Number(data.get("noteValue")) : 4,
        sectionNotes: String(data.get("sectionNotes") || "").trim(),
        nextSessionGoal: String(data.get("nextSessionGoal") || "").trim(),
      });
      App.closeDialog();
      App.render();
      App.toast("Movement updated.");
    } else {
      store.addSection(pieceId, {
        name: data.get("name"),
        initialBpm: data.get("lastBpm") || data.get("bestBpm"),
        targetBpm: data.get("targetBpm"),
        timeSignatureBeats: data.get("beats"),
        timeSignatureNoteValue: data.get("noteValue"),
        sectionNotes: data.get("sectionNotes"),
        nextSessionGoal: data.get("nextSessionGoal"),
      });
      App.closeDialog();
      App.render();
      App.toast("Movement added.");
    }
  };

  function openSessionEditDialog(sessionId) {
    const session = store.sessions.find((item) => item.id === Number(sessionId));
    if (!session) return;
    const dialog = App.mountDialog(`
      ${App.dialogHead("Edit session notes", `${session.pieceTitle} · ${App.frameTimestamp(session.timestampEpochMillis)}`)}
      <form id="sessionEditForm">
        <div class="dialog-body">
          <input type="hidden" name="id" value="${session.id}">
          <div class="form-grid">
            <label class="field"><span>Practiced BPM</span><input type="number" name="bpm" min="20" max="320" value="${session.practicedBpm}"></label>
            <label class="field"><span>Focus tags (comma separated)</span><input name="tags" value="${h(session.focusTags)}"></label>
            <label class="field full"><span>Measures / passages</span><input name="measures" value="${h(session.measuresPracticed)}"></label>
            <label class="field full"><span>Session notes</span><textarea name="notes">${h(session.sessionNotes)}</textarea></label>
            <label class="field full"><span>Next session goal</span><input name="goal" value="${h(session.nextSessionGoal)}"></label>
          </div>
        </div>
        <div class="dialog-foot">
          <button type="button" class="btn ghost" data-action="close-dialog">Cancel</button>
          <button type="submit" class="btn primary">Save notes</button>
        </div>
      </form>
    `);
    dialog.querySelector('[name="notes"]')?.focus();
  }

  App.forms.sessionEditForm = (form) => {
    const data = new FormData(form);
    store.updateSession(Number(data.get("id")), {
      practicedBpm: Number(data.get("bpm")),
      focusTags: String(data.get("tags") || ""),
      measuresPracticed: String(data.get("measures") || ""),
      sessionNotes: String(data.get("notes") || ""),
      nextSessionGoal: String(data.get("goal") || ""),
    });
    App.closeDialog();
    App.render();
    App.toast("Session notes updated.");
  };

  App.views.repertoire = repertoireView;
  App.views.journal = journalView;
})();
