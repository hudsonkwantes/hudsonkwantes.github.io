// Interactive web version of the second synth: wooden discs in pockets.
//
// Layout traced from thesis/images/circles.png. Same case as synth 1.
//   left    FM voice: carrier freq (largest), fm amount (smallest), mod freq
//   middle  looping envelope: square LFO rate (largest), attack (smallest), release
//   right   VCA: cv amount (small, top) and master gain (large, bottom) add
//           together to set the VCA's level
// The instrument is designed with no visual cues: the discs are plain (greyscale,
// as in thesis/images/play.png) and nothing is printed on the panel. A knob's
// value only appears while it moves.

(() => {
    'use strict';

    // ------------------------------------------------------------------
    // Geometry, to scale with the real instrument (60 panel units = 1 inch;
    // the canvas scales to fit)
    // ------------------------------------------------------------------

    const IN = 60;                  // panel units per inch

    const CHEEK = 1.5 * IN;         // side cheeks: 1.5" wide
    const RAIL = 0.25 * IN;         // top and bottom frame: 0.25"
    const PANEL_W = 13 * IN;        // panel: 13" × 7"
    const PANEL_H = 7 * IN;

    const M = 12;                   // margin around the drawing
    const CASE_X = M;
    const CASE_Y = M;
    const CASE_W = CHEEK * 2 + PANEL_W;
    const CASE_H = RAIL * 2 + PANEL_H;
    const PX = CASE_X + CHEEK;      // panel origin
    const PY = CASE_Y + RAIL;

    const SPK_X = CASE_X + CASE_W + 32;   // speaker box, beside the case
    const SPK_W = 100;
    const SPK_Y = PY + 24;
    const SPK_H = 130;

    // Everything else (including the canvas's aspect ratio) follows from these
    const W = SPK_X + SPK_W + M;
    const H = CASE_H + M * 2;
    document.documentElement.style.setProperty('--synth-ratio', String(W / H));

    const POT_RANGE = rad(300);     // rotation travel of each pot
    const POCKET_GAP = 3;           // disc sits slightly inside its pocket

    function rad(d) { return (d * Math.PI) / 180; }
    // Position in inches from the panel's top-left corner
    function inch(x, y) { return { x: PX + x * IN, y: PY + y * IN }; }

    // Value → parameter mappings, with readout text
    const carrierFreq = (v) => 40 * Math.pow(2, v * 6);         // 40 Hz – 2.6 kHz
    const modFreq = (v) => 0.5 * Math.pow(2, v * 12);           // 0.5 Hz – 2 kHz
    const fmDepth = (v) => v * v * 2000;                        // deviation in Hz
    const lfoRate = (v) => 0.1 * Math.pow(1000, v);             // 0.1 – 100 Hz
    const envTime = (v) => 0.002 * Math.pow(2, v * 10);         // 2 ms – 2 s
    const level = (v) => v * v;                                 // audio taper

    const hz = (f) => (f >= 1000 ? `${(f / 1000).toFixed(2)} kHz`
        : f >= 10 ? `${Math.round(f)} Hz` : `${f.toFixed(2)} Hz`);
    const secs = (t) => (t >= 1 ? `${t.toFixed(2)} s` : `${Math.round(t * 1000)} ms`);
    const pct = (v) => `${Math.round(v * 100)}%`;

    // Disc colours, from the photo of the finished instrument: four tones,
    // two discs each
    const DARK = { fill: '#666666', text: '#fafaf8' };    // carrier, gain
    const MID = { fill: '#a8a8a8', text: '#222' };        // attack, cv amount
    const PALE = { fill: '#d2d1ce', text: '#222' };       // mod freq, release
    const LIGHT = { fill: '#ebeae7', text: '#222' };      // rate, fm amount

    // d: disc diameter in inches. value0: starting value.
    const KNOBS = [
        { id: 'carrier', ...inch(2.28, 2.35), d: 3, shade: DARK, value0: 0.42, fmt: (v) => hz(carrierFreq(v)) },
        { id: 'fmAmount', ...inch(1.51, 5.42), d: 2, shade: LIGHT, value0: 0.30, fmt: pct },
        { id: 'modFreq', ...inch(4.09, 4.70), d: 2.5, shade: PALE, value0: 0.62, fmt: (v) => hz(modFreq(v)) },
        { id: 'rate', ...inch(6.03, 1.99), d: 3, shade: LIGHT, value0: 0.32, fmt: (v) => hz(lfoRate(v)) },
        { id: 'attack', ...inch(8.41, 2.99), d: 1.5, shade: MID, value0: 0.25, fmt: (v) => secs(envTime(v)) },
        { id: 'release', ...inch(7.25, 5.19), d: 2.5, shade: PALE, value0: 0.60, fmt: (v) => secs(envTime(v)) },
        { id: 'cvAmount', ...inch(10.71, 1.54), d: 1.5, shade: MID, value0: 0.85, fmt: pct },
        { id: 'gain', ...inch(10.74, 4.67), d: 3, shade: DARK, value0: 0.15, fmt: pct },
    ];
    KNOBS.forEach((k, i) => {
        k.r = (k.d * IN) / 2;
        k.phase = i * 2.39996;      // spread the discs' grit orientations apart
    });

    // Holes, unlabelled on the instrument
    const JACKS = [
        { id: 'fm.out', type: 'out', ...inch(4.06, 0.90) },      // top-right of the carrier
        { id: 'env.out', type: 'out', ...inch(5.81, 4.00) },     // between rate, release and mod freq
        { id: 'vca.cv', type: 'in', ...inch(9.14, 1.34) },       // left of cv amount
        { id: 'vca.in', type: 'in', ...inch(9.94, 2.70) },       // left side of the VCA
        { id: 'vca.out', type: 'out', ...inch(11.77, 2.63) },    // right side of the VCA
        { id: 'speaker', type: 'in', x: SPK_X + SPK_W / 2, y: SPK_Y + SPK_H - 32 },
    ];

    const DEFAULT_CABLES = [
        ['fm.out', 'vca.in'],
        ['env.out', 'vca.cv'],
        ['vca.out', 'speaker'],
    ];

    const jackById = Object.fromEntries(JACKS.map((j) => [j.id, j]));

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    let cables = [];            // { from: outJackId, to: inJackId }

    function resetState() {
        KNOBS.forEach((k) => {
            k.value = k.value0;
            k.movedAt = -Infinity;
        });
        cables.slice().forEach(removeCable);
        DEFAULT_CABLES.forEach(([a, b]) => addCable(a, b));
        KNOBS.forEach(sendKnob);
        dirty = true;
    }

    // ------------------------------------------------------------------
    // Audio
    // ------------------------------------------------------------------

    let ctx = null;
    let master = null;
    const outNode = {};     // jack id → AudioNode (source)
    const inNode = {};      // jack id → AudioNode (destination)
    const param = {};       // knob id → function(value)
    let soundOn = false;
    let visible = true;

    const MASTER_LEVEL = 0.5;

    // Inputs pass through a tiny delay so feedback patches (e.g. the VCA into
    // its own CV) work like they would on the hardware instead of going silent.
    function inputJack() {
        const d = ctx.createDelay(0.05);
        d.delayTime.value = 0;
        return d;
    }

    // Looping envelope: a square LFO gates an attack/release envelope.
    // Edges are scheduled a little ahead of time from a timer.
    const env = { node: null, rate: 1, attack: 0.01, release: 0.1, high: false, lastEdge: 0, nextEdge: 0 };
    const LOOKAHEAD = 0.2;

    function scheduleEnvelope() {
        if (!ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        if (env.nextEdge < now - 0.05) env.nextEdge = now;     // resumed after a pause
        while (env.nextEdge < now + LOOKAHEAD) {
            const t = env.nextEdge;
            env.high = !env.high;
            // Analog-style RC curves: reach ~95% of the way in the set time
            env.node.offset.setTargetAtTime(env.high ? 1 : 0, t, (env.high ? env.attack : env.release) / 3);
            env.lastEdge = t;
            env.nextEdge = t + 0.5 / env.rate;
        }
    }

    function buildAudio() {
        ctx = new (window.AudioContext || window.webkitAudioContext)();

        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 6;
        limiter.ratio.value = 16;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.2;

        master = ctx.createGain();
        master.gain.value = 0;
        master.connect(limiter).connect(ctx.destination);

        const smooth = (p, value) => p.setTargetAtTime(value, ctx.currentTime, 0.02);

        // FM voice: sine carrier, its frequency swept by a sawtooth modulator
        const carrier = ctx.createOscillator();
        const modulator = ctx.createOscillator();
        modulator.type = 'sawtooth';
        const depth = ctx.createGain();
        const fmOut = ctx.createGain();
        fmOut.gain.value = 0.5;
        modulator.connect(depth).connect(carrier.frequency);
        carrier.connect(fmOut);
        carrier.start();
        modulator.start();

        outNode['fm.out'] = fmOut;
        param.carrier = (v) => smooth(carrier.frequency, carrierFreq(v));
        param.modFreq = (v) => smooth(modulator.frequency, modFreq(v));
        param.fmAmount = (v) => smooth(depth.gain, fmDepth(v));

        // Looping envelope
        env.node = ctx.createConstantSource();
        env.node.offset.value = 0;
        env.node.start();
        env.nextEdge = ctx.currentTime;
        setInterval(scheduleEnvelope, 25);

        outNode['env.out'] = env.node;
        param.rate = (v) => {
            env.rate = lfoRate(v);
            // Apply a new rate straight away rather than after a long slow cycle
            const now = ctx.currentTime;
            env.nextEdge = Math.max(now, Math.min(env.nextEdge, env.lastEdge + 0.5 / env.rate));
        };
        param.attack = (v) => (env.attack = envTime(v));
        param.release = (v) => (env.release = envTime(v));

        // VCA: level = cv amount × CV + master gain. The two knobs add, so
        // cv amount 100% / gain 0 gives only the envelope's shape, gain alone
        // gives a steady level, and both halfway give a pulse on top of a floor.
        const vcaIn = inputJack();
        const vca = ctx.createGain();
        const cvIn = inputJack();
        const cvAmount = ctx.createGain();
        vca.gain.value = 0;
        vcaIn.connect(vca);
        cvIn.connect(cvAmount).connect(vca.gain);

        inNode['vca.in'] = vcaIn;
        inNode['vca.cv'] = cvIn;
        outNode['vca.out'] = vca;
        param.cvAmount = (v) => smooth(cvAmount.gain, v);
        param.gain = (v) => smooth(vca.gain, level(v));

        // Speaker
        inNode.speaker = master;

        KNOBS.forEach(sendKnob);
        cables.forEach(connectCable);
    }

    function sendKnob(k) {
        if (ctx && param[k.id]) param[k.id](k.value);
    }

    function connectCable(c) {
        if (ctx) outNode[c.from].connect(inNode[c.to]);
    }

    function disconnectCable(c) {
        if (!ctx) return;
        try { outNode[c.from].disconnect(inNode[c.to]); } catch (e) { /* already disconnected */ }
    }

    function applyMaster() {
        if (!ctx) return;
        const on = soundOn && visible;
        if (on && ctx.state !== 'running') ctx.resume();
        master.gain.setTargetAtTime(on ? MASTER_LEVEL : 0, ctx.currentTime, 0.06);
        if (!on) {
            setTimeout(() => {
                if (!(soundOn && visible) && ctx.state === 'running') ctx.suspend();
            }, 400);
        }
    }

    function setSound(on) {
        if (on && !ctx) buildAudio();
        soundOn = on;
        applyMaster();
        soundButton.textContent = on ? '■ sound off' : '▶ sound on';
        soundButton.setAttribute('aria-pressed', String(on));
        startButton.hidden = true;
    }

    // ------------------------------------------------------------------
    // Cables
    // ------------------------------------------------------------------

    const cableAt = (jackId) => cables.find((c) => c.from === jackId || c.to === jackId);

    function addCable(a, b) {
        const ja = jackById[a];
        const jb = jackById[b];
        if (!ja || !jb || ja.type === jb.type || cableAt(a) || cableAt(b)) return false;
        const c = { from: ja.type === 'out' ? a : b, to: ja.type === 'out' ? b : a };
        cables.push(c);
        connectCable(c);
        dirty = true;
        return true;
    }

    function removeCable(c) {
        cables = cables.filter((x) => x !== c);
        disconnectCable(c);
        dirty = true;
    }

    // ------------------------------------------------------------------
    // Drawing
    // ------------------------------------------------------------------

    const canvas = document.getElementById('synth');
    const g = canvas.getContext('2d');
    let dirty = true;
    let drag = null;    // { kind: 'knob', knob, lastAngle } | { kind: 'cable', anchor, x, y }

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round((w * H / W) * dpr);
        dirty = true;
    }

    // Wireframe style, matching synth 1
    const LINE_FAINT = '#ccc';      // speaker grille
    const LINE_MID = '#999';        // holes, speaker
    const LINE_DARK = '#222';       // frame, discs
    const FRAME_OUTER = 2;          // line weights for the frame
    const FRAME_INNER = 1.2;
    const FONT = 'Arial, Helvetica, sans-serif';
    const CABLE_ALPHA = 0.55;
    const READOUT_MS = 1200;

    // Sandpaper texture: the disc's tone, covered in fine light and dark grit.
    // Drawn once per tone into a tile (at 2× for sharp grains) and used as a fill.
    const GRAIN_TILE = 160;         // tile size in panel units
    const GRAIN_DENSITY = 1.1;      // grains per square unit

    function seeded(seed) {         // small deterministic PRNG, so the grit never shifts
        return () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function sandpaper(shade, seed) {
        const scale = 2;
        const tile = document.createElement('canvas');
        tile.width = tile.height = GRAIN_TILE * scale;
        const t = tile.getContext('2d');
        t.scale(scale, scale);
        t.fillStyle = shade.fill;
        t.fillRect(0, 0, GRAIN_TILE, GRAIN_TILE);

        const rand = seeded(seed);
        const count = GRAIN_TILE * GRAIN_TILE * GRAIN_DENSITY;
        for (let i = 0; i < count; i++) {
            const light = rand() < 0.5;
            const a = 0.05 + rand() * 0.11;
            t.fillStyle = light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
            const size = 0.3 + rand() * rand() * 0.8;      // fine, even grit
            t.fillRect(rand() * GRAIN_TILE, rand() * GRAIN_TILE, size, size);
        }

        const pattern = g.createPattern(tile, 'repeat');
        pattern.setTransform(new DOMMatrix().scale(1 / scale));
        return pattern;
    }

    [DARK, MID, PALE, LIGHT].forEach((shade, i) => (shade.pattern = sandpaper(shade, 101 + i)));

    function circle(x, y, r) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
    }

    function hairRect(x, y, w, h) {
        g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
    }

    // Light crosshatch across the wooden frame pieces, like a section drawing
    const HATCH_GAP = 7;            // spacing between hatch lines, in panel units

    function hatch(x, y, w, h) {
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.strokeStyle = '#d6d6d6';
        g.lineWidth = 0.75;
        g.beginPath();
        for (let d = -h; d < w + h; d += HATCH_GAP) {
            g.moveTo(x + d, y);
            g.lineTo(x + d + h, y + h);     // one diagonal…
            g.moveTo(x + d + h, y);
            g.lineTo(x + d, y + h);         // …and the other
        }
        g.stroke();
        g.restore();
    }

    function drawCase() {
        // Crosshatch the rails and cheeks
        hatch(CASE_X, CASE_Y, CASE_W, RAIL);
        hatch(CASE_X, PY + PANEL_H, CASE_W, RAIL);
        hatch(CASE_X, PY, CHEEK, PANEL_H);
        hatch(PX + PANEL_W, PY, CHEEK, PANEL_H);

        // Frame: 0.25" rails run the full width along the top and bottom,
        // sitting on top of the side cheeks; then a bold outline around the case
        g.strokeStyle = LINE_DARK;
        g.lineWidth = FRAME_INNER;
        g.strokeRect(CASE_X, CASE_Y, CASE_W, RAIL);
        g.strokeRect(CASE_X, PY + PANEL_H, CASE_W, RAIL);
        g.strokeRect(CASE_X, PY, CHEEK, PANEL_H);
        g.strokeRect(PX + PANEL_W, PY, CHEEK, PANEL_H);
        g.lineWidth = FRAME_OUTER;
        g.strokeRect(CASE_X, CASE_Y, CASE_W, CASE_H);

        // Speaker box (not part of the instrument)
        g.lineWidth = 1;
        g.strokeStyle = LINE_MID;
        hairRect(SPK_X, SPK_Y, SPK_W, SPK_H);
        g.strokeStyle = LINE_FAINT;
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 5; c++) {
                circle(SPK_X + 20 + c * 15, SPK_Y + 42 + r * 12, 2);
                g.stroke();
            }
        }
        g.fillStyle = '#888';
        g.font = `14px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('speaker', SPK_X + SPK_W / 2, SPK_Y + 20);
    }

    function drawJacks() {
        g.strokeStyle = LINE_MID;
        g.lineWidth = 1;
        JACKS.forEach((j) => {
            circle(j.x, j.y, 11);
            g.stroke();
            circle(j.x, j.y, 4.5);
            g.stroke();
        });
    }

    // A plain greyscale disc in its pocket: no marks. Its value shows in the
    // centre while it moves.
    function drawDisc(k, now) {
        const held = drag && drag.knob === k;

        g.strokeStyle = '#bbb';
        g.lineWidth = 1;
        circle(k.x, k.y, k.r);
        g.stroke();

        // The grit turns with the disc (each disc starts at its own random angle)
        g.save();
        g.translate(k.x, k.y);
        g.rotate(k.value * POT_RANGE + k.phase);
        circle(0, 0, k.r - POCKET_GAP);
        g.fillStyle = k.shade.pattern;
        g.fill();
        g.restore();

        circle(k.x, k.y, k.r - POCKET_GAP);
        g.strokeStyle = LINE_DARK;
        g.lineWidth = held ? 2 : 1;
        g.stroke();

        const age = now - k.movedAt;
        const alpha = held ? 1 : Math.max(0, 1 - age / READOUT_MS);
        if (alpha > 0) {
            g.globalAlpha = alpha;
            g.fillStyle = k.shade.text;
            g.font = `13px ${FONT}`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(k.fmt(k.value), k.x, k.y + 1);
            g.globalAlpha = 1;
        }
        return !held && alpha > 0;     // still fading
    }

    function cablePath(x1, y1, x2, y2) {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = 30 + dist * 0.22;
        g.beginPath();
        g.moveTo(x1, y1);
        g.bezierCurveTo(x1, Math.min(y1 + sag, H - 8), x2, Math.min(y2 + sag, H - 8), x2, y2);
    }

    // Black patch cables, slightly see-through so the panel shows past them
    function drawCable(x1, y1, x2, y2) {
        g.globalAlpha = CABLE_ALPHA;
        g.lineCap = 'round';
        cablePath(x1, y1, x2, y2);
        g.strokeStyle = LINE_DARK;
        g.lineWidth = 5;
        g.stroke();

        g.fillStyle = LINE_DARK;
        [[x1, y1], [x2, y2]].forEach(([x, y]) => {
            circle(x, y, 9);
            g.fill();
        });
        g.globalAlpha = 1;
    }

    function draw() {
        const s = canvas.width / W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.clearRect(0, 0, W, H);

        drawCase();
        drawJacks();

        const now = performance.now();
        let animating = false;
        KNOBS.forEach((k) => {
            if (drawDisc(k, now)) animating = true;
        });

        cables.forEach((c) => {
            const a = jackById[c.from];
            const b = jackById[c.to];
            drawCable(a.x, a.y, b.x, b.y);
        });
        if (drag && drag.kind === 'cable') {
            drawCable(drag.anchor.x, drag.anchor.y, drag.x, drag.y);
        }

        return animating;
    }

    function loop() {
        if (dirty) {
            dirty = draw();
        }
        requestAnimationFrame(loop);
    }

    // ------------------------------------------------------------------
    // Pointer input
    // ------------------------------------------------------------------

    function toPanel(e) {
        const r = canvas.getBoundingClientRect();
        return {
            x: ((e.clientX - r.left) * W) / r.width,
            y: ((e.clientY - r.top) * H) / r.height,
            unit: W / r.width,      // panel units per CSS pixel
        };
    }

    function jackAt(p) {
        const radius = Math.max(18, 16 * p.unit);
        let best = null;
        let bestD = radius;
        JACKS.forEach((j) => {
            const d = Math.hypot(p.x - j.x, p.y - j.y);
            if (d < bestD) { best = j; bestD = d; }
        });
        return best;
    }

    const knobAt = (p) => KNOBS.find((k) => Math.hypot(p.x - k.x, p.y - k.y) <= k.r);
    const angleTo = (k, p) => Math.atan2(p.y - k.y, p.x - k.x);

    canvas.addEventListener('pointerdown', (e) => {
        const p = toPanel(e);
        const jack = jackAt(p);

        if (jack) {
            const existing = cableAt(jack.id);
            if (existing) {
                // Pick up this end of the cable
                const otherId = existing.from === jack.id ? existing.to : existing.from;
                removeCable(existing);
                drag = { kind: 'cable', anchor: jackById[otherId], x: p.x, y: p.y };
            } else {
                drag = { kind: 'cable', anchor: jack, x: p.x, y: p.y };
            }
        } else {
            const k = knobAt(p);
            if (!k) return;
            drag = { kind: 'knob', knob: k, lastAngle: angleTo(k, p) };
            canvas.style.cursor = 'grabbing';
        }

        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        dirty = true;
    });

    canvas.addEventListener('pointermove', (e) => {
        const p = toPanel(e);

        if (!drag) {
            canvas.style.cursor = jackAt(p) ? 'pointer' : knobAt(p) ? 'grab' : 'default';
            return;
        }

        if (drag.kind === 'knob') {
            // Spin the disc: follow the pointer's angle around its centre,
            // between the pot's end stops
            const k = drag.knob;
            const a = angleTo(k, p);
            let delta = a - drag.lastAngle;
            if (delta > Math.PI) delta -= Math.PI * 2;
            if (delta < -Math.PI) delta += Math.PI * 2;
            drag.lastAngle = a;
            const v = Math.min(1, Math.max(0, k.value + delta / POT_RANGE));
            if (v !== k.value) {
                k.value = v;
                sendKnob(k);
            }
            k.movedAt = performance.now();
        } else {
            drag.x = p.x;
            drag.y = p.y;
        }
        dirty = true;
    });

    function endDrag(e) {
        if (!drag) return;
        if (drag.kind === 'cable') {
            const target = jackAt(toPanel(e));
            if (target && target !== drag.anchor) addCable(drag.anchor.id, target.id);
        } else {
            drag.knob.movedAt = performance.now();   // start the readout fade from release
        }
        drag = null;
        canvas.style.cursor = 'default';
        dirty = true;
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    // ------------------------------------------------------------------
    // Toolbar, embedding
    // ------------------------------------------------------------------

    const soundButton = document.getElementById('sound');
    const startButton = document.getElementById('start');

    soundButton.addEventListener('click', () => setSound(!soundOn));
    startButton.addEventListener('click', () => setSound(true));
    document.getElementById('reset').addEventListener('click', resetState);

    // "full page": open the demo on its own page in a new tab, silencing it here first.
    // (On its own page the button has nothing to do, so it's hidden.)
    const fsButton = document.getElementById('fullscreen');
    if (window.parent === window) fsButton.hidden = true;
    fsButton.addEventListener('click', () => {
        if (soundOn) setSound(false);
        window.open(window.location.href, '_blank');
    });

    // The thesis page tells us when the demo scrolls out of view
    window.addEventListener('message', (e) => {
        if (e.source !== window.parent || !e.data || typeof e.data.synthVisible !== 'boolean') return;
        visible = e.data.synthVisible;
        applyMaster();
    });

    function reportHeight() {
        if (window.parent === window) return;
        const origin = window.location.origin === 'null' ? '*' : window.location.origin;
        window.parent.postMessage({ synthHeight: Math.ceil(document.body.getBoundingClientRect().height) }, origin);
    }

    if (window.parent === window) document.body.classList.add('synth-standalone');

    new ResizeObserver(() => { resize(); reportHeight(); }).observe(document.body);

    resize();
    resetState();
    loop();

    // For testing in the console
    window.synthDebug = {
        KNOBS, setSound, addCable,
        get cables() { return cables; },
        get ctx() { return ctx; },
        env,
    };
})();
