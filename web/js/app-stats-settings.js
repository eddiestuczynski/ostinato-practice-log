/*
 * Ostinato Web — analytics, settings and data exchange.
 */
(function () {
  const OU = window.OU;
  const store = window.OstinatoStore;
  const Analytics = window.OstinatoAnalytics;
  const App = window.App;
  const ui = App.ui;
  const h = App.h;
  const { statusClass, statusLabel } = App;

  // -------------------------------------------------------------------- stats

  function statsView() {
    const sessions = store.filteredSessions();
    const piecesWithSections = store.filteredPiecesWithSections();
    const pieces = piecesWithSections.map(({ piece }) => piece);
    const goal = store.prefs.weeklyGoalMinutes;
    const weekMinutes = Analytics.weekMinutes(sessions);
    const streak = Analytics.streak(sessions, goal);
    const weekPct = Math.min(100, Math.round((weekMinutes / Math.max(1, goal)) * 100));
    const last7 = Analytics.last7Days(sessions);
    const maxDay = Math.max(60, goal, ...last7.map((day) => day.minutesPracticed));
    const month = ui.statsMonth;
    const heat = Analytics.heatmap(sessions, month.getFullYear(), month.getMonth());
    const breakdown = Analytics.breakdown(sessions);
    const rusty = Analytics.rustyPieces(pieces, Date.now(), 5);

    if (!ui.statsPieceId || !pieces.some((piece) => piece.id === ui.statsPieceId)) {
      ui.statsPieceId = pieces[0]?.id ?? null;
    }
    const chartPiece = pieces.find((piece) => piece.id === ui.statsPieceId) || null;

    return `
      <div class="page-head">
        <div>
          <h1 class="page-title">Practice Analytics</h1>
          <p class="page-sub">Honest trends, not vanity metrics · ${h(store.prefs.globalInstrumentFilter === "All" ? "all instruments" : store.prefs.globalInstrumentFilter)}</p>
        </div>
        <div class="page-actions">
          <button class="btn" data-action="open-settings">⤓ Export reports</button>
        </div>
      </div>

      <div class="stats-grid">
        <section class="card pad span-4">
          <div class="card-header">
            <div><p class="card-kicker">This week</p><h3 class="card-title">Consistency</h3></div>
            <span class="pill brass">🔥 ${streak} week${streak === 1 ? "" : "s"}</span>
          </div>
          <div class="goal-ring">
            <div class="ring" style="--pct:${weekPct}">
              <div class="ring-inner"><div class="big">${weekPct}%</div><div class="small">of goal</div></div>
            </div>
            <div style="min-width:0">
              <div style="font-size:24px;font-weight:740;letter-spacing:-.03em">${OU.formatMinutes(weekMinutes)}</div>
              <div class="small muted">of ${OU.formatMinutes(goal)} weekly goal</div>
              <div class="tiny faint" style="margin-top:6px">${streak > 0 ? `${streak} consecutive week${streak === 1 ? "" : "s"} at goal.` : "A completed week at goal starts your streak."}</div>
            </div>
          </div>
          <label class="field" style="margin-top:16px">
            <span>Weekly goal (minutes)</span>
            <input type="number" min="15" max="2400" step="15" value="${goal}" data-action="weekly-goal">
          </label>
        </section>

        <section class="card pad span-8">
          <div class="card-header">
            <div><p class="card-kicker">Last 7 days</p><h3 class="card-title">Daily rhythm</h3></div>
            <span class="pill">${OU.formatMinutes(last7.reduce((sum, day) => sum + day.minutesPracticed, 0))}</span>
          </div>
          <div class="bars">
            ${last7.map((day) => {
              const height = Math.max(1, Math.round((day.minutesPracticed / maxDay) * 100));
              return `
                <div class="bar-col${day.isToday ? " today" : ""}" title="${h(day.dateKey)} · ${day.minutesPracticed} min">
                  <div class="bar-value">${day.minutesPracticed || ""}</div>
                  <div class="bar-track"><div class="bar-fill" style="height:${height}%"></div></div>
                  <div class="bar-label">${h(day.dayLabel)}</div>
                </div>
              `;
            }).join("")}
          </div>
        </section>

        <section class="card pad span-7">
          <div class="card-header">
            <div><p class="card-kicker">Calendar</p><h3 class="card-title">${h(OU.formatMonthYear(month.getTime()))}</h3></div>
            <div class="row" style="gap:4px">
              <button class="btn sm icon-only" data-action="month-delta" data-delta="-1" aria-label="Previous month">‹</button>
              <button class="btn sm" data-action="month-today">Today</button>
              <button class="btn sm icon-only" data-action="month-delta" data-delta="1" aria-label="Next month">›</button>
            </div>
          </div>
          <div class="row" style="justify-content:flex-end;margin-bottom:6px">
            <div class="heat-legend"><span>Less</span><i style="background:var(--surface-2)"></i><i style="background:color-mix(in srgb,var(--primary) 18%,var(--surface-2))"></i><i style="background:color-mix(in srgb,var(--primary) 36%,var(--surface-2))"></i><i style="background:color-mix(in srgb,var(--primary) 58%,var(--surface-2))"></i><i style="background:var(--primary)"></i><span>More</span></div>
          </div>
          <div class="heatmap">
            ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<div class="tiny faint" style="text-align:center;font-size:9px">${day}</div>`).join("")}
            ${heat.map((cell) => `
              <div class="heat-cell${cell.isCurrentMonth ? "" : " out"}${cell.isToday ? " today" : ""} ${heatLevel(cell.totalMinutes)}" title="${h(cell.dateKey)} · ${cell.totalMinutes} min · ${cell.sessionCount} session${cell.sessionCount === 1 ? "" : "s"}">${cell.dayOfMonth}</div>
            `).join("")}
          </div>
        </section>

        <section class="card pad span-5">
          <div class="card-header">
            <div><p class="card-kicker">Where the time went</p><h3 class="card-title">Breakdown</h3></div>
          </div>
          ${breakdownBlock("By category", breakdown.byCategory)}
          <hr class="divider">
          ${breakdownBlock("By instrument", breakdown.byInstrument, "brass")}
          <hr class="divider">
          ${breakdownBlock("Top pieces", breakdown.topPieces, "sage")}
        </section>

        <section class="card pad span-7">
          <div class="card-header">
            <div><p class="card-kicker">Tempo journey</p><h3 class="card-title">BPM progression</h3></div>
            <select data-action="stats-piece" style="width:auto;max-width:240px">
              ${pieces.length ? pieces.map((piece) => `<option value="${piece.id}"${piece.id === ui.statsPieceId ? " selected" : ""}>${h(piece.title)}</option>`).join("") : `<option value="">No pieces yet</option>`}
            </select>
          </div>
          ${chartPiece ? bpmChart(chartPiece, sessions) : `<div class="empty" style="padding:30px">Add a piece to see its tempo curve.</div>`}
        </section>

        <section class="card pad span-5">
          <div class="card-header">
            <div><p class="card-kicker">Needs attention</p><h3 class="card-title">Rusty repertoire</h3></div>
            <span class="pill brass">${rusty.length}</span>
          </div>
          ${rusty.length === 0 ? `<div class="small faint" style="padding:10px 0">Everything active has been touched in the last 5 days. Beautifully maintained.</div>` : rusty.map(({ piece, daysSincePracticed }) => `
            <div class="rusty-row">
              <span class="rusty-dot"></span>
              <div style="min-width:0;flex:1">
                <div class="title">${h(piece.title)}</div>
                <div class="meta">${daysSincePracticed == null ? "Never practiced yet" : `${daysSincePracticed} days since last practice`} · ${statusLabel(piece.status)}</div>
              </div>
              <button class="btn sm secondary" data-action="practice-piece" data-id="${piece.id}">Practice</button>
            </div>
          `).join("")}
        </section>

        <section class="card pad span-12">
          <div class="card-header">
            <div><p class="card-kicker">Repertoire health</p><h3 class="card-title">Mastery at a glance</h3></div>
            <span class="pill">${pieces.length} active piece${pieces.length === 1 ? "" : "s"}</span>
          </div>
          ${pieces.length === 0 ? `<div class="small faint">No pieces yet.</div>` : `
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px">
              ${pieces.map((piece) => {
                const pct = Math.round(OU.masteryProgress(piece.bestBpm, piece.targetBpm) * 100);
                return `
                  <div class="stat-tile">
                    <div class="row between"><span class="label" style="text-transform:none;letter-spacing:0;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:70%">${h(piece.title)}</span><span class="pill ${statusClass(piece.status)}">${h(statusLabel(piece.status))}</span></div>
                    <div class="value num" style="font-size:20px">${piece.bestBpm}<span class="faint" style="font-size:12px"> / ${piece.targetBpm} BPM</span></div>
                    <div class="progress-track" style="margin-top:8px"><div class="progress-fill${piece.status === "MASTERED" ? " sage" : piece.status === "POLISHING" ? " brass" : ""}" style="width:${pct}%"></div></div>
                    <div class="sub">${pct}% of target · ${OU.formatMinutes(piece.totalMinutesPracticed)} total</div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </section>
      </div>
    `;
  }

  function heatLevel(minutes) {
    if (!minutes) return "";
    if (minutes < 16) return "l1";
    if (minutes < 31) return "l2";
    if (minutes < 61) return "l3";
    return "l4";
  }

  function breakdownBlock(title, rows, tone = "") {
    if (!rows.length || rows.every((row) => row.minutes === 0)) {
      return `<div><div class="tiny faint" style="margin-bottom:6px">${h(title)}</div><div class="small faint">No data yet.</div></div>`;
    }
    return `
      <div><div class="tiny faint" style="margin-bottom:8px">${h(title)}</div>
        <div class="breakdown">
          ${rows.map((row) => `
            <div class="breakdown-row">
              <div class="breakdown-head"><strong>${h(row.label)}</strong><span class="faint num">${OU.formatMinutes(row.minutes)} · ${Math.round(row.fraction * 100)}%</span></div>
              <div class="breakdown-bar ${tone}"><span style="width:${Math.max(1, row.fraction * 100)}%"></span></div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function bpmChart(piece, sessions) {
    const points = Analytics.bpmProgression(piece.id, null, sessions);
    if (points.length < 2) {
      return `
        <div class="empty" style="padding:36px 20px">
          <div class="empty-icon">↗</div>
          <div class="small muted">Log at least two sessions on this piece to draw its tempo curve.</div>
        </div>
      `;
    }
    const width = 640;
    const height = 210;
    const pad = { left: 38, right: 16, top: 16, bottom: 30 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const values = points.map((point) => point.bpm).concat(piece.targetBpm);
    const min = Math.floor((Math.min(...values) - 5) / 10) * 10;
    const max = Math.ceil((Math.max(...values) + 5) / 10) * 10;
    const range = Math.max(10, max - min);
    const xFor = (index) => pad.left + (points.length === 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
    const yFor = (bpm) => pad.top + innerH - ((bpm - min) / range) * innerH;
    const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${xFor(index).toFixed(1)},${yFor(point.bpm).toFixed(1)}`).join(" ");
    const area = `${line} L${xFor(points.length - 1).toFixed(1)},${(pad.top + innerH).toFixed(1)} L${xFor(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} Z`;
    const grid = [0, 0.25, 0.5, 0.75, 1].map((fraction) => {
      const value = Math.round(min + range * fraction);
      const y = pad.top + innerH - fraction * innerH;
      return `<line class="grid" x1="${pad.left}" x2="${width - pad.right}" y1="${y}" y2="${y}"></line><text class="axis" x="${pad.left - 7}" y="${y + 3}" text-anchor="end">${value}</text>`;
    }).join("");
    const targetY = yFor(piece.targetBpm);
    const dots = points.map((point, index) => `
      <circle class="dot" cx="${xFor(index).toFixed(1)}" cy="${yFor(point.bpm).toFixed(1)}" r="4">
        <title>${h(point.dateLabel)} · ${point.bpm} BPM${point.measures ? ` · ${h(point.measures)}` : ""}</title>
      </circle>
    `).join("");
    return `
      <div class="chart-wrap">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="BPM progression for ${h(piece.title)}">
          ${grid}
          <line x1="${pad.left}" x2="${width - pad.right}" y1="${targetY}" y2="${targetY}" stroke="var(--secondary)" stroke-width="1.5" stroke-dasharray="5 5" opacity=".8"></line>
          <text class="axis" x="${width - pad.right}" y="${targetY - 5}" text-anchor="end" style="fill:var(--secondary)">target ${piece.targetBpm}</text>
          <path class="area" d="${area}"></path>
          <path class="line" d="${line}"></path>
          ${dots}
          <text class="axis" x="${pad.left}" y="${height - 8}" text-anchor="start">${h(points[0].dateLabel)}</text>
          <text class="axis" x="${width - pad.right}" y="${height - 8}" text-anchor="end">${h(points[points.length - 1].dateLabel)}</text>
        </svg>
      </div>
    `;
  }

  // ------------------------------------------------------------------- actions

  Object.assign(App.actions, {
    "month-delta"(el) {
      const delta = Number(el.dataset.delta) || 0;
      ui.statsMonth = new Date(ui.statsMonth.getFullYear(), ui.statsMonth.getMonth() + delta, 1);
      App.render();
    },

    "month-today"() {
      const now = new Date();
      ui.statsMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      App.render();
    },
  });

  Object.assign(App.changes, {
    "weekly-goal"(el) {
      const value = OU.clamp(Number(el.value) || 180, 15, 2400);
      store.setPref("weeklyGoalMinutes", value);
      App.render();
    },

    "stats-piece"(el) {
      ui.statsPieceId = Number(el.value) || null;
      App.render();
    },
  });

  // ------------------------------------------------------------------ settings

  function settingsDialog() {
    const prefs = store.prefs;
    const themeOptions = [
      { id: "DAY", name: "Day", sub: "Sheet music paper", swatch: "linear-gradient(135deg,#FDFBF6 50%,#8C3B2B 50%)" },
      { id: "NIGHT_STAGE", name: "Night", sub: "Stage amber", swatch: "linear-gradient(135deg,#101318 50%,#F4B860 50%)" },
      { id: "NIGHT_OLED", name: "OLED", sub: "Piano pit black", swatch: "linear-gradient(135deg,#000 50%,#FFC46B 50%)" },
      { id: "SYSTEM", name: "System", sub: "Follow device", swatch: "linear-gradient(135deg,#FDFBF6 34%,#101318 34% 66%,#8C3B2B 66%)" },
    ];
    return `
      ${App.dialogHead("Settings & data", "Everything is stored locally in this browser. Export a JSON backup to move between devices.")}
      <div class="dialog-body">
        <div class="section-label">Visual mode</div>
        <div class="settings-grid" id="themeGrid">
          ${themeOptions.map((option) => `
            <button type="button" class="theme-option${prefs.themeMode === option.id ? " on" : ""}" data-action="set-theme" data-mode="${option.id}">
              <span class="theme-swatch" style="background:${option.swatch}"></span>
              <span><span class="name">${option.name}</span><span class="sub">${option.sub}</span></span>
            </button>
          `).join("")}
        </div>

        <div class="section-label">Dark palette</div>
        <div class="settings-grid" id="variantGrid">
          <button type="button" class="theme-option${prefs.darkVariant === "STAGE_AMBER" ? " on" : ""}" data-action="set-variant" data-variant="STAGE_AMBER">
            <span class="theme-swatch" style="background:#191E26"></span>
            <span><span class="name">Stage Amber</span><span class="sub">Warm slate & amber</span></span>
          </button>
          <button type="button" class="theme-option${prefs.darkVariant === "OLED_BLACK" ? " on" : ""}" data-action="set-variant" data-variant="OLED_BLACK">
            <span class="theme-swatch" style="background:#000"></span>
            <span><span class="name">OLED Pit</span><span class="sub">True black, zero bleed</span></span>
          </button>
        </div>

        <div class="section-label">Comfort</div>
        <div class="setting-row">
          <div><div class="name">Calm accents</div><div class="sub">Reduce secondary colours and keep one accent per theme.</div></div>
          <label class="switch"><input type="checkbox" data-action="pref-toggle" data-key="reducedAccents"${prefs.reducedAccents ? " checked" : ""}><span></span></label>
        </div>
        <div class="setting-row">
          <div><div class="name">Keep screen awake</div><div class="sub">Request a wake lock while the practice studio is open (supported browsers).</div></div>
          <label class="switch"><input type="checkbox" data-action="pref-toggle" data-key="keepScreenAwake"${prefs.keepScreenAwake ? " checked" : ""}><span></span></label>
        </div>

        <div class="section-label">Default instrument filter</div>
        <label class="field">
          <span>Show this instrument across Studio, Journal and Stats</span>
          <select data-action="settings-filter" id="globalInstrumentSelect">
            ${["All", ...store.allInstruments()].map((name) => `<option value="${h(name)}"${name === prefs.globalInstrumentFilter ? " selected" : ""}>${name === "All" ? "All instruments" : h(name)}</option>`).join("")}
          </select>
        </label>

        <div class="section-label">Custom instruments</div>
        <div id="customInstrumentList">${customInstrumentListHTML()}</div>
        <form id="instrumentAddForm" class="row" style="margin-top:8px">
          <input name="value" class="grow" placeholder="Add an instrument, e.g. Harp" maxlength="40">
          <button class="btn sm" type="submit">Add</button>
        </form>

        <div class="section-label">Custom focus tags</div>
        <div id="customTagList">${customTagListHTML()}</div>
        <form id="tagAddForm" class="row" style="margin-top:8px">
          <input name="value" class="grow" placeholder="Add a focus tag, e.g. Vibrato" maxlength="40">
          <button class="btn sm" type="submit">Add</button>
        </form>

        <div class="section-label">Reports & data</div>
        <div class="data-actions">
          <button class="btn" data-action="export-report" data-days="7">⤓ Teacher report · 7 days</button>
          <button class="btn" data-action="export-report" data-days="30">⤓ Teacher report · 30 days</button>
          <button class="btn" data-action="export-csv">⤓ Sessions CSV</button>
          <button class="btn" data-action="export-backup">⤓ Full JSON backup</button>
          <button class="btn" data-action="import-backup">⤒ Import JSON backup</button>
          <button class="btn" data-action="reload-demo">↻ Reload demo library</button>
          <button class="btn danger" data-action="clear-data">🗑 Clear all data</button>
        </div>
        <input type="file" id="importBackupInput" accept=".json,application/json" hidden>
        <div class="status-note" id="settingsStatus">Backups are interchangeable with the Android and desktop versions (schema v2).</div>
      </div>
      <div class="dialog-foot">
        <button type="button" class="btn" data-action="close-dialog">Done</button>
      </div>
    `;
  }

  function customInstrumentListHTML() {
    const list = store.prefs.customInstruments;
    if (!list.length) return `<div class="small faint">No custom instruments yet. Built-ins: ${OU.DEFAULT_INSTRUMENTS.join(", ")}.</div>`;
    return `<div class="chip-row">${list.map((name) => `<span class="chip on">${h(name)}<button class="x" data-action="remove-instrument" data-value="${h(name)}" aria-label="Remove ${h(name)}" style="border:0;background:none;padding:0;color:inherit;font-size:14px">✕</button></span>`).join("")}</div>`;
  }

  function customTagListHTML() {
    const list = store.prefs.customFocusTags;
    if (!list.length) return `<div class="small faint">No custom focus tags yet.</div>`;
    return `<div class="chip-row">${list.map((name) => `<span class="chip on">${h(name)}<button class="x" data-action="remove-tag" data-value="${h(name)}" aria-label="Remove ${h(name)}" style="border:0;background:none;padding:0;color:inherit;font-size:14px">✕</button></span>`).join("")}</div>`;
  }

  function setSettingsStatus(message) {
    const el = document.getElementById("settingsStatus");
    if (el) el.textContent = message;
  }

  async function applyWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      if (store.prefs.keepScreenAwake) {
        App.wakeLock = await navigator.wakeLock.request("screen");
      } else if (App.wakeLock) {
        await App.wakeLock.release();
        App.wakeLock = null;
      }
    } catch { /* wake lock is best-effort */ }
  }

  App.openSettings = function openSettings() {
    App.mountDialog(settingsDialog(), {
      wide: true,
      onReady(dialog) {
        const input = dialog.querySelector("#importBackupInput");
        input?.addEventListener("change", async () => {
          const file = input.files?.[0];
          if (!file) return;
          try {
            const text = await OU.readFileText(file);
            const payload = store.restoreBackup(text);
            App.closeDialog();
            App.render(true);
            App.toast(`Restored ${payload.pieces.length} pieces and ${payload.sessions.length} sessions.`);
          } catch (error) {
            setSettingsStatus(`Could not restore backup: ${error.message || error}`);
          } finally {
            input.value = "";
          }
        });
      },
    });
    applyWakeLock();
  };

  Object.assign(App.actions, {
    "set-theme"(el) {
      const mode = el.dataset.mode;
      store.setThemeMode(mode);
      App.applyTheme();
      document.querySelectorAll("#themeGrid .theme-option").forEach((option) => {
        option.classList.toggle("on", option.dataset.mode === mode);
      });
      App.render();
    },

    "set-variant"(el) {
      const variant = el.dataset.variant;
      store.setDarkVariant(variant);
      App.applyTheme();
      document.querySelectorAll("#variantGrid .theme-option").forEach((option) => {
        option.classList.toggle("on", option.dataset.variant === variant);
      });
      App.render();
    },

    "remove-instrument"(el) {
      store.removeCustomInstrument(el.dataset.value);
      const list = document.getElementById("customInstrumentList");
      if (list) list.innerHTML = customInstrumentListHTML();
      const select = document.getElementById("globalInstrumentSelect");
      if (select) {
        select.innerHTML = ["All", ...store.allInstruments()].map((name) => `<option value="${h(name)}"${name === store.prefs.globalInstrumentFilter ? " selected" : ""}>${name === "All" ? "All instruments" : h(name)}</option>`).join("");
      }
      App.render();
    },

    "remove-tag"(el) {
      store.removeCustomFocusTag(el.dataset.value);
      const list = document.getElementById("customTagList");
      if (list) list.innerHTML = customTagListHTML();
      App.render();
    },

    "export-report"(el) {
      const days = Number(el.dataset.days) || 7;
      const markdown = store.teacherReport(days);
      OU.downloadText(`ostinato_practice_report_${days}days_${OU.fileStamp()}.md`, markdown, "text/markdown");
      setSettingsStatus(`Teacher report (${days} days) downloaded.`);
    },

    "export-csv"() {
      OU.downloadText(`ostinato_practice_sessions_${OU.fileStamp()}.csv`, store.sessionsCsv(), "text/csv");
      setSettingsStatus("Practice sessions CSV downloaded.");
    },

    "export-backup"() {
      OU.downloadText(`ostinato_practice_backup_${OU.fileStamp()}.json`, store.serializeBackup(), "application/json");
      setSettingsStatus("Full JSON backup downloaded.");
    },

    "import-backup"() {
      document.getElementById("importBackupInput")?.click();
    },

    "reload-demo"() {
      if (!window.confirm("Replace all current data with the musician demo library? Export a backup first if you want to keep your work.")) return;
      store.reloadDemoData();
      App.closeDialog();
      App.render(true);
      App.toast("Demo repertoire, routines and history reloaded.");
    },

    "clear-data"() {
      if (!window.confirm("Clear every piece, session, routine and preference? This cannot be undone.")) return;
      store.clearAllData();
      App.closeDialog();
      App.render(true);
      App.toast("All data cleared. The studio is ready for a fresh start.");
    },
  });

  Object.assign(App.changes, {
    "settings-filter"(el) {
      store.setPref("globalInstrumentFilter", el.value);
      App.render();
    },

    "pref-toggle"(el) {
      store.setPref(el.dataset.key, el.checked);
      App.applyTheme();
      App.render();
      if (el.dataset.key === "keepScreenAwake") applyWakeLock();
    },
  });

  Object.assign(App.forms, {
    instrumentAddForm(form) {
      const data = new FormData(form);
      store.addCustomInstrument(data.get("value"));
      const list = document.getElementById("customInstrumentList");
      if (list) list.innerHTML = customInstrumentListHTML();
      form.reset();
      const select = document.getElementById("globalInstrumentSelect");
      if (select) {
        select.innerHTML = ["All", ...store.allInstruments()].map((name) => `<option value="${h(name)}"${name === store.prefs.globalInstrumentFilter ? " selected" : ""}>${name === "All" ? "All instruments" : h(name)}</option>`).join("");
      }
      App.render();
    },

    tagAddForm(form) {
      const data = new FormData(form);
      store.addCustomFocusTag(data.get("value"));
      const list = document.getElementById("customTagList");
      if (list) list.innerHTML = customTagListHTML();
      form.reset();
      App.render();
    },
  });

  App.views.stats = statsView;
})();
