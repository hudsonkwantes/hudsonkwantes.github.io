// Interactive web version of the wooden-block analog synth.
//
// Panel layout (traced from thesis/images/bed.png): five columns of two knobs.
//   columns 1–2  four sawtooth drone oscillators
//   column 3     resonant low-pass filter (top: cutoff, bottom: resonance)
//   column 4     mixer 1 (top: input 1 level, bottom: input 2 level)
//   column 5     mixer 2 (same, jacks mirrored)
// Each knob is a wooden bar on a pot shaft. Bars are longer than the gap between
// shafts, so turning one can push its neighbours, and that changes their values too.

(() => {
    'use strict';

    // ------------------------------------------------------------------
    // Geometry, to scale with the real instrument (60 panel units = 1 inch;
    // the canvas scales to fit)
    // ------------------------------------------------------------------

    const IN = 60;                  // panel units per inch
    const MM = IN / 25.4;

    const CHEEK = 1.5 * IN;         // wooden side cheeks: 1.5" wide
    const RAIL = 0.25 * IN;         // top and bottom frame: 0.25"
    const PANEL_W = 13 * IN;        // panel: 13" × 7"
    const PANEL_H = 7 * IN;
    const SPACING = 1.75 * IN;      // knob shaft spacing: 1.75"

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

    const BAR_HALF_LEN = (60 * MM) / 2;   // block: 60 mm × 13 mm
    const BAR_HALF_WID = (13 * MM) / 2;
    const POT_RANGE = rad(300); // rotation travel of each pot

    function rad(d) { return (d * Math.PI) / 180; }
    function at(x, y) { return { x: x + PX, y: y + PY }; }

    // Knob grid: five columns × two rows on 1.75" centres, centred on the panel
    const COL = [-2, -1, 0, 1, 2].map((i) => PANEL_W / 2 + i * SPACING);
    const ROW = [PANEL_H / 2 - SPACING / 2, PANEL_H / 2 + SPACING / 2];

    // Value → parameter mappings, with readout text
    const oscFreq = (v) => 35 * Math.pow(2, v * 5);            // 35 Hz – 1.1 kHz
    const cutoffFreq = (v) => 40 * Math.pow(2, v * 8);         // 40 Hz – 10 kHz
    const resonanceDb = (v) => v * 26;                          // 0 – 26 dB peak
    const mixLevel = (v) => v * v;                              // audio taper

    const hz = (f) => (f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${Math.round(f)} Hz`);
    const pct = (v) => `${Math.round(v * 100)}%`;

    // angle0: initial bar angle. value0: roughly the value it should start at;
    // each block reads its value from the printed dial at one end (the "pointer"),
    // and whichever end lands closest to value0 is used. See mountBlock().
    const KNOBS = [
        { id: 'osc1', name: 'freq', ...at(COL[0], ROW[0]), angle0: rad(52), value0: 0.30, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc2', name: 'freq', ...at(COL[1], ROW[0]), angle0: rad(52), value0: 0.42, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc3', name: 'freq', ...at(COL[0], ROW[1]), angle0: rad(0), value0: 0.24, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc4', name: 'freq', ...at(COL[1], ROW[1]), angle0: rad(72), value0: 0.55, fmt: (v) => hz(oscFreq(v)) },
        { id: 'cutoff', name: 'cutoff', ...at(COL[2], ROW[0]), angle0: rad(52), value0: 0.55, fmt: (v) => hz(cutoffFreq(v)) },
        { id: 'res', name: 'resonance', ...at(COL[2], ROW[1]), angle0: rad(52), value0: 0.35, fmt: (v) => `${resonanceDb(v).toFixed(1)} dB` },
        { id: 'mix1a', name: 'level 1', ...at(COL[3], ROW[0]), angle0: rad(63), value0: 0.65, fmt: pct },
        { id: 'mix1b', name: 'level 2', ...at(COL[3], ROW[1]), angle0: rad(63), value0: 0.55, fmt: pct },
        { id: 'mix2a', name: 'level 1', ...at(COL[4], ROW[0]), angle0: rad(129), value0: 0.70, fmt: pct },
        { id: 'mix2b', name: 'level 2', ...at(COL[4], ROW[1]), angle0: rad(129), value0: 0.45, fmt: pct },
    ];

    const TOP = 52;
    const BOTTOM = PANEL_H - 50;
    const OSC_MID = (COL[0] + COL[1]) / 2;

    const JACKS = [
        { id: 'osc1.out', type: 'out', label: 'out', ...at(OSC_MID - 32, TOP) },
        { id: 'osc2.out', type: 'out', label: 'out', ...at(OSC_MID + 32, TOP) },
        { id: 'osc3.out', type: 'out', label: 'out', ...at(OSC_MID - 32, BOTTOM) },
        { id: 'osc4.out', type: 'out', label: 'out', ...at(OSC_MID + 32, BOTTOM) },
        { id: 'filter.out', type: 'out', label: 'out', ...at(COL[2], TOP) },
        { id: 'filter.in', type: 'in', label: 'in', ...at(COL[2], BOTTOM) },
        { id: 'mix1.out', type: 'out', label: 'out', ...at(COL[3], TOP) },
        { id: 'mix1.in1', type: 'in', label: 'in 1', ...at(COL[3] - 30, BOTTOM) },
        { id: 'mix1.in2', type: 'in', label: 'in 2', ...at(COL[3] + 30, BOTTOM) },
        { id: 'mix2.out', type: 'out', label: 'out', ...at(COL[4], BOTTOM) },        // mixer 2 is flipped:
        { id: 'mix2.in1', type: 'in', label: 'in 1', ...at(COL[4] + 30, TOP) },     // inputs on top,
        { id: 'mix2.in2', type: 'in', label: 'in 2', ...at(COL[4] - 30, TOP) },     // output on the bottom
        { id: 'speaker', type: 'in', label: '', x: SPK_X + SPK_W / 2, y: SPK_Y + SPK_H - 32 },
    ];

    const GROUPS = [
        { label: 'oscillators', x: PX + OSC_MID },
        { label: 'filter', x: PX + COL[2] },
        { label: 'mixer 1', x: PX + COL[3] },
        { label: 'mixer 2', x: PX + COL[4] },
    ];

    const DEFAULT_CABLES = [
        ['osc1.out', 'mix1.in1'],
        ['osc2.out', 'mix1.in2'],
        ['mix1.out', 'filter.in'],
        ['filter.out', 'mix2.in1'],
        ['osc3.out', 'mix2.in2'],
        ['mix2.out', 'speaker'],
    ];

    const CABLE_COLOURS = ['#222'];    // all patch cables are black

    const jackById = Object.fromEntries(JACKS.map((j) => [j.id, j]));
    const knobById = Object.fromEntries(KNOBS.map((k) => [k.id, k]));

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    let cables = [];            // { from: outJackId, to: inJackId, colour }
    let colourIndex = 0;

    function resetState() {
        KNOBS.forEach((k) => {
            k.angle = k.angle0;
            mountBlock(k);
            k.movedAt = -Infinity;
        });
        cables.slice().forEach(removeCable);
        colourIndex = 0;
        DEFAULT_CABLES.forEach(([a, b]) => addCable(a, b));
        KNOBS.forEach(sendKnob);
        dirty = true;
    }

    // Printed dial: 300° of travel with the gap at the bottom, starting at
    // 7 o'clock (canvas angles: 0 = pointing right, increasing clockwise).
    const DIAL_MIN = rad(120);
    const DIAL_TICKS = 11;          // 0, 10%, … 100%

    // Pick the block's pointer end and set the pot's travel to match the dial
    function mountBlock(k) {
        let best = null;
        for (const flip of [0, Math.PI]) {
            let p = (k.angle0 + flip - DIAL_MIN) % (Math.PI * 2);
            if (p < 0) p += Math.PI * 2;
            if (p > POT_RANGE) continue;        // this end points into the gap
            const v = p / POT_RANGE;
            if (!best || Math.abs(v - k.value0) < Math.abs(best.v - k.value0)) best = { flip, v };
        }
        k.flip = best.flip;
        k.min = k.angle0 - best.v * POT_RANGE;
        k.max = k.min + POT_RANGE;
    }

    const valueOf = (k) => Math.min(1, Math.max(0, (k.angle - k.min) / POT_RANGE));

    // ------------------------------------------------------------------
    // Collision: wooden bars as oriented rectangles (separating axis test)
    // ------------------------------------------------------------------

    function axes(k) {
        const c = Math.cos(k.angle);
        const s = Math.sin(k.angle);
        return [{ x: c, y: s }, { x: -s, y: c }];
    }

    function penetration(a, b) {
        const [ua, va] = axes(a);
        const [ub, vb] = axes(b);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        let min = Infinity;

        for (const n of [ua, va, ub, vb]) {
            const ra = BAR_HALF_LEN * Math.abs(ua.x * n.x + ua.y * n.y) + BAR_HALF_WID * Math.abs(va.x * n.x + va.y * n.y);
            const rb = BAR_HALF_LEN * Math.abs(ub.x * n.x + ub.y * n.y) + BAR_HALF_WID * Math.abs(vb.x * n.x + vb.y * n.y);
            const overlap = ra + rb - Math.abs(dx * n.x + dy * n.y);
            if (overlap <= 0) return 0;
            if (overlap < min) min = overlap;
        }
        return min;
    }

    const PUSH_STEP = rad(0.3);
    const DRIVE_STEP = rad(1.5);
    // A pushed block may turn at most this many times as far as the block
    // pushing it. If it would have to swing further (e.g. a block pushed
    // end-on, or near its shaft), it jams instead of jumping out of the way.
    const MAX_PUSH_RATIO = 3;
    const MAX_PUSH_STEPS = Math.ceil((DRIVE_STEP * MAX_PUSH_RATIO) / PUSH_STEP);
    const EPS = 0.01;

    // Rotate `q` (one step at a time) until it no longer overlaps `p`.
    function pushAway(q, p) {
        let pen = penetration(p, q);
        if (pen <= EPS) return true;

        // Pick the direction that relieves the overlap
        const start = q.angle;
        const tryAngle = (a) => {
            if (a < q.min || a > q.max) return Infinity;
            q.angle = a;
            const r = penetration(p, q);
            q.angle = start;
            return r;
        };
        const plus = tryAngle(start + PUSH_STEP);
        const minus = tryAngle(start - PUSH_STEP);
        if (plus === Infinity && minus === Infinity) return false;
        const dir = plus <= minus ? 1 : -1;

        for (let i = 0; i < MAX_PUSH_STEPS; i++) {
            const next = q.angle + dir * PUSH_STEP;
            if (next < q.min || next > q.max) return false;   // pot end stop: jammed
            q.angle = next;
            pen = penetration(p, q);
            if (pen <= EPS) return true;
        }
        return false;
    }

    // Turn `driven` to `angle`, pushing any bars in the way (and bars those push).
    // If something jams, nothing moves and this returns false.
    function moveKnob(driven, angle) {
        const snapshot = KNOBS.map((k) => k.angle);
        driven.angle = angle;

        const locked = new Set([driven]);
        for (let round = 0; round < 40; round++) {
            let changed = false;

            for (const p of locked) {
                for (const q of KNOBS) {
                    if (q === p || penetration(p, q) <= EPS) continue;

                    if (locked.has(q) || !pushAway(q, p)) {
                        KNOBS.forEach((k, i) => (k.angle = snapshot[i]));
                        return false;
                    }
                    locked.add(q);
                    changed = true;
                }
            }
            if (!changed) break;
        }

        const now = performance.now();
        KNOBS.forEach((k, i) => {
            if (k.angle !== snapshot[i]) {
                k.movedAt = now;
                sendKnob(k);
            }
        });
        return true;
    }

    function turnToward(k, target) {
        let guard = 0;
        while (Math.abs(target - k.angle) > 1e-4 && guard++ < 200) {
            const diff = target - k.angle;
            let next = k.angle + Math.max(-DRIVE_STEP, Math.min(DRIVE_STEP, diff));
            next = Math.max(k.min, Math.min(k.max, next));
            if (next === k.angle || !moveKnob(k, next)) return false;
        }
        return true;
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

    function saturator(drive) {
        const shaper = ctx.createWaveShaper();
        const n = 2048;
        const curve = new Float32Array(n);
        for (let i = 0; i < n; i++) {
            const x = (i / (n - 1)) * 2 - 1;
            curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
        }
        shaper.curve = curve;
        shaper.oversample = '2x';
        return shaper;
    }

    // Each input passes through a tiny delay so feedback patches (e.g. a mixer
    // into itself) work like they would on the hardware instead of going silent.
    function inputJack() {
        const d = ctx.createDelay(0.05);
        d.delayTime.value = 0;
        return d;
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

        // Oscillators: sawtooth drones with slow analog-style drift
        ['osc1', 'osc2', 'osc3', 'osc4'].forEach((id) => {
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';

            const drift = ctx.createOscillator();
            drift.frequency.value = 0.05 + Math.random() * 0.2;
            const driftDepth = ctx.createGain();
            driftDepth.gain.value = 4;                 // cents
            drift.connect(driftDepth).connect(osc.detune);

            const level = ctx.createGain();
            level.gain.value = 0.3;
            osc.connect(level);
            osc.start();
            drift.start();

            outNode[`${id}.out`] = level;
            param[id] = (v) => smooth(osc.frequency, oscFreq(v));
        });

        // Resonant low-pass filter
        const filterIn = inputJack();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        const filterSat = saturator(1.6);
        const filterOut = ctx.createGain();
        filterOut.gain.value = 0.8;
        filterIn.connect(filter).connect(filterSat).connect(filterOut);

        inNode['filter.in'] = filterIn;
        outNode['filter.out'] = filterOut;
        param.cutoff = (v) => smooth(filter.frequency, cutoffFreq(v));
        param.res = (v) => smooth(filter.Q, resonanceDb(v));

        // Two 2-input mixers
        ['mix1', 'mix2'].forEach((id) => {
            const sum = ctx.createGain();
            const sat = saturator(1.3);
            const out = ctx.createGain();
            sum.connect(sat).connect(out);

            ['1', '2'].forEach((n) => {
                const jack = inputJack();
                const level = ctx.createGain();
                jack.connect(level).connect(sum);
                inNode[`${id}.in${n}`] = jack;
                param[`${id}${n === '1' ? 'a' : 'b'}`] = (v) => smooth(level.gain, mixLevel(v));
            });

            outNode[`${id}.out`] = out;
        });

        // Speaker
        inNode.speaker = master;

        KNOBS.forEach(sendKnob);
        cables.forEach(connectCable);
    }

    function sendKnob(k) {
        if (ctx && param[k.id]) param[k.id](valueOf(k));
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
        const c = {
            from: ja.type === 'out' ? a : b,
            to: ja.type === 'out' ? b : a,
            colour: CABLE_COLOURS[colourIndex++ % CABLE_COLOURS.length],
        };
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
    let drag = null;    // { kind: 'knob', knob, lastAngle, target } | { kind: 'cable', anchor, colour, x, y }
    let hover = null;   // knob under the pointer (for readout)

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round((w * H / W) * dpr);
        dirty = true;
    }

    function roundRect(x, y, w, h, r) {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    }

    // Wireframe style: no fills, no texture, just lines
    const LINE_FAINT = '#ccc';      // screws, speaker grille
    const LINE_MID = '#999';        // jacks, speaker
    const LINE_DARK = '#222';       // frame, blocks
    const FRAME_OUTER = 2;          // line weights for the frame
    const FRAME_INNER = 1.2;
    const FONT = 'Arial, Helvetica, sans-serif';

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

        // Screws
        g.lineWidth = 1;
        g.strokeStyle = LINE_FAINT;
        [[18, 18], [PANEL_W - 18, 18], [18, PANEL_H - 18], [PANEL_W - 18, PANEL_H - 18]].forEach(([x, y]) => {
            circle(PX + x, PY + y, 3);
            g.stroke();
        });

        // Speaker box
        g.strokeStyle = LINE_MID;
        hairRect(SPK_X, SPK_Y, SPK_W, SPK_H);
        g.strokeStyle = LINE_FAINT;
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 5; c++) {
                circle(SPK_X + 20 + c * 15, SPK_Y + 42 + r * 12, 2);
                g.stroke();
            }
        }

        // Labels
        g.fillStyle = '#888';
        g.font = `14px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        GROUPS.forEach((grp) => g.fillText(grp.label, grp.x, PY + 24));
        g.fillText('speaker', SPK_X + SPK_W / 2, SPK_Y + 20);

        g.font = `11px ${FONT}`;
        g.fillStyle = '#aaa';
        g.textAlign = 'left';
        JACKS.forEach((j) => {
            if (j.label) g.fillText(j.label, j.x + 17, j.y + 1);
        });
    }

    function drawDials() {
        const R = 44;                       // arc radius; fits inside the 1.75" spacing
        g.strokeStyle = '#bbb';
        g.lineWidth = 1;
        g.lineCap = 'butt';
        KNOBS.forEach((k) => {
            g.beginPath();
            g.arc(k.x, k.y, R, DIAL_MIN, DIAL_MIN + POT_RANGE);
            g.stroke();
            for (let i = 0; i < DIAL_TICKS; i++) {
                const a = DIAL_MIN + (i / (DIAL_TICKS - 1)) * POT_RANGE;
                const major = i === 0 || i === DIAL_TICKS - 1 || i === (DIAL_TICKS - 1) / 2;
                const r2 = R + (major ? 8 : 4);
                g.beginPath();
                g.moveTo(k.x + Math.cos(a) * R, k.y + Math.sin(a) * R);
                g.lineTo(k.x + Math.cos(a) * r2, k.y + Math.sin(a) * r2);
                g.stroke();
            }
        });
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

    const BLOCK_FILL = '#ecebe8';     // light grey blocks

    function drawBar(k) {
        const L = BAR_HALF_LEN;
        const Wd = BAR_HALF_WID;
        const held = drag && drag.knob === k;

        g.save();
        g.translate(k.x, k.y);
        g.rotate(k.angle);

        // Pointer end faces +x
        if (k.flip) g.rotate(Math.PI);

        // Block: light grey (it hides the dial under it), outline heavier while held
        roundRect(-L, -Wd, L * 2, Wd * 2, 1.5);
        g.fillStyle = BLOCK_FILL;
        g.fill();
        g.strokeStyle = LINE_DARK;
        g.lineWidth = held ? 2 : 1;
        g.stroke();

        // Pointer: a small open circle at the end that reads the dial
        circle(L - 9, 0, 3);
        g.lineWidth = 1;
        g.stroke();

        g.restore();
    }

    function cablePath(x1, y1, x2, y2) {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = 30 + dist * 0.22;
        g.beginPath();
        g.moveTo(x1, y1);
        g.bezierCurveTo(x1, Math.min(y1 + sag, H - 8), x2, Math.min(y2 + sag, H - 8), x2, y2);
    }

    // Black and white patch cables (white ones get a grey edge so they show)
    const CABLE_ALPHA = 0.55;

    function drawCable(x1, y1, x2, y2, colour) {
        const light = colour !== '#222';
        g.lineCap = 'round';
        g.globalAlpha = CABLE_ALPHA;        // see-through, so the panel shows past them

        if (light) {
            cablePath(x1, y1, x2, y2);
            g.strokeStyle = '#bbb';
            g.lineWidth = 6;
            g.stroke();
        }
        cablePath(x1, y1, x2, y2);
        g.strokeStyle = light ? '#fff' : '#222';
        g.lineWidth = light ? 4 : 5;
        g.stroke();

        // Plugs
        [[x1, y1], [x2, y2]].forEach(([x, y]) => {
            circle(x, y, 9);
            g.fillStyle = light ? '#fff' : '#222';
            g.fill();
            if (light) {                    // black plugs need no outline (it would double up)
                g.strokeStyle = '#bbb';
                g.lineWidth = 1.5;
                g.stroke();
            }
        });
        g.globalAlpha = 1;
    }

    // Printed panel labels with live values: above the dial on the top row,
    // below it on the bottom row. The value darkens while its knob is moving.
    function drawLabel(k, active) {
        const top = k.y < PY + PANEL_H / 2;
        const nameY = top ? k.y - 80 : k.y + 66;
        const valueY = nameY + 14;

        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = 4;
        g.strokeStyle = '#fafaf8';      // halo, so text stays legible over block edges

        g.font = `11px ${FONT}`;
        g.strokeText(k.name, k.x, nameY);
        g.fillStyle = '#999';
        g.fillText(k.name, k.x, nameY);

        const value = k.fmt(valueOf(k));
        g.font = `12px ${FONT}`;
        g.strokeText(value, k.x, valueY);
        g.fillStyle = active ? '#222' : '#777';
        g.fillText(value, k.x, valueY);
    }

    const READOUT_MS = 1200;

    function draw() {
        const s = canvas.width / W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.clearRect(0, 0, W, H);

        drawCase();
        drawDials();
        drawJacks();
        KNOBS.forEach(drawBar);

        // Labels: a value counts as active while held, hovered, or just pushed
        const now = performance.now();
        let animating = false;
        KNOBS.forEach((k) => {
            const recent = now - k.movedAt < READOUT_MS;
            if (recent) animating = true;
            drawLabel(k, (drag && drag.knob === k) || hover === k || recent);
        });

        cables.forEach((c) => {
            const a = jackById[c.from];
            const b = jackById[c.to];
            drawCable(a.x, a.y, b.x, b.y, c.colour);
        });
        if (drag && drag.kind === 'cable') {
            drawCable(drag.anchor.x, drag.anchor.y, drag.x, drag.y, drag.colour);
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

    function knobAt(p) {
        const slop = Math.max(0, 8 * p.unit - BAR_HALF_WID);
        for (let i = KNOBS.length - 1; i >= 0; i--) {
            const k = KNOBS[i];
            const [u, v] = axes(k);
            const dx = p.x - k.x;
            const dy = p.y - k.y;
            if (Math.abs(dx * u.x + dy * u.y) <= BAR_HALF_LEN + slop && Math.abs(dx * v.x + dy * v.y) <= BAR_HALF_WID + slop) {
                return k;
            }
        }
        return null;
    }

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
                drag = { kind: 'cable', anchor: jackById[otherId], colour: existing.colour, x: p.x, y: p.y };
            } else {
                drag = { kind: 'cable', anchor: jack, colour: CABLE_COLOURS[colourIndex % CABLE_COLOURS.length], x: p.x, y: p.y };
            }
        } else {
            const k = knobAt(p);
            if (!k) return;
            drag = { kind: 'knob', knob: k, lastAngle: angleTo(k, p), target: k.angle };
            canvas.style.cursor = 'grabbing';
        }

        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        dirty = true;
    });

    canvas.addEventListener('pointermove', (e) => {
        const p = toPanel(e);

        if (!drag) {
            const k = jackAt(p) ? null : knobAt(p);
            canvas.style.cursor = jackAt(p) ? 'pointer' : k ? 'grab' : 'default';
            if (k !== hover && e.pointerType === 'mouse') {
                hover = k;
                dirty = true;
            }
            return;
        }

        if (drag.kind === 'knob') {
            const k = drag.knob;
            const a = angleTo(k, p);
            let delta = a - drag.lastAngle;
            if (delta > Math.PI) delta -= Math.PI * 2;
            if (delta < -Math.PI) delta += Math.PI * 2;
            drag.lastAngle = a;
            drag.target = Math.max(k.min, Math.min(k.max, drag.target + delta));

            if (!turnToward(k, drag.target)) {
                drag.target = k.angle;   // jammed: stop here so reversing works at once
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
            else colourIndex++;   // dropped: cable removed, next one gets a fresh colour
        }
        drag = null;
        canvas.style.cursor = 'default';
        dirty = true;
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => {
        if (hover) { hover = null; dirty = true; }
    });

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

    // The thesis page tells us when the demo scrolls out of view, so the drone
    // doesn't follow visitors down the page.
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
        KNOBS, penetration, moveKnob, turnToward, setSound, addCable, valueOf,
        get cables() { return cables; },
        get ctx() { return ctx; },
    };
})();
