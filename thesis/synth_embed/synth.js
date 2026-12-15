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
    // Geometry (all in "panel units"; the canvas scales to fit)
    // ------------------------------------------------------------------

    const W = 1260;
    const H = 540;
    const PX = 60;              // white panel origin (inside the wooden side strips)
    const PY = 10;
    const PANEL_W = 1000;
    const PANEL_H = 520;

    const BAR_HALF_LEN = 90;    // wooden bar: 180 × 36
    const BAR_HALF_WID = 18;
    const POT_RANGE = rad(300); // rotation travel of each pot

    function rad(d) { return (d * Math.PI) / 180; }
    function at(x, y) { return { x: x + PX, y: y + PY }; }

    // Value → parameter mappings, with readout text
    const oscFreq = (v) => 35 * Math.pow(2, v * 5);            // 35 Hz – 1.1 kHz
    const cutoffFreq = (v) => 40 * Math.pow(2, v * 8);         // 40 Hz – 10 kHz
    const resonanceDb = (v) => v * 26;                          // 0 – 26 dB peak
    const mixLevel = (v) => v * v;                              // audio taper

    const hz = (f) => (f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${Math.round(f)} Hz`);
    const pct = (v) => `${Math.round(v * 100)}%`;

    // angle0: initial bar angle; value0: initial pot value.
    // (A block can sit on its shaft at any angle, so angle and value are independent.)
    const KNOBS = [
        { id: 'osc1', name: 'osc 1', ...at(250, 175), angle0: rad(52), value0: 0.30, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc2', name: 'osc 2', ...at(385, 175), angle0: rad(52), value0: 0.42, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc3', name: 'osc 3', ...at(250, 335), angle0: rad(0), value0: 0.24, fmt: (v) => hz(oscFreq(v)) },
        { id: 'osc4', name: 'osc 4', ...at(385, 335), angle0: rad(90), value0: 0.55, fmt: (v) => hz(oscFreq(v)) },
        { id: 'cutoff', name: 'cutoff', ...at(520, 175), angle0: rad(52), value0: 0.55, fmt: (v) => hz(cutoffFreq(v)) },
        { id: 'res', name: 'resonance', ...at(520, 335), angle0: rad(52), value0: 0.35, fmt: (v) => `${resonanceDb(v).toFixed(1)} dB` },
        { id: 'mix1a', name: 'mixer 1 · in 1', ...at(660, 175), angle0: rad(52), value0: 0.65, fmt: pct },
        { id: 'mix1b', name: 'mixer 1 · in 2', ...at(660, 335), angle0: rad(52), value0: 0.55, fmt: pct },
        { id: 'mix2a', name: 'mixer 2 · in 1', ...at(800, 175), angle0: rad(128), value0: 0.70, fmt: pct },
        { id: 'mix2b', name: 'mixer 2 · in 2', ...at(800, 335), angle0: rad(128), value0: 0.45, fmt: pct },
    ];

    const TOP = 62;
    const BOTTOM = 462;

    const JACKS = [
        { id: 'osc1.out', type: 'out', label: 'out', ...at(285, TOP) },
        { id: 'osc2.out', type: 'out', label: 'out', ...at(350, TOP) },
        { id: 'osc3.out', type: 'out', label: 'out', ...at(285, BOTTOM) },
        { id: 'osc4.out', type: 'out', label: 'out', ...at(350, BOTTOM) },
        { id: 'filter.out', type: 'out', label: 'out', ...at(520, TOP) },
        { id: 'filter.in', type: 'in', label: 'in', ...at(520, BOTTOM) },
        { id: 'mix1.out', type: 'out', label: 'out', ...at(660, TOP) },
        { id: 'mix1.in1', type: 'in', label: 'in 1', ...at(630, BOTTOM) },
        { id: 'mix1.in2', type: 'in', label: 'in 2', ...at(690, BOTTOM) },
        { id: 'mix2.out', type: 'out', label: 'out', ...at(800, TOP) },
        { id: 'mix2.in1', type: 'in', label: 'in 1', ...at(830, BOTTOM) },   // mirrored
        { id: 'mix2.in2', type: 'in', label: 'in 2', ...at(770, BOTTOM) },
        { id: 'speaker', type: 'in', label: '', x: 1190, y: 138 },
    ];

    const GROUPS = [
        { label: 'oscillators', x: PX + 317 },
        { label: 'filter', x: PX + 520 },
        { label: 'mixer 1', x: PX + 660 },
        { label: 'mixer 2', x: PX + 800 },
    ];

    const DEFAULT_CABLES = [
        ['osc1.out', 'mix1.in1'],
        ['osc2.out', 'mix1.in2'],
        ['mix1.out', 'filter.in'],
        ['filter.out', 'mix2.in1'],
        ['osc3.out', 'mix2.in2'],
        ['mix2.out', 'speaker'],
    ];

    const CABLE_COLOURS = ['#222', '#fff'];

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
            k.min = k.angle0 - k.value0 * POT_RANGE;
            k.max = k.min + POT_RANGE;
            k.movedAt = 0;
        });
        cables.slice().forEach(removeCable);
        colourIndex = 0;
        DEFAULT_CABLES.forEach(([a, b]) => addCable(a, b));
        KNOBS.forEach(sendKnob);
        dirty = true;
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

    const PUSH_STEP = rad(0.6);
    const MAX_PUSH_STEPS = 90;
    const DRIVE_STEP = rad(1.5);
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

    function drawCase() {
        const caseH = PANEL_H + PY * 2;

        // Case: pale grey, with a faint trace of wood grain on the side strips
        g.fillStyle = '#efeeeb';
        g.fillRect(0, 0, PX * 2 + PANEL_W, caseH);
        g.strokeStyle = 'rgba(0, 0, 0, 0.06)';
        g.lineWidth = 1;
        [0, PX + PANEL_W].forEach((x) => {
            [0.3, 0.55, 0.8].forEach((f, i) => {
                const gx = x + PX * f;
                g.beginPath();
                g.moveTo(gx, 0);
                g.bezierCurveTo(gx + (i % 2 ? 5 : -5), caseH * 0.35, gx + (i % 2 ? -4 : 4), caseH * 0.7, gx, caseH);
                g.stroke();
            });
        });

        // White panel
        g.fillStyle = '#fff';
        g.fillRect(PX, PY, PANEL_W, PANEL_H);
        g.strokeStyle = '#ddd';
        g.strokeRect(PX + 0.5, PY + 0.5, PANEL_W - 1, PANEL_H - 1);

        // Screws
        g.fillStyle = '#ddd';
        [[18, 18], [PANEL_W - 18, 18], [18, PANEL_H - 18], [PANEL_W - 18, PANEL_H - 18]].forEach(([x, y]) => {
            g.beginPath();
            g.arc(PX + x, PY + y, 3, 0, Math.PI * 2);
            g.fill();
        });

        // Speaker box
        g.fillStyle = '#fff';
        g.fillRect(1135, 40, 110, 130);
        g.strokeStyle = '#ddd';
        g.strokeRect(1135.5, 40.5, 109, 129);
        g.fillStyle = '#ccc';
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 5; c++) {
                g.beginPath();
                g.arc(1160 + c * 15, 82 + r * 12, 2, 0, Math.PI * 2);
                g.fill();
            }
        }

        // Labels
        g.fillStyle = '#888';
        g.font = '14px Arial, Helvetica, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        GROUPS.forEach((grp) => g.fillText(grp.label, grp.x, PY + 24));
        g.fillText('speaker', 1190, 60);

        g.font = '11px Arial, Helvetica, sans-serif';
        g.fillStyle = '#aaa';
        g.textAlign = 'left';
        JACKS.forEach((j) => {
            if (!j.label) return;

            g.fillText(j.label, j.x + 17, j.y + 1);
        });
    }

    function drawJacks() {
        JACKS.forEach((j) => {
            g.beginPath();
            g.arc(j.x, j.y, 11, 0, Math.PI * 2);
            g.fillStyle = '#fff';
            g.fill();
            g.strokeStyle = '#bbb';
            g.lineWidth = 1.5;
            g.stroke();
            g.beginPath();
            g.arc(j.x, j.y, 4.5, 0, Math.PI * 2);
            g.fillStyle = '#222';
            g.fill();
        });
    }

    function drawBar(k) {
        const L = BAR_HALF_LEN;
        const Wd = BAR_HALF_WID;

        g.save();
        g.translate(k.x, k.y);
        g.rotate(k.angle);

        const held = drag && drag.knob === k;

        // Soft shadow
        g.save();
        g.translate(3, 4);
        roundRect(-L, -Wd, L * 2, Wd * 2, 2);
        g.fillStyle = 'rgba(0, 0, 0, 0.07)';
        g.fill();
        g.restore();

        // Block
        roundRect(-L, -Wd, L * 2, Wd * 2, 2);
        g.fillStyle = held ? '#e4e3e0' : '#ecebe8';
        g.fill();

        // Two faint lines of grain
        g.strokeStyle = 'rgba(0, 0, 0, 0.08)';
        g.lineWidth = 1;
        [-6, 7].forEach((y, i) => {
            g.beginPath();
            g.moveTo(-L + 10, y);
            g.bezierCurveTo(-L / 3, y + (i ? 2 : -2), L / 3, y + (i ? -2 : 2), L - 10, y);
            g.stroke();
        });

        // Outline (dark while held)
        roundRect(-L, -Wd, L * 2, Wd * 2, 2);
        g.strokeStyle = held ? '#222' : '#c8c8c8';
        g.lineWidth = held ? 1.5 : 1;
        g.stroke();

        // Shaft
        g.beginPath();
        g.arc(0, 0, 3.5, 0, Math.PI * 2);
        g.fillStyle = '#aaa';
        g.fill();

        g.restore();
    }

    function cablePath(x1, y1, x2, y2) {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = 30 + dist * 0.22;
        g.beginPath();
        g.moveTo(x1, y1);
        g.bezierCurveTo(x1, Math.min(y1 + sag, H - 8), x2, Math.min(y2 + sag, H - 8), x2, y2);
    }

    function drawCable(x1, y1, x2, y2, colour) {
        const light = colour !== '#222';
        g.lineCap = 'round';

        cablePath(x1, y1 + 3, x2, y2 + 3);
        g.strokeStyle = 'rgba(0, 0, 0, 0.06)';
        g.lineWidth = 7;
        g.stroke();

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
            g.beginPath();
            g.arc(x, y, 9, 0, Math.PI * 2);
            g.fillStyle = light ? '#fff' : '#222';
            g.fill();
            g.strokeStyle = light ? '#bbb' : '#222';
            g.lineWidth = 1.5;
            g.stroke();
        });
    }

    function drawReadout(k, alpha) {
        const text = `${k.name} · ${k.fmt(valueOf(k))}`;
        g.font = '14px Arial, Helvetica, sans-serif';
        const w = g.measureText(text).width + 20;
        const h = 26;
        g.globalAlpha = alpha;
        roundRect(k.x - w / 2, k.y - h / 2, w, h, h / 2);
        g.fillStyle = '#222';
        g.fill();
        g.fillStyle = '#fafaf8';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, k.x, k.y + 1);
        g.globalAlpha = 1;
    }

    const READOUT_MS = 1200;

    function draw() {
        const s = canvas.width / W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.clearRect(0, 0, W, H);

        drawCase();
        drawJacks();
        KNOBS.forEach(drawBar);
        cables.forEach((c) => {
            const a = jackById[c.from];
            const b = jackById[c.to];
            drawCable(a.x, a.y, b.x, b.y, c.colour);
        });
        if (drag && drag.kind === 'cable') {
            drawCable(drag.anchor.x, drag.anchor.y, drag.x, drag.y, drag.colour);
        }

        // Readouts: the held knob, the hovered knob, and any knob that just got pushed
        const now = performance.now();
        let animating = false;
        KNOBS.forEach((k) => {
            const held = drag && drag.knob === k;
            const age = now - k.movedAt;
            if (held || hover === k) {
                drawReadout(k, 1);
            } else if (age < READOUT_MS) {
                drawReadout(k, 1 - age / READOUT_MS);
                animating = true;
            }
        });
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

    // Full screen (falls back to opening the demo on its own page, e.g. on iPhone)
    const fsButton = document.getElementById('fullscreen');
    const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
    const canFullscreen = document.fullscreenEnabled || document.webkitFullscreenEnabled;
    const embedded = window.parent !== window;

    if (!canFullscreen && !embedded) fsButton.hidden = true;

    function openOnOwnPage() {
        if (!embedded) return;
        if (soundOn) setSound(false);
        window.open(window.location.href, '_blank');
    }

    fsButton.addEventListener('click', () => {
        if (fsElement()) {
            (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        } else if (canFullscreen) {
            const el = document.documentElement;
            const request = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
            if (request && request.catch) request.catch(openOnOwnPage);
        } else {
            openOnOwnPage();
        }
    });

    ['fullscreenchange', 'webkitfullscreenchange'].forEach((type) => {
        document.addEventListener(type, () => {
            const on = !!fsElement();
            document.body.classList.toggle('synth-full', on);
            fsButton.textContent = on ? 'exit full screen' : 'full screen ⤢';
        });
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
