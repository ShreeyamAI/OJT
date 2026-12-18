# PulseLab — Web Audio Synthesizer & 2D/3D Signal Visualizer

A self-contained, browser-based polyphonic audio synthesizer, live audio capture analyzer, and 2D/3D signal visualizer built with **100% vanilla HTML5, CSS3, and JavaScript**—zero frameworks, external libraries, build tools, or backend services.

## Features

### Polyphonic Web Audio Synthesizer
- **4 Selectable Waveforms:** Sine, Triangle, Square, and Sawtooth (switches live even on held notes).
- **Real-Time Shaping Controls:** Master Volume (`0–100%`), Attack (`5–1000 ms`), Release (`20–2500 ms`), logarithmic Low-Pass Filter Cutoff (`80 Hz–16 kHz`), and Resonance (`0.5–18.0 Q`).
- **2-Octave Playable Keyboard (`C3–C5`):**
  - Click, touch tap, or mouse glissando across 25 keys.
  - Computer keyboard bindings: `Z`–`M` (plus `S, D, G, H, J`) for `C3–B3`, and `Q`–`I` (plus `2, 3, 5, 6, 7`) for `C4–C5`.
  - Accessible `Tab` + `Enter`/`Space` support, toggleable keycap hints, and an **All Notes Off** button.
- **Clean Audio Engineering:** Lazy `AudioContext` initialization on the first user gesture, click-free attack/release gain ramping, a gentle `DynamicsCompressorNode` limiter for chords, and multi-source note tracking (`blur` / `visibilitychange` / `pointercancel` cleanup) to prevent stuck notes.

### Audio Input & Capture
- **Microphone (`getUserMedia`):** User-initiated only, with a pre-permission explanation, active indicator, stop button, and friendly handling for denied permissions, missing/busy hardware, and insecure contexts.
- **Tab / System Audio (`getDisplayMedia`):** Prompts the user to select a tab, window, or screen with audio sharing enabled; detects unsupported browsers or captures without an audio track and listens for browser-initiated stop events.
- **Feedback-Free Monitoring:** Captured input is routed through a `0`-gain `silentSink` node to the `AnalyserNode` instances so live mic and tab audio can be visualized without speaker feedback or echo.

### 2D & 3D Signal Scope (`AnalyserNode`)
- **Waveform Mode:** Zero-crossing-stabilized time-domain oscilloscope with live `dBFS` readout.
- **Spectrum Mode:** Logarithmic frequency spectrum bars (`30 Hz–16 kHz`) with peak percentage readout.
- **3D Terrain Mode:** Pure **WebGL** `56 × 32` scrolling frequency waterfall mesh with custom GLSL shaders, depth fog, shaded surface + neon wireframe ridges, and a 3D floor stage grid (with an automatic Canvas 2D painter's-order 3D fallback if WebGL is unavailable).
  - **Drag** to orbit/tilt, **scroll** to zoom, and **double-click** or click **Reset View** to reset the camera.
- **Flexible Routing & Efficiency:** Visualize **Mix**, **Synth**, or **Input**, pause/resume at any time, resize smoothly via `ResizeObserver` with HiDPI (`devicePixelRatio`) scaling, and automatically pause `requestAnimationFrame` when idle or hidden.

## Project Structure

```text
.
├── index.html   # Semantic instrument layout, controls, dual 2D/3D canvases, and piano container
├── style.css    # Dark studio theme, custom-styled range sliders, responsive grid, and accessibility rules
├── script.js    # Web Audio engine, MediaDevices capture, Canvas 2D scope, and WebGL 3D terrain renderer
├── .gitignore   # Ignores macOS .DS_Store metadata
└── README.md    # Project overview and usage guide
```

## How to Run

### Option 1: Direct Launch (Synthesizer + Visualizer)
Open `index.html` directly in any modern browser (Chrome, Edge, Firefox, or Safari). Click any piano key, press `Z`–`M` / `Q`–`I`, or click **Enable Audio** to start sound generation.

### Option 2: Local Server (Required for Microphone & Tab Audio Capture)
Browsers generally require a **secure context** (`https://` or `http://localhost`) and explicit user permission for `getUserMedia` and `getDisplayMedia`.

Run any static server from the project folder—for example:

```sh
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080) in Chrome or Edge.

> **Note:** Tab/system audio capture depends on browser and operating system support (best supported on desktop Chromium browsers). Mobile browsers generally do not support `getDisplayMedia` and require microphone capture instead.
