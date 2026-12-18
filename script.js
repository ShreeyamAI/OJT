(() => {
  "use strict";

  /* -------------------------------------------------------------------------
   * 1. Musical Note Definitions (2 Octaves + Top C: C3 to C5)
   * ---------------------------------------------------------------------- */
  const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  // Computer keyboard mapping: lower octave (C3-B3) on Z..M, upper (C4-C5) on Q..I
  const KEY_BINDINGS = [
    { midi: 48, code: "KeyZ", label: "Z" },
    { midi: 49, code: "KeyS", label: "S" },
    { midi: 50, code: "KeyX", label: "X" },
    { midi: 51, code: "KeyD", label: "D" },
    { midi: 52, code: "KeyC", label: "C" },
    { midi: 53, code: "KeyV", label: "V" },
    { midi: 54, code: "KeyG", label: "G" },
    { midi: 55, code: "KeyB", label: "B" },
    { midi: 56, code: "KeyH", label: "H" },
    { midi: 57, code: "KeyN", label: "N" },
    { midi: 58, code: "KeyJ", label: "J" },
    { midi: 59, code: "KeyM", label: "M" },
    { midi: 60, code: "KeyQ", label: "Q" },
    { midi: 61, code: "Digit2", label: "2" },
    { midi: 62, code: "KeyW", label: "W" },
    { midi: 63, code: "Digit3", label: "3" },
    { midi: 64, code: "KeyE", label: "E" },
    { midi: 65, code: "KeyR", label: "R" },
    { midi: 66, code: "Digit5", label: "5" },
    { midi: 67, code: "KeyT", label: "T" },
    { midi: 68, code: "Digit6", label: "6" },
    { midi: 69, code: "KeyY", label: "Y" },
    { midi: 70, code: "Digit7", label: "7" },
    { midi: 71, code: "KeyU", label: "U" },
    { midi: 72, code: "KeyI", label: "I" }
  ];

  let whiteKeyCounter = 0;
  const NOTES = KEY_BINDINGS.map((entry) => {
    const pitchClass = entry.midi % 12;
    const octave = Math.floor(entry.midi / 12) - 1;
    const name = NOTE_NAMES[pitchClass];
    const id = `${name}${octave}`;
    const isSharp = name.includes("#");
    const freq = 440 * Math.pow(2, (entry.midi - 69) / 12);

    const noteObj = {
      id,
      midi: entry.midi,
      freq,
      isSharp,
      code: entry.code,
      keyLabel: entry.label,
      whiteIndex: isSharp ? whiteKeyCounter : whiteKeyCounter++
    };

    return noteObj;
  });

  const NOTES_BY_ID = new Map(NOTES.map((n) => [n.id, n]));
  const NOTES_BY_CODE = new Map(NOTES.map((n) => [n.code, n]));

  /* -------------------------------------------------------------------------
   * 2. DOM References
   * ---------------------------------------------------------------------- */
  const dom = {
    audioEngineBtn: document.getElementById("audio-engine-btn"),
    audioEngineLabel: document.getElementById("audio-engine-label"),
    readoutWaveform: document.getElementById("readout-waveform"),
    readoutNotes: document.getElementById("readout-notes"),

    vizStateBadge: document.getElementById("viz-state-badge"),
    vizPauseBtn: document.getElementById("viz-pause-btn"),
    vizResetViewBtn: document.getElementById("viz-reset-view-btn"),
    vizModeBtns: Array.from(document.querySelectorAll("[data-viz-mode]")),
    vizSourceBtns: Array.from(document.querySelectorAll("[data-viz-source]")),
    scopeFrame: document.getElementById("scope-frame"),
    canvas: document.getElementById("visualizer-canvas"),
    canvas3d: document.getElementById("visualizer-3d-canvas"),
    scopeModeTag: document.getElementById("scope-mode-tag"),
    scopeLevelTag: document.getElementById("scope-level-tag"),

    waveformBtns: Array.from(document.querySelectorAll("[data-waveform]")),
    masterVolume: document.getElementById("master-volume"),
    masterVolumeValue: document.getElementById("master-volume-value"),
    envAttack: document.getElementById("env-attack"),
    envAttackValue: document.getElementById("env-attack-value"),
    envRelease: document.getElementById("env-release"),
    envReleaseValue: document.getElementById("env-release-value"),
    filterCutoff: document.getElementById("filter-cutoff"),
    filterCutoffValue: document.getElementById("filter-cutoff-value"),
    filterResonance: document.getElementById("filter-resonance"),
    filterResonanceValue: document.getElementById("filter-resonance-value"),

    inputIndicator: document.getElementById("input-indicator"),
    inputIndicatorText: document.getElementById("input-indicator-text"),
    statusBanner: document.getElementById("status-banner"),
    micTag: document.getElementById("mic-tag"),
    micStartBtn: document.getElementById("mic-start-btn"),
    micStopBtn: document.getElementById("mic-stop-btn"),
    tabTag: document.getElementById("tab-tag"),
    tabStartBtn: document.getElementById("tab-start-btn"),
    tabStopBtn: document.getElementById("tab-stop-btn"),

    piano: document.getElementById("piano-keyboard"),
    keycapsToggleBtn: document.getElementById("keycaps-toggle-btn"),
    panicBtn: document.getElementById("panic-btn")
  };

  /* -------------------------------------------------------------------------
   * 3. Application State
   * ---------------------------------------------------------------------- */
  const AudioContextClass = window.AudioContext || window.webkitAudioContext || null;
  const supportsWebAudio = Boolean(AudioContextClass);
  const supportsGetUserMedia = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  const supportsDisplayMedia = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");

  const state = {
    waveform: "sawtooth",
    masterVolume: 0.65,
    attackSec: 0.018,
    releaseSec: 0.28,
    cutoffHz: 2400,
    resonanceQ: 1.8,

    vizMode: "waveform", // "waveform" | "spectrum" | "terrain"
    vizSource: "mix",    // "mix" | "synth" | "input"
    vizPaused: false,

    // 3D Terrain camera & mesh state
    terrainCols: 56,
    terrainRows: 32,
    terrainHeights: new Float32Array(56 * 32),
    terrainFrontSlice: new Float32Array(56),
    terrainYaw: 0.34,
    terrainPitch: 0.48,
    terrainDistance: 2.55,
    webgl: null,
    webglUnavailable: false,

    captureMode: "none", // "none" | "mic" | "tab"
    activeStream: null,
    inputSourceNode: null,

    // Audio engine nodes (created lazily on first user gesture)
    audioCtx: null,
    filterNode: null,
    compressorNode: null,
    synthMasterGain: null,
    synthAnalyser: null,
    inputGain: null,
    inputAnalyser: null,
    mixGain: null,
    mixAnalyser: null,
    silentSink: null,

    // Voice & input tracking to prevent stuck notes
    activeVoices: new Map(),  // noteId -> { osc, gain, startTime }
    noteSources: new Map(),   // noteId -> Set<sourceKey>
    pointerNotes: new Map(),  // pointerId -> noteId
    keyElements: new Map(),   // noteId -> HTMLButtonElement

    // Visualizer animation scheduling
    rafId: null,
    tailKeepAliveUntil: 0,
    canvasCssWidth: 0,
    canvasCssHeight: 0,
    dpr: window.devicePixelRatio || 1,
    timeBuffer: null,
    freqBuffer: null
  };

  /* -------------------------------------------------------------------------
   * 4. Utility Helpers
   * ---------------------------------------------------------------------- */
  function capitalize(word) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  function sliderToCutoffHz(sliderVal) {
    const minHz = 80;
    const maxHz = 16000;
    const normalized = Math.min(1, Math.max(0, Number(sliderVal) / 1000));
    return Math.round(minHz * Math.pow(maxHz / minHz, normalized));
  }

  function syncSliderVisual(slider) {
    slider.style.setProperty("--attr-min", slider.min || "0");
    slider.style.setProperty("--attr-max", slider.max || "100");
    slider.style.setProperty("--control-value", slider.value);
  }

  function setStatus(message, tone = "neutral") {
    dom.statusBanner.textContent = message;
    dom.statusBanner.dataset.tone = tone;
  }

  function describeMediaError(err, kind) {
    const label = kind === "mic" ? "Microphone" : "Tab/system audio";

    if (!window.isSecureContext) {
      return `${label} capture requires a secure context (https:// or http://localhost). Open this app from localhost or HTTPS and try again.`;
    }

    if (!err) {
      return `${label} capture failed.`;
    }

    switch (err.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return `${label} permission was denied or dismissed. Allow permission in your browser settings and try again.`;
      case "NotFoundError":
      case "DevicesNotFoundError":
        return `No microphone or audio capture device was found.`;
      case "NotReadableError":
      case "TrackStartError":
        return `${label} is busy or unavailable because another application or tab has exclusive access.`;
      case "AbortError":
        return `${label} capture was canceled before starting.`;
      case "NotSupportedError":
      case "TypeError":
        return `${label} capture is not supported by this browser or device.`;
      default:
        return `${label} error: ${err.message || err.name}`;
    }
  }

  /* -------------------------------------------------------------------------
   * 5. Web Audio Engine Initialization & Graph
   * ---------------------------------------------------------------------- */
  function updateEngineButton() {
    if (!supportsWebAudio) {
      dom.audioEngineBtn.disabled = true;
      dom.audioEngineBtn.setAttribute("aria-pressed", "false");
      dom.audioEngineLabel.textContent = "Web Audio Unsupported";
      return;
    }

    const running = Boolean(state.audioCtx && state.audioCtx.state === "running");
    dom.audioEngineBtn.setAttribute("aria-pressed", String(running));
    dom.audioEngineLabel.textContent = running ? "Audio Active" : "Enable Audio";
  }

  function ensureAudioEngine() {
    if (!supportsWebAudio) {
      setStatus("Your browser does not support the Web Audio API. Please use a modern browser.", "error");
      return null;
    }

    if (!state.audioCtx) {
      const ctx = new AudioContextClass();

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = state.cutoffHz;
      filter.Q.value = state.resonanceQ;

      // Gentle compressor keeps polyphonic chords punchy without digital clipping
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      const synthMasterGain = ctx.createGain();
      synthMasterGain.gain.value = state.masterVolume;

      const synthAnalyser = ctx.createAnalyser();
      synthAnalyser.fftSize = 2048;
      synthAnalyser.smoothingTimeConstant = 0.82;

      const inputGain = ctx.createGain();
      inputGain.gain.value = 1;

      const inputAnalyser = ctx.createAnalyser();
      inputAnalyser.fftSize = 2048;
      inputAnalyser.smoothingTimeConstant = 0.82;

      const mixGain = ctx.createGain();
      mixGain.gain.value = 1;

      const mixAnalyser = ctx.createAnalyser();
      mixAnalyser.fftSize = 2048;
      mixAnalyser.smoothingTimeConstant = 0.82;

      // Silent zero-gain sink keeps input/mix AnalyserNodes actively pulled by the audio thread
      // without ever sending microphone or captured tab audio back to speakers.
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;

      // Synth output path -> speakers + mix
      filter.connect(compressor);
      compressor.connect(synthMasterGain);
      synthMasterGain.connect(synthAnalyser);
      synthAnalyser.connect(ctx.destination);
      synthAnalyser.connect(mixGain);

      // Input analysis path -> input analyser + mix analyser (never to audible speakers)
      inputGain.connect(inputAnalyser);
      inputAnalyser.connect(silentSink);
      inputGain.connect(mixGain);

      mixGain.connect(mixAnalyser);
      mixAnalyser.connect(silentSink);
      silentSink.connect(ctx.destination);

      state.audioCtx = ctx;
      state.filterNode = filter;
      state.compressorNode = compressor;
      state.synthMasterGain = synthMasterGain;
      state.synthAnalyser = synthAnalyser;
      state.inputGain = inputGain;
      state.inputAnalyser = inputAnalyser;
      state.mixGain = mixGain;
      state.mixAnalyser = mixAnalyser;
      state.silentSink = silentSink;

      state.timeBuffer = new Float32Array(synthAnalyser.fftSize);
      state.freqBuffer = new Uint8Array(synthAnalyser.frequencyBinCount);

      ctx.addEventListener("statechange", updateEngineButton);
    }

    if (state.audioCtx.state === "suspended") {
      state.audioCtx.resume().then(updateEngineButton).catch(() => {
        updateEngineButton();
      });
    }

    updateEngineButton();
    return state.audioCtx;
  }

  /* -------------------------------------------------------------------------
   * 6. Polyphonic Synthesizer Voice Engine (Click-free & Stuck-note Safe)
   * ---------------------------------------------------------------------- */
  function updateActiveNotesReadout() {
    const activeIds = Array.from(state.noteSources.keys());
    if (activeIds.length === 0) {
      dom.readoutNotes.textContent = "None";
      return;
    }

    // Sort active notes by MIDI pitch for a clean chord readout
    activeIds.sort((a, b) => {
      const noteA = NOTES_BY_ID.get(a);
      const noteB = NOTES_BY_ID.get(b);
      return (noteA ? noteA.midi : 0) - (noteB ? noteB.midi : 0);
    });

    dom.readoutNotes.textContent = activeIds.join(" · ");
  }

  function startVoice(noteId) {
    const note = NOTES_BY_ID.get(noteId);
    if (!note) return;

    const ctx = ensureAudioEngine();
    if (!ctx) return;

    // Cleanly release any previous voice on the same pitch before starting a new one
    if (state.activeVoices.has(noteId)) {
      stopVoice(noteId, true);
    }

    const now = ctx.currentTime;
    const attack = Math.max(0.005, state.attackSec);
    const peakGain = 0.28;

    const osc = ctx.createOscillator();
    osc.type = state.waveform;
    osc.frequency.setValueAtTime(note.freq, now);

    const voiceGain = ctx.createGain();
    // Start slightly above zero and ramp linearly to eliminate startup clicks
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(peakGain, now + attack);

    osc.connect(voiceGain);
    voiceGain.connect(state.filterNode);
    osc.start(now);

    const voiceRecord = { osc, gain: voiceGain, startTime: now };
    state.activeVoices.set(noteId, voiceRecord);

    osc.onended = () => {
      osc.disconnect();
      voiceGain.disconnect();
      if (state.activeVoices.get(noteId) === voiceRecord) {
        state.activeVoices.delete(noteId);
      }
    };

    wakeVisualizer();
  }

  function stopVoice(noteId, fastCut = false) {
    const voice = state.activeVoices.get(noteId);
    const ctx = state.audioCtx;
    if (!voice || !ctx) return;

    state.activeVoices.delete(noteId);

    const now = ctx.currentTime;
    const release = fastCut ? 0.015 : Math.max(0.02, state.releaseSec);
    const gainParam = voice.gain.gain;

    if (typeof gainParam.cancelAndHoldAtTime === "function") {
      gainParam.cancelAndHoldAtTime(now);
    } else {
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
    }

    // Exponential decay followed by short linear ramp to zero prevents release clicks
    gainParam.exponentialRampToValueAtTime(0.0001, now + release);
    gainParam.linearRampToValueAtTime(0, now + release + 0.012);

    try {
      voice.osc.stop(now + release + 0.02);
    } catch {
      // Ignore if oscillator was already stopped
    }

    keepVisualizerAlive(release * 1000 + 350);
  }

  function pressNote(noteId, sourceKey) {
    let sources = state.noteSources.get(noteId);
    const wasActive = Boolean(sources && sources.size > 0);

    if (!sources) {
      sources = new Set();
      state.noteSources.set(noteId, sources);
    }

    sources.add(sourceKey);

    if (!wasActive) {
      startVoice(noteId);
      const keyEl = state.keyElements.get(noteId);
      if (keyEl) {
        keyEl.classList.add("is-active");
        keyEl.setAttribute("aria-pressed", "true");
      }
      updateActiveNotesReadout();
    }
  }

  function releaseNote(noteId, sourceKey) {
    const sources = state.noteSources.get(noteId);
    if (!sources) return;

    sources.delete(sourceKey);
    if (sources.size === 0) {
      state.noteSources.delete(noteId);
      stopVoice(noteId);

      const keyEl = state.keyElements.get(noteId);
      if (keyEl) {
        keyEl.classList.remove("is-active");
        keyEl.setAttribute("aria-pressed", "false");
      }
      updateActiveNotesReadout();
    }
  }

  function releaseAllNotes(fastCut = false) {
    for (const noteId of Array.from(state.noteSources.keys())) {
      state.noteSources.delete(noteId);
      stopVoice(noteId, fastCut);
      const keyEl = state.keyElements.get(noteId);
      if (keyEl) {
        keyEl.classList.remove("is-active");
        keyEl.setAttribute("aria-pressed", "false");
      }
    }

    // Catch any lingering voices that might still be in release tails
    if (fastCut) {
      for (const noteId of Array.from(state.activeVoices.keys())) {
        stopVoice(noteId, true);
      }
    }

    state.pointerNotes.clear();
    updateActiveNotesReadout();
  }

  /* -------------------------------------------------------------------------
   * 7. Piano Keyboard Rendering & Pointer / Keyboard Interactions
   * ---------------------------------------------------------------------- */
  function buildPianoKeyboard() {
    const fragment = document.createDocumentFragment();

    for (const note of NOTES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `piano-key ${note.isSharp ? "black-key" : "white-key"}`;
      btn.dataset.note = note.id;
      btn.setAttribute("aria-label", `${note.id}, keyboard key ${note.keyLabel}`);
      btn.setAttribute("aria-pressed", "false");

      if (note.isSharp) {
        btn.style.setProperty("--white-index", String(note.whiteIndex));
      }

      const noteSpan = document.createElement("span");
      noteSpan.className = "key-note";
      noteSpan.textContent = note.id;

      const shortcutSpan = document.createElement("span");
      shortcutSpan.className = "key-shortcut";
      shortcutSpan.setAttribute("aria-hidden", "true");
      shortcutSpan.textContent = note.keyLabel;

      btn.append(noteSpan, shortcutSpan);
      state.keyElements.set(note.id, btn);
      fragment.appendChild(btn);
    }

    dom.piano.appendChild(fragment);
  }

  function bindPianoEvents() {
    dom.piano.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const keyEl = e.target.closest(".piano-key");
      if (!keyEl) return;

      const noteId = keyEl.dataset.note;
      state.pointerNotes.set(e.pointerId, noteId);
      pressNote(noteId, `ptr-${e.pointerId}`);
    });

    // Enable smooth mouse glissando across keys while primary button is held
    dom.piano.addEventListener("pointermove", (e) => {
      if (!state.pointerNotes.has(e.pointerId)) return;
      if (e.pointerType === "touch") return; // Keep touch scroll natural on narrow screens

      const elUnderPointer = document.elementFromPoint(e.clientX, e.clientY);
      const keyEl = elUnderPointer ? elUnderPointer.closest(".piano-key") : null;
      const nextNoteId = keyEl ? keyEl.dataset.note : null;
      const prevNoteId = state.pointerNotes.get(e.pointerId);

      if (nextNoteId !== prevNoteId) {
        if (prevNoteId) {
          releaseNote(prevNoteId, `ptr-${e.pointerId}`);
        }
        if (nextNoteId) {
          state.pointerNotes.set(e.pointerId, nextNoteId);
          pressNote(nextNoteId, `ptr-${e.pointerId}`);
        } else {
          state.pointerNotes.delete(e.pointerId);
        }
      }
    });

    const endPointer = (e) => {
      const noteId = state.pointerNotes.get(e.pointerId);
      if (!noteId) return;
      state.pointerNotes.delete(e.pointerId);
      releaseNote(noteId, `ptr-${e.pointerId}`);
    };

    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);

    // Accessible Enter/Space activation when navigating keys via Tab
    dom.piano.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      if (e.key !== "Enter" && e.key !== " ") return;
      const keyEl = e.target.closest(".piano-key");
      if (!keyEl) return;

      e.preventDefault();
      pressNote(keyEl.dataset.note, `a11y-${e.key}`);
    });

    dom.piano.addEventListener("keyup", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const keyEl = e.target.closest(".piano-key");
      if (!keyEl) return;

      e.preventDefault();
      releaseNote(keyEl.dataset.note, `a11y-${e.key}`);
    });

    dom.piano.addEventListener("focusout", (e) => {
      const keyEl = e.target.closest(".piano-key");
      if (!keyEl) return;
      releaseNote(keyEl.dataset.note, "a11y-Enter");
      releaseNote(keyEl.dataset.note, "a11y- ");
    });
  }

  function bindComputerKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      const activeTag = document.activeElement ? document.activeElement.tagName : "";
      if (activeTag === "INPUT" && document.activeElement.type !== "range") return;
      if (activeTag === "TEXTAREA") return;

      const note = NOTES_BY_CODE.get(e.code);
      if (!note) return;

      e.preventDefault();
      pressNote(note.id, `kbd-${e.code}`);
    });

    window.addEventListener("keyup", (e) => {
      const note = NOTES_BY_CODE.get(e.code);
      if (!note) return;
      releaseNote(note.id, `kbd-${e.code}`);
    });

    window.addEventListener("blur", () => releaseAllNotes(false));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        releaseAllNotes(false);
        stopVisualizerLoop();
      } else if (shouldVisualizerAnimate()) {
        startVisualizerLoop();
      }
    });
  }

  /* -------------------------------------------------------------------------
   * 8. Synth Controls Binding
   * ---------------------------------------------------------------------- */
  function bindSynthControls() {
    dom.audioEngineBtn.addEventListener("click", () => {
      if (state.audioCtx && state.audioCtx.state === "running") {
        releaseAllNotes(true);
        state.audioCtx.suspend().then(updateEngineButton).catch(updateEngineButton);
        stopVisualizerLoop();
        return;
      }

      ensureAudioEngine();
      wakeVisualizer();
    });

    dom.waveformBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const waveform = btn.dataset.waveform;
        state.waveform = waveform;
        dom.readoutWaveform.textContent = capitalize(waveform);

        dom.waveformBtns.forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });

        // Update currently sounding oscillators immediately for live timbre switching
        for (const voice of state.activeVoices.values()) {
          voice.osc.type = waveform;
        }
      });
    });

    dom.masterVolume.addEventListener("input", () => {
      const pct = Number(dom.masterVolume.value);
      state.masterVolume = pct / 100;
      dom.masterVolumeValue.textContent = `${pct}%`;
      dom.masterVolume.setAttribute("aria-valuetext", `${pct}%`);
      syncSliderVisual(dom.masterVolume);

      if (state.synthMasterGain && state.audioCtx) {
        state.synthMasterGain.gain.setTargetAtTime(state.masterVolume, state.audioCtx.currentTime, 0.015);
      }
    });

    dom.envAttack.addEventListener("input", () => {
      const ms = Number(dom.envAttack.value);
      state.attackSec = ms / 1000;
      dom.envAttackValue.textContent = `${ms} ms`;
      dom.envAttack.setAttribute("aria-valuetext", `${ms} milliseconds`);
      syncSliderVisual(dom.envAttack);
    });

    dom.envRelease.addEventListener("input", () => {
      const ms = Number(dom.envRelease.value);
      state.releaseSec = ms / 1000;
      dom.envReleaseValue.textContent = `${ms} ms`;
      dom.envRelease.setAttribute("aria-valuetext", `${ms} milliseconds`);
      syncSliderVisual(dom.envRelease);
    });

    dom.filterCutoff.addEventListener("input", () => {
      const hz = sliderToCutoffHz(dom.filterCutoff.value);
      state.cutoffHz = hz;
      const formatted = hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)} kHz` : `${hz} Hz`;
      dom.filterCutoffValue.textContent = formatted;
      dom.filterCutoff.setAttribute("aria-valuetext", `${hz} Hz`);
      syncSliderVisual(dom.filterCutoff);

      if (state.filterNode && state.audioCtx) {
        state.filterNode.frequency.setTargetAtTime(hz, state.audioCtx.currentTime, 0.015);
      }
    });

    dom.filterResonance.addEventListener("input", () => {
      const q = Number(dom.filterResonance.value);
      state.resonanceQ = q;
      dom.filterResonanceValue.textContent = `${q.toFixed(1)} Q`;
      dom.filterResonance.setAttribute("aria-valuetext", `Q ${q.toFixed(1)}`);
      syncSliderVisual(dom.filterResonance);

      if (state.filterNode && state.audioCtx) {
        state.filterNode.Q.setTargetAtTime(q, state.audioCtx.currentTime, 0.015);
      }
    });

    dom.keycapsToggleBtn.addEventListener("click", () => {
      const currentlyOn = dom.keycapsToggleBtn.getAttribute("aria-pressed") === "true";
      const nextOn = !currentlyOn;
      dom.keycapsToggleBtn.setAttribute("aria-pressed", String(nextOn));
      dom.keycapsToggleBtn.textContent = nextOn ? "Key Hints: On" : "Key Hints: Off";
      dom.piano.classList.toggle("hide-keycaps", !nextOn);
    });

    dom.panicBtn.addEventListener("click", () => {
      releaseAllNotes(true);
      setStatus("All synthesizer notes silenced.", "neutral");
    });

    // Initialize visual track progress and labels on page load
    [
      dom.masterVolume,
      dom.envAttack,
      dom.envRelease,
      dom.filterCutoff,
      dom.filterResonance
    ].forEach((slider) => {
      syncSliderVisual(slider);
      slider.dispatchEvent(new Event("input"));
    });
  }

  /* -------------------------------------------------------------------------
   * 9. Audio Input & Capture (Microphone & Tab/System Audio)
   * ---------------------------------------------------------------------- */
  function updateCaptureUI() {
    const mode = state.captureMode;

    dom.inputIndicator.dataset.state = mode === "none" ? "idle" : mode;
    if (mode === "mic") {
      dom.inputIndicatorText.textContent = "Mic Active";
      dom.micTag.textContent = "Capturing";
      dom.tabTag.textContent = supportsDisplayMedia ? "Available" : "Unavailable";
    } else if (mode === "tab") {
      dom.inputIndicatorText.textContent = "Tab Audio Active";
      dom.micTag.textContent = supportsGetUserMedia ? "Ready" : "Unavailable";
      dom.tabTag.textContent = "Capturing";
    } else {
      dom.inputIndicatorText.textContent = "Input Idle";
      dom.micTag.textContent = supportsGetUserMedia ? "Ready" : "Unavailable";
      dom.tabTag.textContent = supportsDisplayMedia ? "Browser Dependent" : "Unavailable";
    }

    dom.micStartBtn.disabled = !supportsGetUserMedia || mode === "mic";
    dom.micStopBtn.disabled = mode !== "mic";

    dom.tabStartBtn.disabled = !supportsDisplayMedia || mode === "tab";
    dom.tabStopBtn.disabled = mode !== "tab";
  }

  function stopInputCapture(silent = false) {
    const previousMode = state.captureMode;

    if (state.inputSourceNode) {
      state.inputSourceNode.disconnect();
      state.inputSourceNode = null;
    }

    if (state.activeStream) {
      state.activeStream.getTracks().forEach((track) => track.stop());
      state.activeStream = null;
    }

    state.captureMode = "none";
    updateCaptureUI();

    if (!silent && previousMode !== "none") {
      const label = previousMode === "mic" ? "Microphone" : "Tab audio";
      setStatus(`${label} capture stopped.`, "neutral");
      keepVisualizerAlive(400);
    }
  }

  function attachStreamToAnalyser(stream, mode) {
    const ctx = ensureAudioEngine();
    if (!ctx) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const source = ctx.createMediaStreamSource(stream);
    source.connect(state.inputGain);

    state.activeStream = stream;
    state.inputSourceNode = source;
    state.captureMode = mode;

    // If the user stops sharing from the browser's built-in indicator bar, reflect it immediately
    const audioTracks = stream.getAudioTracks();
    if (audioTracks[0]) {
      audioTracks[0].addEventListener("ended", () => {
        if (state.activeStream === stream) {
          stopInputCapture(false);
        }
      });
    }

    updateCaptureUI();
    wakeVisualizer();
  }

  async function startMicrophoneCapture() {
    if (!supportsGetUserMedia) {
      setStatus(describeMediaError(null, "mic"), "error");
      return;
    }

    stopInputCapture(true);
    ensureAudioEngine();
    setStatus("Requesting microphone permission from your browser...", "warning");
    dom.micStartBtn.disabled = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setStatus("Microphone stream started without an audio track.", "error");
        updateCaptureUI();
        return;
      }

      attachStreamToAnalyser(stream, "mic");
      const deviceName = audioTracks[0].label ? ` (${audioTracks[0].label})` : "";
      setStatus(`Microphone active${deviceName}. Analyzing live input in the Signal Scope.`, "active");
    } catch (err) {
      updateCaptureUI();
      setStatus(describeMediaError(err, "mic"), "error");
    }
  }

  async function startTabAudioCapture() {
    if (!supportsDisplayMedia) {
      setStatus("Tab/system audio capture (getDisplayMedia) is not supported in this browser or device.", "error");
      return;
    }

    stopInputCapture(true);
    ensureAudioEngine();
    setStatus("Waiting for tab/window selection. Make sure audio sharing is enabled in the browser prompt.", "warning");
    dom.tabStartBtn.disabled = true;

    try {
      // Requesting video: true alongside audio: true is required by most browsers for getDisplayMedia
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((track) => track.stop());
        updateCaptureUI();
        setStatus(
          "Capture started without an audio track. Try again and make sure 'Share tab audio' or 'Share system audio' is checked.",
          "warning"
        );
        return;
      }

      attachStreamToAnalyser(stream, "tab");
      const trackName = audioTracks[0].label ? ` (${audioTracks[0].label})` : "";
      setStatus(`Tab/system audio capture active${trackName}. Analyzing live input in the Signal Scope.`, "active");
    } catch (err) {
      updateCaptureUI();
      setStatus(describeMediaError(err, "tab"), "error");
    }
  }

  function bindCaptureControls() {
    dom.micStartBtn.addEventListener("click", startMicrophoneCapture);
    dom.micStopBtn.addEventListener("click", () => stopInputCapture(false));

    dom.tabStartBtn.addEventListener("click", startTabAudioCapture);
    dom.tabStopBtn.addEventListener("click", () => stopInputCapture(false));

    if (!window.isSecureContext) {
      setStatus(
        "Running outside a secure context. The synthesizer works offline, but microphone and tab audio capture require https:// or http://localhost.",
        "warning"
      );
    } else if (!supportsDisplayMedia) {
      setStatus(
        "Microphone capture is available. Tab/system audio capture (getDisplayMedia) is unsupported in this browser.",
        "neutral"
      );
    }

    updateCaptureUI();
  }

  /* -------------------------------------------------------------------------
   * 10. Canvas Visualizer (2D Waveform / Spectrum + WebGL 3D Terrain)
   * ---------------------------------------------------------------------- */
  function getActiveAnalyser() {
    if (!state.audioCtx) return null;
    if (state.vizSource === "synth") return state.synthAnalyser;
    if (state.vizSource === "input") return state.inputAnalyser;
    return state.mixAnalyser;
  }

  function shouldVisualizerAnimate() {
    if (state.vizPaused || document.hidden) return false;
    if (state.captureMode !== "none") return true;
    if (state.activeVoices.size > 0 || state.noteSources.size > 0) return true;
    return performance.now() < state.tailKeepAliveUntil;
  }

  function getAccentColor() {
    if (state.vizSource === "input") return "#34d399";
    if (state.vizSource === "mix" && state.captureMode !== "none") return "#a78bfa";
    return "#22d3ee";
  }

  function getAccentRgbNormalized() {
    if (state.vizSource === "input") return [0.204, 0.827, 0.6];
    if (state.vizSource === "mix" && state.captureMode !== "none") return [0.655, 0.545, 0.98];
    return [0.133, 0.827, 0.933];
  }

  function updateScopeTags(levelText = "IDLE") {
    const modeLabels = {
      waveform: "TIME DOMAIN",
      spectrum: "FREQUENCY SPECTRUM",
      terrain: "3D TERRAIN (DRAG TO ORBIT)"
    };
    const modeLabel = modeLabels[state.vizMode] || "SCOPE";
    const sourceLabel = state.vizSource.toUpperCase();
    dom.scopeModeTag.textContent = `${modeLabel} // ${sourceLabel}`;
    dom.scopeLevelTag.textContent = levelText;

    if (state.vizPaused) {
      dom.vizStateBadge.textContent = "Paused";
    } else if (shouldVisualizerAnimate()) {
      dom.vizStateBadge.textContent = "Live";
    } else {
      dom.vizStateBadge.textContent = "Standby";
    }
  }

  // Maps linear FFT bins onto a logarithmic frequency grid (30 Hz .. 16 kHz)
  function sampleLogFrequencyBins(freqBytes, sampleRate, outArray, count) {
    const nyquist = sampleRate / 2;
    const minFreq = 30;
    const maxFreq = Math.min(16000, nyquist);
    const binCount = freqBytes.length;

    let globalPeak = 0;
    for (let b = 0; b < count; b++) {
      const t0 = b / count;
      const t1 = (b + 1) / count;
      const f0 = minFreq * Math.pow(maxFreq / minFreq, t0);
      const f1 = minFreq * Math.pow(maxFreq / minFreq, t1);

      const idx0 = Math.max(0, Math.min(binCount - 1, Math.floor((f0 / nyquist) * binCount)));
      const idx1 = Math.max(idx0, Math.min(binCount - 1, Math.ceil((f1 / nyquist) * binCount)));

      let peak = 0;
      for (let k = idx0; k <= idx1; k++) {
        if (freqBytes[k] > peak) peak = freqBytes[k];
      }

      const norm = peak / 255;
      outArray[b] = norm;
      if (peak > globalPeak) globalPeak = peak;
    }

    return globalPeak;
  }

  /* -- 3D Matrix Math Helpers (Column-Major for WebGL) -- */
  function multiplyMat4(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      const b0 = b[col * 4];
      const b1 = b[col * 4 + 1];
      const b2 = b[col * 4 + 2];
      const b3 = b[col * 4 + 3];
      out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function createPerspectiveMat4(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad / 2);
    const nf = 1 / (near - far);
    const out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function createLookAtMat4(eye, target, up) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len;
    xy /= len;
    xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    const out = new Float32Array(16);
    out[0] = xx; out[4] = xy; out[8] = xz; out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[1] = yx; out[5] = yy; out[9] = yz; out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[2] = zx; out[6] = zy; out[10] = zz; out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[3] = 0;  out[7] = 0;  out[11] = 0;  out[15] = 1;
    return out;
  }

  function buildTerrainMvp(width, height) {
    const aspect = Math.max(0.2, width / Math.max(1, height));
    const proj = createPerspectiveMat4((42 * Math.PI) / 180, aspect, 0.1, 20.0);
    const cosPitch = Math.cos(state.terrainPitch);
    const eye = [
      Math.sin(state.terrainYaw) * cosPitch * state.terrainDistance,
      Math.sin(state.terrainPitch) * state.terrainDistance + 0.14,
      Math.cos(state.terrainYaw) * cosPitch * state.terrainDistance
    ];
    const view = createLookAtMat4(eye, [0, 0.16, 0], [0, 1, 0]);
    return multiplyMat4(proj, view);
  }

  /* -- WebGL 3D Terrain Setup & Rendering -- */
  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function initWebGLTerrain() {
    if (state.webgl || state.webglUnavailable) return state.webgl;

    const gl = dom.canvas3d.getContext("webgl", { antialias: true, alpha: false });
    if (!gl) {
      state.webglUnavailable = true;
      return null;
    }

    const vertSrc = `
      attribute vec3 aPos;
      attribute float aIntensity;
      uniform mat4 uMvp;
      uniform float uYOffset;
      varying float vIntensity;
      varying float vDepth;
      void main() {
        vec3 pos = vec3(aPos.x, aPos.y + uYOffset, aPos.z);
        gl_Position = uMvp * vec4(pos, 1.0);
        vIntensity = aIntensity;
        vDepth = clamp((1.0 - aPos.z) * 0.44, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision mediump float;
      uniform vec3 uAccentColor;
      uniform vec3 uBgColor;
      uniform float uMode;
      varying float vIntensity;
      varying float vDepth;
      void main() {
        vec3 color;
        if (uMode > 1.5) {
          color = mix(vec3(0.14, 0.20, 0.30), uBgColor, vDepth * 0.72);
        } else if (uMode > 0.5) {
          vec3 baseLine = mix(vec3(0.12, 0.22, 0.33), uAccentColor, 0.32 + vIntensity * 0.68);
          vec3 hotPeak = mix(baseLine, vec3(0.97, 0.99, 1.0), smoothstep(0.55, 1.0, vIntensity) * 0.72);
          color = mix(hotPeak, uBgColor, vDepth * 0.76);
        } else {
          vec3 lowFill = vec3(0.045, 0.068, 0.115);
          vec3 highFill = mix(lowFill, uAccentColor * 0.48, smoothstep(0.03, 0.92, vIntensity));
          color = mix(highFill, uBgColor, vDepth * 0.84);
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `;

    const vertShader = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fragShader = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    if (!vertShader || !fragShader) {
      state.webglUnavailable = true;
      return null;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      state.webglUnavailable = true;
      return null;
    }

    const cols = state.terrainCols;
    const rows = state.terrainRows;
    const vertexData = new Float32Array(rows * cols * 4);

    // Pre-build triangle and wireframe index arrays for the static grid topology
    const triIndices = new Uint16Array((rows - 1) * (cols - 1) * 6);
    let tPtr = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c;
        const i1 = i0 + 1;
        const i2 = i0 + cols;
        const i3 = i2 + 1;
        triIndices[tPtr++] = i0;
        triIndices[tPtr++] = i2;
        triIndices[tPtr++] = i1;
        triIndices[tPtr++] = i1;
        triIndices[tPtr++] = i2;
        triIndices[tPtr++] = i3;
      }
    }

    const lineList = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const idx = r * cols + c;
        lineList.push(idx, idx + 1);
      }
    }
    for (let c = 0; c < cols; c += 4) {
      for (let r = 0; r < rows - 1; r++) {
        const idx = r * cols + c;
        lineList.push(idx, idx + cols);
      }
    }
    const lineIndices = new Uint16Array(lineList);

    // Static 3D floor stage grid slightly below the terrain base
    const floorList = [];
    const floorDivs = 10;
    for (let i = 0; i <= floorDivs; i++) {
      const t = -1.35 + (2.7 * i) / floorDivs;
      floorList.push(t, -0.025, -1.25, 0, t, -0.025, 1.25, 0);
      floorList.push(-1.35, -0.025, t * 0.92, 0, 1.35, -0.025, t * 0.92, 0);
    }
    const floorVertices = new Float32Array(floorList);

    const terrainVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, terrainVbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertexData.byteLength, gl.DYNAMIC_DRAW);

    const triIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triIndices, gl.STATIC_DRAW);

    const lineIbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineIbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, lineIndices, gl.STATIC_DRAW);

    const floorVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, floorVbo);
    gl.bufferData(gl.ARRAY_BUFFER, floorVertices, gl.STATIC_DRAW);

    dom.canvas3d.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      state.webgl = null;
      state.webglUnavailable = true;
      syncScopeCanvasVisibility();
    });

    state.webgl = {
      gl,
      program,
      vertexData,
      triCount: triIndices.length,
      lineCount: lineIndices.length,
      floorVertexCount: floorVertices.length / 4,
      terrainVbo,
      triIbo,
      lineIbo,
      floorVbo,
      aPos: gl.getAttribLocation(program, "aPos"),
      aIntensity: gl.getAttribLocation(program, "aIntensity"),
      uMvp: gl.getUniformLocation(program, "uMvp"),
      uYOffset: gl.getUniformLocation(program, "uYOffset"),
      uAccentColor: gl.getUniformLocation(program, "uAccentColor"),
      uBgColor: gl.getUniformLocation(program, "uBgColor"),
      uMode: gl.getUniformLocation(program, "uMode")
    };

    return state.webgl;
  }

  function advanceTerrainHistory(analyser) {
    const cols = state.terrainCols;
    const rows = state.terrainRows;
    const heights = state.terrainHeights;

    // Shift existing history rows deeper (-Z)
    for (let r = rows - 1; r >= 1; r--) {
      const dst = r * cols;
      const src = (r - 1) * cols;
      for (let c = 0; c < cols; c++) {
        heights[dst + c] = heights[src + c] * 0.985;
      }
    }

    let maxBin = 0;
    if (analyser && state.freqBuffer && state.audioCtx) {
      analyser.getByteFrequencyData(state.freqBuffer);
      maxBin = sampleLogFrequencyBins(
        state.freqBuffer,
        state.audioCtx.sampleRate,
        state.terrainFrontSlice,
        cols
      );

      for (let c = 0; c < cols; c++) {
        // Gentle temporal smoothing makes front ridges flow organically
        heights[c] = heights[c] * 0.25 + state.terrainFrontSlice[c] * 0.75;
      }
    } else {
      for (let c = 0; c < cols; c++) {
        heights[c] *= 0.84;
      }
    }

    return maxBin;
  }

  function renderTerrainWebGL(glCtx) {
    const { gl, program, vertexData } = glCtx;
    const cols = state.terrainCols;
    const rows = state.terrainRows;
    const heights = state.terrainHeights;

    // Populate vertex positions & elevation intensities from current terrain heights
    let vPtr = 0;
    for (let r = 0; r < rows; r++) {
      const z = 1.08 - (2.16 * r) / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const x = -1.25 + (2.5 * c) / (cols - 1);
        const h = heights[r * cols + c];
        vertexData[vPtr++] = x;
        vertexData[vPtr++] = Math.pow(h, 1.15) * 0.85;
        vertexData[vPtr++] = z;
        vertexData[vPtr++] = h;
      }
    }

    gl.viewport(0, 0, dom.canvas3d.width, dom.canvas3d.height);
    gl.clearColor(0.035, 0.051, 0.078, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    gl.useProgram(program);

    const mvp = buildTerrainMvp(dom.canvas3d.width, dom.canvas3d.height);
    const accent = getAccentRgbNormalized();
    gl.uniformMatrix4fv(glCtx.uMvp, false, mvp);
    gl.uniform3f(glCtx.uAccentColor, accent[0], accent[1], accent[2]);
    gl.uniform3f(glCtx.uBgColor, 0.035, 0.051, 0.078);

    const stride = 16; // 4 floats * 4 bytes

    // 1. Floor reference grid
    gl.bindBuffer(gl.ARRAY_BUFFER, glCtx.floorVbo);
    gl.enableVertexAttribArray(glCtx.aPos);
    gl.vertexAttribPointer(glCtx.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(glCtx.aIntensity);
    gl.vertexAttribPointer(glCtx.aIntensity, 1, gl.FLOAT, false, stride, 12);
    gl.uniform1f(glCtx.uYOffset, 0.0);
    gl.uniform1f(glCtx.uMode, 2.0);
    gl.drawArrays(gl.LINES, 0, glCtx.floorVertexCount);

    // 2. Upload terrain vertices
    gl.bindBuffer(gl.ARRAY_BUFFER, glCtx.terrainVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData);
    gl.vertexAttribPointer(glCtx.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(glCtx.aIntensity, 1, gl.FLOAT, false, stride, 12);

    // 3. Occluding shaded surface
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.0, 1.0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, glCtx.triIbo);
    gl.uniform1f(glCtx.uYOffset, 0.0);
    gl.uniform1f(glCtx.uMode, 0.0);
    gl.drawElements(gl.TRIANGLES, glCtx.triCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 4. Neon frequency ridge wireframe
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, glCtx.lineIbo);
    gl.uniform1f(glCtx.uYOffset, 0.0025);
    gl.uniform1f(glCtx.uMode, 1.0);
    gl.drawElements(gl.LINES, glCtx.lineCount, gl.UNSIGNED_SHORT, 0);
  }

  // Graceful 3D software-projected fallback on Canvas 2D if WebGL is disabled
  function renderTerrain2DFallback(ctx2d, width, height) {
    ctx2d.fillStyle = "#090d14";
    ctx2d.fillRect(0, 0, width, height);

    const mvp = buildTerrainMvp(width, height);
    const cols = state.terrainCols;
    const rows = state.terrainRows;
    const heights = state.terrainHeights;
    const accent = getAccentColor();

    function project(x, y, z) {
      const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
      const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
      const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
      if (cw <= 0.05) return null;
      return {
        x: (cx / cw * 0.5 + 0.5) * width,
        y: (0.5 - cy / cw * 0.5) * height
      };
    }

    // Draw back-to-front painter's order so foreground ridges cleanly mask background rows
    for (let r = rows - 1; r >= 0; r--) {
      const z = 1.08 - (2.16 * r) / (rows - 1);
      const depthAlpha = Math.max(0.18, 1 - (r / (rows - 1)) * 0.78);

      ctx2d.beginPath();
      let started = false;
      let firstX = 0;
      let lastX = width;

      for (let c = 0; c < cols; c++) {
        const x = -1.25 + (2.5 * c) / (cols - 1);
        const y = Math.pow(heights[r * cols + c], 1.15) * 0.85;
        const p = project(x, y, z);
        if (!p) continue;

        if (!started) {
          ctx2d.moveTo(p.x, p.y);
          firstX = p.x;
          started = true;
        } else {
          ctx2d.lineTo(p.x, p.y);
        }
        lastX = p.x;
      }

      if (!started) continue;

      ctx2d.save();
      ctx2d.strokeStyle = accent;
      ctx2d.globalAlpha = depthAlpha;
      ctx2d.lineWidth = r === 0 ? 2 : 1.25;
      ctx2d.stroke();

      ctx2d.lineTo(lastX, height);
      ctx2d.lineTo(firstX, height);
      ctx2d.closePath();
      ctx2d.fillStyle = "#090d14";
      ctx2d.globalAlpha = 0.82;
      ctx2d.fill();
      ctx2d.restore();
    }
  }

  function syncScopeCanvasVisibility() {
    const isTerrain = state.vizMode === "terrain";
    dom.scopeFrame.dataset.mode = state.vizMode;
    dom.vizResetViewBtn.hidden = !isTerrain;

    const useWebGL = isTerrain && Boolean(initWebGLTerrain()) && !state.webglUnavailable;
    dom.canvas3d.hidden = !useWebGL;
    dom.canvas.hidden = useWebGL;
  }

  function resizeCanvas() {
    const rect = dom.scopeFrame.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    state.canvasCssWidth = Math.max(1, rect.width);
    state.canvasCssHeight = Math.max(1, rect.height);
    state.dpr = dpr;

    const pixelW = Math.max(1, Math.round(state.canvasCssWidth * dpr));
    const pixelH = Math.max(1, Math.round(state.canvasCssHeight * dpr));

    dom.canvas.width = pixelW;
    dom.canvas.height = pixelH;
    dom.canvas3d.width = pixelW;
    dom.canvas3d.height = pixelH;

    renderVisualizerFrame(false);
  }

  function drawGrid(ctx2d, width, height) {
    ctx2d.fillStyle = "#090d14";
    ctx2d.fillRect(0, 0, width, height);

    ctx2d.strokeStyle = "rgba(148, 163, 184, 0.12)";
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();

    const cols = 8;
    const rows = 4;
    for (let i = 1; i < cols; i++) {
      const x = Math.round((width / cols) * i) + 0.5;
      ctx2d.moveTo(x, 0);
      ctx2d.lineTo(x, height);
    }
    for (let j = 1; j < rows; j++) {
      const y = Math.round((height / rows) * j) + 0.5;
      ctx2d.moveTo(0, y);
      ctx2d.lineTo(width, y);
    }
    ctx2d.stroke();

    if (state.vizMode === "waveform") {
      ctx2d.strokeStyle = "rgba(148, 163, 184, 0.24)";
      ctx2d.beginPath();
      const midY = Math.round(height / 2) + 0.5;
      ctx2d.moveTo(0, midY);
      ctx2d.lineTo(width, midY);
      ctx2d.stroke();
    }
  }

  function findRisingZeroCrossing(samples) {
    const searchLimit = Math.floor(samples.length / 2);
    for (let i = 1; i < searchLimit; i++) {
      if (samples[i - 1] < 0 && samples[i] >= 0) {
        return i;
      }
    }
    return 0;
  }

  function renderVisualizerFrame(advanceTerrain = true) {
    syncScopeCanvasVisibility();
    const analyser = getActiveAnalyser();

    if (state.vizMode === "terrain") {
      let maxBin = 0;
      if (advanceTerrain) {
        maxBin = advanceTerrainHistory(analyser);
      }

      const levelLabel = !analyser
        ? "STANDBY"
        : maxBin > 2
          ? `PEAK ${Math.round((maxBin / 255) * 100)}%`
          : advanceTerrain
            ? "SILENT"
            : dom.scopeLevelTag.textContent;
      updateScopeTags(levelLabel);

      if (!state.webglUnavailable && state.webgl) {
        renderTerrainWebGL(state.webgl);
      } else {
        const ctx2d = dom.canvas.getContext("2d");
        if (ctx2d) {
          const width = state.canvasCssWidth || dom.scopeFrame.clientWidth || 300;
          const height = state.canvasCssHeight || dom.scopeFrame.clientHeight || 210;
          ctx2d.save();
          ctx2d.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
          renderTerrain2DFallback(ctx2d, width, height);
          ctx2d.restore();
        }
      }
      return;
    }

    const ctx2d = dom.canvas.getContext("2d");
    if (!ctx2d) return;

    const width = state.canvasCssWidth || dom.scopeFrame.clientWidth || 300;
    const height = state.canvasCssHeight || dom.scopeFrame.clientHeight || 180;

    ctx2d.save();
    ctx2d.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    drawGrid(ctx2d, width, height);
    const accent = getAccentColor();

    if (!analyser || !state.timeBuffer || !state.freqBuffer) {
      if (state.vizMode === "waveform") {
        ctx2d.strokeStyle = accent;
        ctx2d.globalAlpha = 0.45;
        ctx2d.lineWidth = 2;
        ctx2d.beginPath();
        ctx2d.moveTo(0, height / 2);
        ctx2d.lineTo(width, height / 2);
        ctx2d.stroke();
      }
      updateScopeTags("STANDBY");
      ctx2d.restore();
      return;
    }

    if (state.vizMode === "waveform") {
      analyser.getFloatTimeDomainData(state.timeBuffer);

      let sumSquares = 0;
      for (let i = 0; i < state.timeBuffer.length; i++) {
        const s = state.timeBuffer[i];
        sumSquares += s * s;
      }
      const rms = Math.sqrt(sumSquares / state.timeBuffer.length);
      const db = rms > 0.0001 ? `${(20 * Math.log10(rms)).toFixed(1)} dBFS` : "SILENT";
      updateScopeTags(db);

      const triggerOffset = findRisingZeroCrossing(state.timeBuffer);
      const displaySamples = Math.min(1024, state.timeBuffer.length - triggerOffset);
      const sliceWidth = width / Math.max(1, displaySamples - 1);
      const amplitudeScale = height * 0.44;
      const centerY = height / 2;

      ctx2d.strokeStyle = accent;
      ctx2d.lineWidth = 2.2;
      ctx2d.lineJoin = "round";
      ctx2d.shadowColor = accent;
      ctx2d.shadowBlur = 10;

      ctx2d.beginPath();
      for (let i = 0; i < displaySamples; i++) {
        const sample = Math.max(-1.1, Math.min(1.1, state.timeBuffer[triggerOffset + i]));
        const x = i * sliceWidth;
        const y = centerY - sample * amplitudeScale;
        if (i === 0) {
          ctx2d.moveTo(x, y);
        } else {
          ctx2d.lineTo(x, y);
        }
      }
      ctx2d.stroke();
    } else {
      analyser.getByteFrequencyData(state.freqBuffer);

      const barCount = Math.min(96, Math.max(40, Math.floor(width / 9)));
      const spectrumBins = new Float32Array(barCount);
      const maxBin = sampleLogFrequencyBins(
        state.freqBuffer,
        state.audioCtx.sampleRate,
        spectrumBins,
        barCount
      );

      updateScopeTags(maxBin > 2 ? `PEAK ${Math.round((maxBin / 255) * 100)}%` : "SILENT");

      const barStep = width / barCount;
      const barWidth = Math.max(2, barStep * 0.72);
      const gradient = ctx2d.createLinearGradient(0, height, 0, 12);
      gradient.addColorStop(0, "rgba(34, 211, 238, 0.25)");
      gradient.addColorStop(0.6, accent);
      gradient.addColorStop(1, "#f8fafc");
      ctx2d.fillStyle = gradient;

      for (let b = 0; b < barCount; b++) {
        const barHeight = Math.max(2, spectrumBins[b] * (height - 26));
        const x = b * barStep + (barStep - barWidth) / 2;
        const y = height - barHeight;
        ctx2d.fillRect(x, y, barWidth, barHeight);
      }
    }

    ctx2d.restore();
  }

  function animationLoop() {
    renderVisualizerFrame(true);

    if (shouldVisualizerAnimate()) {
      state.rafId = requestAnimationFrame(animationLoop);
    } else {
      state.rafId = null;
      updateScopeTags(dom.scopeLevelTag.textContent);
    }
  }

  function startVisualizerLoop() {
    if (state.rafId !== null || state.vizPaused || document.hidden) return;
    state.rafId = requestAnimationFrame(animationLoop);
  }

  function stopVisualizerLoop() {
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    updateScopeTags(dom.scopeLevelTag.textContent);
  }

  function keepVisualizerAlive(durationMs) {
    state.tailKeepAliveUntil = Math.max(state.tailKeepAliveUntil, performance.now() + durationMs);
    if (shouldVisualizerAnimate()) {
      startVisualizerLoop();
    }
  }

  function wakeVisualizer() {
    keepVisualizerAlive(1400);
  }

  function resetTerrainCamera() {
    state.terrainYaw = 0.34;
    state.terrainPitch = 0.48;
    state.terrainDistance = 2.55;
    renderVisualizerFrame(false);
  }

  function bindVisualizerControls() {
    dom.vizModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vizMode = btn.dataset.vizMode;
        dom.vizModeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        resizeCanvas();
      });
    });

    dom.vizSourceBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vizSource = btn.dataset.vizSource;
        dom.vizSourceBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        renderVisualizerFrame(false);
      });
    });

    dom.vizPauseBtn.addEventListener("click", () => {
      state.vizPaused = !state.vizPaused;
      dom.vizPauseBtn.setAttribute("aria-pressed", String(state.vizPaused));
      dom.vizPauseBtn.textContent = state.vizPaused ? "Resume Scope" : "Pause Scope";

      if (state.vizPaused) {
        stopVisualizerLoop();
      } else {
        wakeVisualizer();
      }
    });

    dom.vizResetViewBtn.addEventListener("click", resetTerrainCamera);

    // Interactive camera orbit & zoom in 3D Terrain mode
    let dragPointerId = null;
    let lastX = 0;
    let lastY = 0;

    dom.scopeFrame.addEventListener("pointerdown", (e) => {
      if (state.vizMode !== "terrain") return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      dragPointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.scopeFrame.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (dragPointerId !== e.pointerId || state.vizMode !== "terrain") return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      state.terrainYaw = Math.max(-1.35, Math.min(1.35, state.terrainYaw - dx * 0.0065));
      state.terrainPitch = Math.max(0.14, Math.min(1.18, state.terrainPitch + dy * 0.0065));
      renderVisualizerFrame(false);
    });

    const endOrbitDrag = (e) => {
      if (dragPointerId !== e.pointerId) return;
      dragPointerId = null;
      dom.scopeFrame.classList.remove("is-dragging");
    };
    window.addEventListener("pointerup", endOrbitDrag);
    window.addEventListener("pointercancel", endOrbitDrag);

    dom.scopeFrame.addEventListener("wheel", (e) => {
      if (state.vizMode !== "terrain") return;
      e.preventDefault();
      state.terrainDistance = Math.max(1.5, Math.min(4.2, state.terrainDistance + e.deltaY * 0.002));
      renderVisualizerFrame(false);
    }, { passive: false });

    dom.scopeFrame.addEventListener("dblclick", () => {
      if (state.vizMode === "terrain") {
        resetTerrainCamera();
      }
    });

    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(resizeCanvas);
      observer.observe(dom.scopeFrame);
    }
    window.addEventListener("resize", resizeCanvas);
  }

  /* -------------------------------------------------------------------------
   * 11. Bootstrap
   * ---------------------------------------------------------------------- */
  function init() {
    buildPianoKeyboard();
    bindPianoEvents();
    bindComputerKeyboard();
    bindSynthControls();
    bindCaptureControls();
    bindVisualizerControls();
    updateEngineButton();
    resizeCanvas();
  }

  init();
})();
