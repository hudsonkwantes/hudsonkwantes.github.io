// Synth 2: the wooden-disc synth. The instrument only: its panel, discs and
// circuits, in its own coordinates. rack.js places it, owns the canvas,
// cables, speaker and sound engine, and can sit it beside synth 1.
//
// Layout traced from thesis/images/circles.png. Same case as synth 1.
//   left    FM voice: carrier freq (largest), fm amount (smallest), mod freq
//   middle  looping envelope: square LFO rate (largest), attack (smallest), release
//   right   VCA: cv amount (small, top) and master gain (large, bottom) add
//           together to set the VCA's level
// The instrument is designed with no visual cues: the discs are plain (greyscale,
// as in thesis/images/play.png) and nothing is printed on the panel. A knob's
// value only appears while it moves.

(window.SYNTH_INSTRUMENTS = window.SYNTH_INSTRUMENTS || {}).synth2 = (kit) => {
    'use strict';

    const { g, circle, drawFrame, drawJacks, LINE_DARK, FONT } = kit;

    // ------------------------------------------------------------------
    // Geometry, to scale with the real instrument (60 panel units = 1 inch)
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
    const W = CASE_W + M * 2;       // this instrument's drawing box
    const H = CASE_H + M * 2;
    const CASE = { CASE_X, CASE_Y, CASE_W, CASE_H, CHEEK, RAIL, PX, PY, PANEL_W, PANEL_H };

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
    ];

    // 'speaker' is the rack's speaker input for this instrument
    const DEFAULT_CABLES = [
        ['fm.out', 'vca.in'],
        ['env.out', 'vca.cv'],
        ['vca.out', 'speaker'],
    ];

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    function reset() {
        KNOBS.forEach((k) => {
            k.value = k.value0;
            k.movedAt = -Infinity;
        });
        KNOBS.forEach(sendKnob);
    }

    // ------------------------------------------------------------------
    // Audio (the rack supplies the shared AudioContext)
    // ------------------------------------------------------------------

    const param = {};       // knob id → function(value)

    function sendKnob(k) {
        if (param[k.id]) param[k.id](k.value);
    }

    // Looping envelope: a square LFO gates an attack/release envelope.
    // Edges are scheduled a little ahead of time from a timer.
    const env = { node: null, rate: 1, attack: 0.01, release: 0.1, high: false, lastEdge: 0, nextEdge: 0 };
    const LOOKAHEAD = 0.2;
    let actx = null;

    function scheduleEnvelope() {
        if (!actx || actx.state !== 'running') return;
        const now = actx.currentTime;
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

    function build({ ctx, inputJack, smooth }) {
        actx = ctx;
        const outNode = {};
        const inNode = {};

        // FM voice: sawtooth carrier, its frequency swept by a sawtooth modulator
        const carrier = ctx.createOscillator();
        carrier.type = 'sawtooth';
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

        KNOBS.forEach(sendKnob);
        return { outNode, inNode };
    }

    // ------------------------------------------------------------------
    // Drawing (wireframe style, matching synth 1)
    // ------------------------------------------------------------------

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

    // A plain greyscale disc in its pocket: no marks. Its value shows in the
    // centre while it moves.
    function drawDisc(k, now, held) {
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

    // Draws the instrument; returns true while a readout is still fading
    function draw(now, held) {
        drawFrame(CASE);
        drawJacks(JACKS);
        let animating = false;
        KNOBS.forEach((k) => {
            if (drawDisc(k, now, k === held)) animating = true;
        });
        return animating;
    }

    // ------------------------------------------------------------------
    // Pointer input (points are in this instrument's coordinates)
    // ------------------------------------------------------------------

    const knobAt = (p) => KNOBS.find((k) => Math.hypot(p.x - k.x, p.y - k.y) <= k.r) || null;
    const angleTo = (k, p) => Math.atan2(p.y - k.y, p.x - k.x);

    const grab = (k, p) => ({ lastAngle: angleTo(k, p) });

    // Spin the disc: follow the pointer's angle around its centre,
    // between the pot's end stops
    function turn(k, st, p) {
        const a = angleTo(k, p);
        let delta = a - st.lastAngle;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        st.lastAngle = a;
        const v = Math.min(1, Math.max(0, k.value + delta / POT_RANGE));
        if (v !== k.value) {
            k.value = v;
            sendKnob(k);
        }
        k.movedAt = performance.now();
    }

    function release(k) {
        k.movedAt = performance.now();   // start the readout fade from release
    }

    return {
        key: 'synth2',
        hint: 'spin the discs · drag between holes to re-patch',
        description: 'eight wooden discs set into pockets in a wooden panel, controlling an FM voice, a looping envelope and a VCA',
        W, H, JACKS, DEFAULT_CABLES,
        reset, build, draw, knobAt, grab, turn, release,
        setHover: () => false,
        debug: { KNOBS, env },
    };
};
