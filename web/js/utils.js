/*
 * Ostinato Web — shared helpers.
 * Offline-first practice log that runs entirely in the browser.
 * No build step and no network: every helper is plain browser JavaScript.
 */

const OU = (() => {
  const CATEGORIES = {
    REPERTOIRE: { label: "Repertoire Piece", short: "Repertoire" },
    ETUDE: { label: "Etude / Study", short: "Etude" },
    TECHNIQUE: { label: "Warmup / Scale / Technique", short: "Technique" },
  };

  const STATUSES = {
    LEARNING: { label: "Learning" },
    POLISHING: { label: "Polishing" },
    MASTERED: { label: "Mastered" },
  };

  const SUBDIVISIONS = {
    QUARTER: { label: "Quarter Notes", short: "1x", subdivisions: 1 },
    EIGHTH: { label: "Eighth Notes", short: "2x", subdivisions: 2 },
    TRIPLET: { label: "Triplets", short: "3x", subdivisions: 3 },
    SIXTEENTH: { label: "Sixteenth Notes", short: "4x", subdivisions: 4 },
    SWING_EIGHTH: { label: "Swing Eighths", short: "Swing", subdivisions: 2 },
  };

  const ACCENT_LEVELS = ["ACCENT", "NORMAL", "MUTE"];

  const DEFAULT_INSTRUMENTS = [
    "Piano", "Violin", "Guitar", "Cello", "Voice",
    "Flute", "Saxophone", "Clarinet", "Drums", "Trumpet",
  ];

  const BUILT_IN_FOCUS_TAGS = [
    "Technique", "Dynamics", "Sight-Reading", "Intonation",
    "Rhythm", "Articulation", "Memorization", "Slow Practice", "Phrasing",
  ];

  const QUICK_NOTE_TEMPLATES = [
    "Isolated difficult measures at slow tempo",
    "Practiced with metronome on beats 2 & 4",
    "Focused on relaxed posture & tone projection",
    "Clean run-through without stopping",
  ];

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  const escapeAttr = (value) => escapeHtml(value);

  function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return h > 0
      ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function formatMinutes(minutes) {
    const total = Math.max(0, Math.round(Number(minutes) || 0));
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }

  const dateKey = (epochMs) => {
    const d = new Date(epochMs);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const timeKey = (epochMs) => {
    const d = new Date(epochMs);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  function formatDate(epochMs, opts = { month: "short", day: "numeric", year: "numeric" }) {
    return new Intl.DateTimeFormat("en-US", opts).format(new Date(epochMs));
  }

  function formatDateTime(epochMs) {
    return `${formatDate(epochMs, { weekday: "short", month: "short", day: "numeric" })} · ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(epochMs))}`;
  }

  function formatMonthYear(epochMs) {
    return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(epochMs));
  }

  function formatWeekdayShort(epochMs) {
    return new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(new Date(epochMs));
  }

  function shortDate(epochMs) {
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(epochMs));
  }

  function relativeDay(epochMs) {
    const diff = startOfDay(Date.now()) - startOfDay(epochMs);
    const days = Math.round(diff / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    if (days < 30) return `${Math.floor(days / 7)} week${days < 14 ? "" : "s"} ago`;
    return formatDate(epochMs);
  }

  function startOfDay(epochMs) {
    const d = new Date(epochMs);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function startOfWeekMonday(epochMs) {
    const d = new Date(epochMs);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay();
    const offset = day === 0 ? 6 : day - 1;
    d.setDate(d.getDate() - offset);
    return d.getTime();
  }

  function addDays(epochMs, days) {
    const d = new Date(epochMs);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  const addWeeks = (epochMs, weeks) => addDays(epochMs, weeks * 7);

  const dayLabelShort = (epochMs) => new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(new Date(epochMs));

  function localDateTimeInputValue(epochMs) {
    const d = new Date(epochMs);
    const pad = (v) => String(v).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function parseCsvTags(raw) {
    if (!raw) return [];
    return String(raw).split(",").map((s) => s.trim()).filter(Boolean);
  }

  const tagsToString = (tags) => (tags || []).map((t) => t.trim()).filter(Boolean).join(",");

  function escapeCsv(value) {
    const normalized = String(value ?? "").replaceAll("\r\n", " ").replaceAll("\n", " ");
    return /[",]/.test(normalized) ? `"${normalized.replaceAll('"', '""')}"` : normalized;
  }

  function downloadText(filename, content, mime = "text/plain") {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function fileStamp() {
    const d = new Date();
    const pad = (v) => String(v).padStart(2, "0");
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  }

  function readFileText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Unable to read file"));
      reader.readAsText(file, "utf-8");
    });
  }

  function defaultBeatPattern(beatsPerMeasure) {
    const beats = clamp(Number(beatsPerMeasure) || 4, 1, 16);
    return Array.from({ length: beats }, (_, idx) => {
      if (idx === 0) return "ACCENT";
      if (beats === 6 && idx === 3) return "ACCENT";
      if (beats === 9 && (idx === 3 || idx === 6)) return "ACCENT";
      if (beats === 12 && (idx === 3 || idx === 6 || idx === 9)) return "ACCENT";
      return "NORMAL";
    });
  }

  function normalizePattern(pattern, beatsPerMeasure) {
    const beats = clamp(Number(beatsPerMeasure) || 4, 1, 16);
    const source = Array.isArray(pattern) ? pattern : [];
    return Array.from({ length: beats }, (_, idx) =>
      ACCENT_LEVELS.includes(source[idx]) ? source[idx] : idx === 0 ? "ACCENT" : "NORMAL"
    );
  }

  function cycleAccent(level) {
    if (level === "ACCENT") return "NORMAL";
    if (level === "NORMAL") return "MUTE";
    return "ACCENT";
  }

  function tempoMarkingForBpm(bpm) {
    if (bpm < 40) return "Grave";
    if (bpm < 60) return "Largo / Lento";
    if (bpm < 66) return "Larghetto";
    if (bpm < 76) return "Adagio";
    if (bpm < 108) return "Andante";
    if (bpm < 120) return "Moderato";
    if (bpm < 156) return "Allegro";
    if (bpm < 176) return "Vivace";
    if (bpm < 200) return "Presto";
    return "Prestissimo";
  }

  function masteryProgress(bestBpm, targetBpm) {
    if (!targetBpm || targetBpm <= 0) return 0;
    return clamp(bestBpm / targetBpm, 0, 1);
  }

  const statusOf = (piece) => (STATUSES[piece.status] ? piece.status : "LEARNING");
  const categoryOf = (item) => (CATEGORIES[item.category] ? item.category : "REPERTOIRE");

  return {
    CATEGORIES, STATUSES, SUBDIVISIONS, ACCENT_LEVELS,
    DEFAULT_INSTRUMENTS, BUILT_IN_FOCUS_TAGS, QUICK_NOTE_TEMPLATES,
    clamp, escapeHtml, escapeAttr, formatClock, formatMinutes,
    dateKey, timeKey, formatDate, formatDateTime, formatMonthYear,
    formatWeekdayShort, shortDate, relativeDay, startOfDay,
    startOfWeekMonday, addDays, addWeeks, dayLabelShort,
    localDateTimeInputValue, parseCsvTags, tagsToString, escapeCsv,
    downloadText, fileStamp, readFileText, defaultBeatPattern,
    normalizePattern, cycleAccent, tempoMarkingForBpm, masteryProgress,
    statusOf, categoryOf,
  };
})();

window.OU = OU;
