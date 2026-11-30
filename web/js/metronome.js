/*
 * Ostinato Web — Web Audio metronome.
 * A look-ahead scheduler keeps clicks sample-accurate while the UI only
 * receives lightweight beat notifications.
 */
(function () {
  class Metronome {
    constructor() {
      this.ctx = null;
      this.timer = null;
      this.nextNoteTime = 0;
      this.beatIndex = 0;
      this.subIndex = 0;
      this.playing = false;
      this.config = {
        bpm: 92,
        beatsPerMeasure: 4,
        beatPattern: ["ACCENT", "NORMAL", "NORMAL", "NORMAL"],
        subdivisionMode: "QUARTER",
        isMuted: false,
      };
      this.listeners = new Set();
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(event) {
      this.listeners.forEach((fn) => {
        try { fn(event); } catch (error) { console.warn(error); }
      });
    }

    configure(patch) {
      Object.assign(this.config, patch);
      this.config.bpm = Math.min(300, Math.max(20, Number(this.config.bpm) || 92));
      this.config.beatsPerMeasure = Math.min(16, Math.max(1, Number(this.config.beatsPerMeasure) || 4));
      if (!Array.isArray(this.config.beatPattern)) this.config.beatPattern = ["ACCENT", "NORMAL", "NORMAL", "NORMAL"];
    }

    ensureContext() {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    subdivisionOffsets() {
      const mode = this.config.subdivisionMode;
      if (mode === "SWING_EIGHTH") return [0, 0.66];
      if (mode === "EIGHTH") return [0, 0.5];
      if (mode === "TRIPLET") return [0, 1 / 3, 2 / 3];
      if (mode === "SIXTEENTH") return [0, 0.25, 0.5, 0.75];
      return [0];
    }

    start() {
      if (this.playing) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.playing = true;
      this.beatIndex = 0;
      this.subIndex = 0;
      this.nextNoteTime = ctx.currentTime + 0.06;
      this.emit({ type: "started" });
      this.timer = setInterval(() => this.scheduler(), 25);
      this.scheduler();
    }

    stop() {
      if (!this.playing) return;
      this.playing = false;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.beatIndex = 0;
      this.subIndex = 0;
      this.emit({ type: "stopped" });
    }

    toggle() {
      if (this.playing) this.stop(); else this.start();
    }

    scheduler() {
      if (!this.playing || !this.ctx) return;
      const secondsPerBeat = 60 / this.config.bpm;
      const lookAhead = 0.12;
      while (this.nextNoteTime < this.ctx.currentTime + lookAhead) {
        const offsets = this.subdivisionOffsets();
        const beat = this.beatIndex % this.config.beatsPerMeasure;
        const level = this.config.beatPattern[beat] || "NORMAL";
        const isDownbeat = this.subIndex === 0;
        const time = this.nextNoteTime;
        if (isDownbeat) {
          this.scheduleClick(time, level, beat === 0);
        } else if (this.config.subdivisionMode === "SIXTEENTH" || this.config.subdivisionMode === "TRIPLET" || this.config.subdivisionMode === "EIGHTH") {
          // Subdivisions are softer than the parent beat and follow its mute state.
          this.scheduleClick(time, level === "MUTE" ? "MUTE" : "SUBDIVISION", false);
        } else if (this.config.subdivisionMode === "SWING_EIGHTH") {
          this.scheduleClick(time, level === "MUTE" ? "MUTE" : "SUBDIVISION", false);
        }

        if (isDownbeat) {
          const delay = Math.max(0, (time - this.ctx.currentTime) * 1000);
          window.setTimeout(() => {
            if (!this.playing) return;
            this.emit({ type: "beat", beat: beat + 1, downbeat: beat === 0, pulse: performance.now() });
          }, delay);
        }

        this.subIndex += 1;
        if (this.subIndex >= offsets.length) {
          this.subIndex = 0;
          this.beatIndex = (this.beatIndex + 1) % Math.max(1, this.config.beatsPerMeasure);
          this.nextNoteTime += secondsPerBeat;
          if (this.config.beatPattern.length !== this.config.beatsPerMeasure) {
            this.config.beatPattern = Array.from({ length: this.config.beatsPerMeasure }, (_, i) =>
              this.config.beatPattern[i] || (i === 0 ? "ACCENT" : "NORMAL")
            );
          }
        } else {
          const fraction = offsets[this.subIndex] - offsets[this.subIndex - 1];
          this.nextNoteTime += secondsPerBeat * fraction;
        }
      }
    }

    scheduleClick(time, level, downbeat) {
      if (this.config.isMuted || level === "MUTE" || !this.ctx) return;
      const accent = level === "ACCENT" || downbeat;
      const subdivision = level === "SUBDIVISION";
      const frequency = accent ? 1600 : subdivision ? 760 : 1100;
      const peak = accent ? 0.6 : subdivision ? 0.16 : 0.32;
      const duration = accent ? 0.055 : subdivision ? 0.025 : 0.04;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(frequency, time);
      osc.frequency.exponentialRampToValueAtTime(Math.max(180, frequency * 0.55), time + duration);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(peak, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    }

    release() {
      this.stop();
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    }
  }

  window.OstinatoMetronome = new Metronome();
})();
