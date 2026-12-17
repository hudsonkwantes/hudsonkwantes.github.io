// The rack: one canvas, one sound engine, the patch cables and a shared
// speaker, holding synth 1, synth 2 or both. Each instrument (synth1.js,
// synth2.js) draws and sounds only itself, in its own coordinates; the rack
// places them, so a cable can run from one to the other.
//
// Views come from the address: #synth1, #synth2 or #both. Switching keeps
// every setting and cable. A cable only plays while both its ends are on
// screen: in a single view, cables to the other instrument are parked (and
// a parked cable makes way if you plug something else into its jack).

(() => {
    'use strict';

    const embedded = window.parent !== window;
    const canvas = document.getElementById('synth');
    const g = canvas.getContext('2d');

    // ------------------------------------------------------------------
    // Drawing kit, shared with the instruments
    // ------------------------------------------------------------------

    const LINE_FAINT = '#ccc';      // screws, speaker grille
    const LINE_MID = '#999';        // jacks, speaker
    const LINE_DARK = '#222';       // frame, blocks, discs, cables
    const FRAME_OUTER = 2;          // line weights for the frame
    const FRAME_INNER = 1.2;
    const FONT = 'Arial, Helvetica, sans-serif';
    const HATCH_GAP = 7;            // spacing between hatch lines, in panel units

    function circle(x, y, r) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
    }

    function hairRect(x, y, w, h) {
        g.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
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

    // Light crosshatch across the wooden frame pieces, like a section drawing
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

    // The wooden case both instruments share
    function drawFrame(c) {
        // Crosshatch the rails and cheeks
        hatch(c.CASE_X, c.CASE_Y, c.CASE_W, c.RAIL);
        hatch(c.CASE_X, c.PY + c.PANEL_H, c.CASE_W, c.RAIL);
        hatch(c.CASE_X, c.PY, c.CHEEK, c.PANEL_H);
        hatch(c.PX + c.PANEL_W, c.PY, c.CHEEK, c.PANEL_H);

        // Frame: 0.25" rails run the full width along the top and bottom,
        // sitting on top of the side cheeks; then a bold outline around the case
        g.strokeStyle = LINE_DARK;
        g.lineWidth = FRAME_INNER;
        g.strokeRect(c.CASE_X, c.CASE_Y, c.CASE_W, c.RAIL);
        g.strokeRect(c.CASE_X, c.PY + c.PANEL_H, c.CASE_W, c.RAIL);
        g.strokeRect(c.CASE_X, c.PY, c.CHEEK, c.PANEL_H);
        g.strokeRect(c.PX + c.PANEL_W, c.PY, c.CHEEK, c.PANEL_H);
        g.lineWidth = FRAME_OUTER;
        g.strokeRect(c.CASE_X, c.CASE_Y, c.CASE_W, c.CASE_H);
    }

    function drawJacks(jacks) {
        g.strokeStyle = LINE_MID;
        g.lineWidth = 1;
        jacks.forEach((j) => {
            circle(j.x, j.y, 11);
            g.stroke();
            circle(j.x, j.y, 4.5);
            g.stroke();
        });
    }

    const kit = { g, circle, hairRect, roundRect, hatch, drawFrame, drawJacks, LINE_FAINT, LINE_MID, LINE_DARK, FONT };

    const ORDER = ['synth1', 'synth2'];
    const inst = {};
    ORDER.forEach((key) => (inst[key] = window.SYNTH_INSTRUMENTS[key](kit)));

    // ------------------------------------------------------------------
    // Layout: where each instrument and the speaker sit, per view
    // ------------------------------------------------------------------

    const VIEWS = ['synth1', 'synth2', 'both'];
    const GAP = 24;                 // between the two instruments' drawing boxes
    const SPK_H = 84;
    const SPK_GAP = 16;             // between the instruments and the speaker
    const M = 12;
    const SPEAKER_IN = { synth1: 'speaker/in1', synth2: 'speaker/in2' };

    let view = 'synth1';
    let L = null;                   // current layout
    let jackMap = {};               // id → { id, type, x, y } for the jacks on screen

    const shown = () => (view === 'both' ? ORDER : [view]);

    // "both" always stacks the two instruments, one above the other
    function layoutFor(v) {
        const a = inst.synth1;      // both instruments share the same case size
        const place = {};
        let w;
        let bottom;
        if (v !== 'both') {
            place[v] = { x: 0, y: 0 };
            w = a.W;
            bottom = a.H;
        } else {
            place.synth1 = { x: 0, y: 0 };
            place.synth2 = { x: 0, y: a.H + GAP };
            w = a.W;
            bottom = a.H * 2 + GAP;
        }

        // Speaker: grille on the left, sound switch in the middle, one input
        // jack per instrument shown on the right
        const ins = v === 'both' ? ['speaker/in1', 'speaker/in2'] : [SPEAKER_IN[v]];
        const sw = ins.length > 1 ? 360 : 300;
        const spk = { x: (w - sw) / 2, y: bottom + SPK_GAP, w: sw, h: SPK_H };
        spk.btn = { x: spk.x + 168, y: spk.y + SPK_H / 2 };
        spk.jacks = ins.map((id, i) => ({
            id, type: 'in',
            x: spk.x + sw - 34 - (ins.length - 1 - i) * 46,
            y: spk.y + SPK_H / 2,
            label: ins.length > 1 ? String(i + 1) : '',
        }));

        return { view: v, place, spk, W: w, H: spk.y + SPK_H + M };
    }

    function relayout() {
        if (L && L.view === view) return;
        L = layoutFor(view);

        jackMap = {};
        shown().forEach((key) => {
            const pl = L.place[key];
            inst[key].JACKS.forEach((j) => {
                const id = `${key}/${j.id}`;
                jackMap[id] = { id, type: j.type, x: pl.x + j.x, y: pl.y + j.y };
            });
        });
        L.spk.jacks.forEach((j) => (jackMap[j.id] = j));

        // Aspect ratio, and the widest it may draw (the same scale cap for every view)
        const root = document.documentElement.style;
        root.setProperty('--synth-ratio', String(L.W / L.H));
        root.setProperty('--synth-cap', `${Math.round((L.W * 1200) / inst.synth1.W)}px`);

        soundButton.style.left = `${(L.spk.btn.x / L.W) * 100}%`;
        soundButton.style.top = `${(L.spk.btn.y / L.H) * 100}%`;
        syncAudio();
        resize();
    }

    // ------------------------------------------------------------------
    // Cables (ids are "instrument/jack", e.g. "synth1/osc1.out", "speaker/in1")
    // ------------------------------------------------------------------

    const JACK_TYPE = { 'speaker/in1': 'in', 'speaker/in2': 'in' };
    ORDER.forEach((key) => inst[key].JACKS.forEach((j) => (JACK_TYPE[`${key}/${j.id}`] = j.type)));

    let cables = [];                // { from: out id, to: in id, on: connected in the audio graph }

    const isActive = (c) => c.from in jackMap && c.to in jackMap;
    const touches = (c, id) => c.from === id || c.to === id;
    const cableAt = (id) => cables.find((c) => isActive(c) && touches(c, id));

    function addCable(a, b) {
        const ta = JACK_TYPE[a];
        const tb = JACK_TYPE[b];
        if (!ta || !tb || ta === tb || cableAt(a) || cableAt(b)) return false;
        // A cable parked out of view gives up its jack
        cables.filter((c) => !isActive(c) && (touches(c, a) || touches(c, b))).forEach(removeCable);
        cables.push({ from: ta === 'out' ? a : b, to: ta === 'out' ? b : a, on: false });
        syncAudio();
        dirty = true;
        return true;
    }

    function removeCable(c) {
        cables = cables.filter((x) => x !== c);
        if (c.on) disconnect(c);
        dirty = true;
    }

    // ------------------------------------------------------------------
    // Patches: cable sets to start from. Knobs stay where they are, as when
    // re-patching the real instruments. Each lists the instruments it needs,
    // and only the patches for what's on screen are offered.
    // ------------------------------------------------------------------

    const s1 = (j) => `synth1/${j}`;
    const s2 = (j) => `synth2/${j}`;

    const PATCHES = [
        { name: 'drone', uses: ['synth1'], cables: [
            [s1('osc1.out'), s1('mix1.in1')], [s1('osc2.out'), s1('mix1.in2')],
            [s1('mix1.out'), s1('filter.in')], [s1('filter.out'), s1('mix2.in1')],
            [s1('osc3.out'), s1('mix2.in2')], [s1('mix2.out'), 'speaker/in1'],
        ] },
        { name: 'all through the filter', uses: ['synth1'], cables: [
            [s1('osc1.out'), s1('mix1.in1')], [s1('osc2.out'), s1('mix1.in2')],
            [s1('mix1.out'), s1('mix2.in1')], [s1('osc4.out'), s1('mix2.in2')],
            [s1('mix2.out'), s1('filter.in')], [s1('filter.out'), 'speaker/in1'],
        ] },
        { name: 'pulse', uses: ['synth2'], cables: [
            [s2('fm.out'), s2('vca.in')], [s2('env.out'), s2('vca.cv')], [s2('vca.out'), 'speaker/in2'],
        ] },
        { name: 'open voice', uses: ['synth2'], cables: [
            [s2('fm.out'), 'speaker/in2'],
        ] },
        { name: 'side by side', uses: ['synth1', 'synth2'], cables: [
            [s1('osc1.out'), s1('mix1.in1')], [s1('osc2.out'), s1('mix1.in2')],
            [s1('mix1.out'), s1('filter.in')], [s1('filter.out'), s1('mix2.in1')],
            [s1('osc3.out'), s1('mix2.in2')], [s1('mix2.out'), 'speaker/in1'],
            [s2('fm.out'), s2('vca.in')], [s2('env.out'), s2('vca.cv')], [s2('vca.out'), 'speaker/in2'],
        ] },
        // The envelope mixed with an oscillator drives the VCA; the FM voice
        // runs through synth 1's filter into it
        { name: 'fm through the filter', uses: ['synth1', 'synth2'], cables: [
            [s2('env.out'), s1('mix1.in1')], [s1('osc1.out'), s1('mix1.in2')],
            [s1('mix1.out'), s2('vca.cv')],
            [s2('fm.out'), s1('filter.in')], [s1('filter.out'), s2('vca.in')],
            [s2('vca.out'), 'speaker/in2'],
        ] },
        // Synth 2's envelope gives synth 1's drone a rhythm
        { name: 'gated drone', uses: ['synth1', 'synth2'], cables: [
            [s1('osc1.out'), s1('mix1.in1')], [s1('osc2.out'), s1('mix1.in2')],
            [s1('mix1.out'), s1('filter.in')], [s1('filter.out'), s1('mix2.in1')],
            [s1('osc3.out'), s1('mix2.in2')], [s1('mix2.out'), s2('vca.in')],
            [s2('env.out'), s2('vca.cv')], [s2('vca.out'), 'speaker/in2'],
        ] },
        // The FM voice joins the drone; an oscillator pulses underneath
        { name: 'fm in the mix', uses: ['synth1', 'synth2'], cables: [
            [s2('fm.out'), s1('mix1.in1')], [s1('osc1.out'), s1('mix1.in2')],
            [s1('mix1.out'), s1('filter.in')], [s1('filter.out'), s1('mix2.in1')],
            [s1('osc4.out'), s1('mix2.in2')], [s1('mix2.out'), 'speaker/in1'],
            [s1('osc3.out'), s2('vca.in')], [s2('env.out'), s2('vca.cv')], [s2('vca.out'), 'speaker/in2'],
        ] },
    ];

    const patchesForView = () => PATCHES.filter((pt) =>
        pt.uses.length === shown().length && pt.uses.every((k) => shown().includes(k)));

    const sig = (list) => list.map(([a, b]) => [a, b].sort().join('>')).sort().join('|');
    let randomSig = null;

    // Which patch is on screen now: a named one, the last random one, or 'your patch'
    function currentPatchName() {
        const now = sig(cables.filter(isActive).map((c) => [c.from, c.to]));
        const hit = patchesForView().find((pt) => sig(pt.cables) === now);
        if (hit) return hit.name;
        return now === randomSig ? 'random' : 'your patch';
    }

    // Swap the cables on screen for a new set; cables parked out of view stay
    function applyCables(list) {
        cables.filter(isActive).forEach(removeCable);
        list.forEach(([a, b]) => {
            // A parked cable on one of these jacks gives way
            cables.filter((c) => touches(c, a) || touches(c, b)).forEach(removeCable);
            addCable(a, b);
        });
        dirty = true;
    }

    function nextPatch() {
        const list = patchesForView();
        const i = list.findIndex((pt) => pt.name === currentPatchName());
        applyCables(list[(i + 1) % list.length].cables);
    }

    const shuffle = (arr) => {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    };

    // A random patch that always reaches the speaker: work back from the
    // speaker input(s), feeding each input from a free module or source
    function randomPatch() {
        const has = (k) => shown().includes(k);
        const used = new Set();
        const out = [];
        const connect = (from, to) => { used.add(from); out.push([from, to]); };

        const sources = [];
        const procs = [];
        if (has('synth1')) {
            sources.push(s1('osc1.out'), s1('osc2.out'), s1('osc3.out'), s1('osc4.out'));
            procs.push({ out: s1('filter.out'), ins: [s1('filter.in')] });
            procs.push({ out: s1('mix1.out'), ins: [s1('mix1.in1'), s1('mix1.in2')], mixer: true });
            procs.push({ out: s1('mix2.out'), ins: [s1('mix2.in1'), s1('mix2.in2')], mixer: true });
        }
        if (has('synth2')) {
            sources.push(s2('fm.out'));
            procs.push({ out: s2('vca.out'), ins: [s2('vca.in')], cv: s2('vca.cv') });
        }
        const env = has('synth2') ? s2('env.out') : null;
        const freeSource = () => shuffle(sources).find((s) => !used.has(s));
        const freeProcs = () => procs.filter((p) => !used.has(p.out));

        function feedCv(input) {
            const mixer = shuffle(freeProcs().filter((p) => p.mixer))[0];
            if (env && !used.has(env)) {
                // The envelope alone, or mixed with an oscillator
                if (mixer && Math.random() < 0.4) {
                    const osc = freeSource();
                    if (osc) {
                        connect(mixer.out, input);
                        connect(env, mixer.ins[0]);
                        connect(osc, mixer.ins[1]);
                        return;
                    }
                }
                connect(env, input);
                return;
            }
            const s = freeSource();
            if (s) connect(s, input);
        }

        function feed(input, depth) {
            const avail = freeProcs();
            if (avail.length && freeSource() && Math.random() < 0.8 - depth * 0.3) {
                const p = avail[Math.floor(Math.random() * avail.length)];
                connect(p.out, input);
                p.ins.forEach((inp, i) => {
                    if (i === 0 || Math.random() < 0.7) feed(inp, depth + 1);
                });
                if (p.cv) feedCv(p.cv);
                return;
            }
            const s = freeSource();
            if (s) connect(s, input);
        }

        let speakers = view === 'both' ? ['speaker/in1', 'speaker/in2'] : [SPEAKER_IN[view]];
        if (speakers.length > 1 && Math.random() < 0.4) speakers = [speakers[Math.floor(Math.random() * 2)]];
        shuffle(speakers).forEach((sp) => feed(sp, 0));

        return out;
    }

    function randomize() {
        let list;
        // Avoid landing on a named patch or the one already on screen
        for (let tries = 0; tries < 20; tries++) {
            list = randomPatch();
            const s = sig(list);
            if (s !== randomSig && !patchesForView().some((pt) => sig(pt.cables) === s)) break;
        }
        randomSig = sig(list);
        applyCables(list);
    }

    function resetAll() {
        cables.slice().forEach(removeCable);
        ORDER.forEach((key) => {
            inst[key].reset();
            inst[key].DEFAULT_CABLES.forEach(([a, b]) => {
                const id = (j) => (j === 'speaker' ? SPEAKER_IN[key] : `${key}/${j}`);
                addCable(id(a), id(b));
            });
        });
        dirty = true;
    }

    // ------------------------------------------------------------------
    // Sound
    // ------------------------------------------------------------------

    let ctx = null;
    let master = null;
    const outNode = {};
    const inNode = {};
    let soundOn = false;
    let visible = true;             // false while the thesis page has scrolled the demo away

    const MASTER_LEVEL = 0.5;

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

        const audio = {
            ctx,
            smooth: (p, value) => p.setTargetAtTime(value, ctx.currentTime, 0.02),
            // Inputs pass through a tiny delay so feedback patches (e.g. a mixer
            // into itself) work like they would on the hardware instead of going silent.
            inputJack: () => {
                const d = ctx.createDelay(0.05);
                d.delayTime.value = 0;
                return d;
            },
        };
        ORDER.forEach((key) => {
            const nodes = inst[key].build(audio);
            Object.entries(nodes.outNode).forEach(([id, n]) => (outNode[`${key}/${id}`] = n));
            Object.entries(nodes.inNode).forEach(([id, n]) => (inNode[`${key}/${id}`] = n));
        });
        inNode['speaker/in1'] = master;
        inNode['speaker/in2'] = master;
        syncAudio();
    }

    function disconnect(c) {
        try { outNode[c.from].disconnect(inNode[c.to]); } catch (e) { /* already disconnected */ }
        c.on = false;
    }

    // Only cables with both ends on screen are connected
    function syncAudio() {
        if (!ctx) return;
        cables.forEach((c) => {
            const want = isActive(c);
            if (want && !c.on) {
                outNode[c.from].connect(inNode[c.to]);
                c.on = true;
            } else if (!want && c.on) {
                disconnect(c);
            }
        });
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
        dirty = true;   // the speaker grille shows the state
    }

    // ------------------------------------------------------------------
    // Drawing
    // ------------------------------------------------------------------

    let dirty = true;
    let drag = null;    // { kind: 'knob', key, knob, st } | { kind: 'cable', anchor: jack id, x, y }

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        const w = canvas.clientWidth;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round((w * L.H / L.W) * dpr);
        canvas.parentNode.style.setProperty('--unit', String(w / L.W));   // CSS px per panel unit
        dirty = true;
    }

    function drawSpeaker() {
        const S = L.spk;
        g.lineWidth = 1;
        g.strokeStyle = LINE_MID;
        hairRect(S.x, S.y, S.w, S.h);
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 5; c++) {
                circle(S.x + 24 + c * 15, S.y + 40 + r * 12, 2);
                if (soundOn) {
                    g.fillStyle = LINE_DARK;
                    g.fill();
                } else {
                    g.strokeStyle = LINE_FAINT;
                    g.stroke();
                }
            }
        }
        g.fillStyle = '#888';
        g.font = `14px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('speaker', S.x + 54, S.y + 20);

        drawJacks(S.jacks);
        g.font = `11px ${FONT}`;
        g.fillStyle = '#aaa';
        S.jacks.forEach((j) => j.label && g.fillText(j.label, j.x, j.y + 22));
    }

    const inSpeaker = (p) => p.x >= L.spk.x && p.x <= L.spk.x + L.spk.w && p.y >= L.spk.y && p.y <= L.spk.y + L.spk.h;

    function cablePath(x1, y1, x2, y2) {
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = 30 + dist * 0.22;
        g.beginPath();
        g.moveTo(x1, y1);
        g.bezierCurveTo(x1, Math.min(y1 + sag, L.H - 8), x2, Math.min(y2 + sag, L.H - 8), x2, y2);
    }

    // Black patch cables, slightly see-through so the panel shows past them
    const CABLE_ALPHA = 0.55;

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
        const s = canvas.width / L.W;
        g.setTransform(s, 0, 0, s, 0, 0);
        g.clearRect(0, 0, L.W, L.H);

        const now = performance.now();
        let animating = false;
        shown().forEach((key) => {
            const pl = L.place[key];
            const held = drag && drag.kind === 'knob' && drag.key === key ? drag.knob : null;
            g.save();
            g.translate(pl.x, pl.y);
            if (inst[key].draw(now, held)) animating = true;
            g.restore();
        });
        drawSpeaker();

        cables.filter(isActive).forEach((c) => {
            const a = jackMap[c.from];
            const b = jackMap[c.to];
            drawCable(a.x, a.y, b.x, b.y);
        });
        if (drag && drag.kind === 'cable') {
            const a = jackMap[drag.anchor];
            drawCable(a.x, a.y, drag.x, drag.y);
        }
        return animating;
    }

    function loop() {
        if (dirty) {
            updatePatchName();
            dirty = draw();
        }
        requestAnimationFrame(loop);
    }

    // ------------------------------------------------------------------
    // Pointer input
    // ------------------------------------------------------------------

    function toRack(e) {
        const r = canvas.getBoundingClientRect();
        return {
            x: ((e.clientX - r.left) * L.W) / r.width,
            y: ((e.clientY - r.top) * L.H) / r.height,
            unit: L.W / r.width,    // panel units per CSS pixel
        };
    }

    const local = (key, p) => ({ x: p.x - L.place[key].x, y: p.y - L.place[key].y, unit: p.unit });

    function jackAt(p) {
        const radius = Math.max(18, 16 * p.unit);
        let best = null;
        let bestD = radius;
        Object.values(jackMap).forEach((j) => {
            const d = Math.hypot(p.x - j.x, p.y - j.y);
            if (d < bestD) { best = j; bestD = d; }
        });
        return best;
    }

    function knobAt(p) {
        for (const key of shown()) {
            const k = inst[key].knobAt(local(key, p));
            if (k) return { key, knob: k };
        }
        return null;
    }

    function setHover(p, isMouse) {
        let changed = false;
        shown().forEach((key) => {
            if (inst[key].setHover(p && isMouse ? local(key, p) : null)) changed = true;
        });
        if (changed) dirty = true;
    }

    canvas.addEventListener('pointerdown', (e) => {
        const p = toRack(e);
        const jack = jackAt(p);

        if (!jack && inSpeaker(p)) {
            setSound(!soundOn);
            return;
        }

        if (jack) {
            const existing = cableAt(jack.id);
            if (existing) {
                // Pick up this end of the cable
                removeCable(existing);
                drag = { kind: 'cable', anchor: existing.from === jack.id ? existing.to : existing.from, x: p.x, y: p.y };
            } else {
                drag = { kind: 'cable', anchor: jack.id, x: p.x, y: p.y };
            }
        } else {
            const hit = knobAt(p);
            if (!hit) return;
            drag = { kind: 'knob', ...hit, st: inst[hit.key].grab(hit.knob, local(hit.key, p)) };
            canvas.style.cursor = 'grabbing';
        }

        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        dirty = true;
    });

    canvas.addEventListener('pointermove', (e) => {
        const p = toRack(e);

        if (!drag) {
            const jack = jackAt(p);
            canvas.style.cursor = jack || inSpeaker(p) ? 'pointer' : knobAt(p) ? 'grab' : 'default';
            setHover(jack ? null : p, e.pointerType === 'mouse');
            return;
        }

        if (drag.kind === 'knob') {
            inst[drag.key].turn(drag.knob, drag.st, local(drag.key, p));
        } else {
            drag.x = p.x;
            drag.y = p.y;
        }
        dirty = true;
    });

    function endDrag(e) {
        if (!drag) return;
        if (drag.kind === 'cable') {
            const target = jackAt(toRack(e));
            if (target && target.id !== drag.anchor) addCable(drag.anchor, target.id);
        } else {
            inst[drag.key].release(drag.knob, drag.st);
        }
        drag = null;
        canvas.style.cursor = 'default';
        dirty = true;
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => setHover(null, false));

    // ------------------------------------------------------------------
    // Toolbar, views, embedding
    // ------------------------------------------------------------------

    const soundButton = document.getElementById('sound');
    soundButton.addEventListener('click', () => setSound(!soundOn));
    document.getElementById('reset').addEventListener('click', resetAll);

    const patchButton = document.getElementById('patch');
    const patchName = document.getElementById('patch-name');
    patchButton.addEventListener('click', nextPatch);
    document.getElementById('random').addEventListener('click', randomize);

    function updatePatchName() {
        const name = currentPatchName();
        if (patchName.textContent !== name) patchName.textContent = name;
    }

    const hint = document.getElementById('hint');
    const viewButtons = document.querySelectorAll('[data-view]');
    document.getElementById('views').hidden = embedded;     // the thesis page shows one at a time

    const HINT_BOTH = 'turn the blocks, spin the discs · patch across both';

    function setView(v) {
        view = VIEWS.includes(v) ? v : embedded ? 'synth1' : 'both';
        drag = null;
        setHover(null, false);
        relayout();
        hint.textContent = view === 'both' ? HINT_BOTH : inst[view].hint;
        canvas.setAttribute('aria-label', view === 'both'
            ? `Top-down view of both synths side by side, sharing one speaker: ${inst.synth1.description}; and ${inst.synth2.description}; with patch cables between jacks`
            : `Top-down view of the synth: ${inst[view].description}, with patch cables between jacks`);
        viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
        dirty = true;
    }

    viewButtons.forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.view !== view) window.location.hash = b.dataset.view;
    }));
    window.addEventListener('hashchange', () => setView(window.location.hash.slice(1)));

    // "full page": open this view on its own page in a new tab, silencing it here first.
    // (On its own page the button has nothing to do, so it's hidden.)
    const fsButton = document.getElementById('fullscreen');
    if (!embedded) fsButton.hidden = true;
    fsButton.addEventListener('click', () => {
        if (soundOn) setSound(false);
        window.open(`${window.location.href.split('#')[0]}#${view}`, '_blank');
    });

    // The thesis page tells us when the demo scrolls out of view, so the drone
    // doesn't follow visitors down the page.
    window.addEventListener('message', (e) => {
        if (e.source !== window.parent || !e.data || typeof e.data.synthVisible !== 'boolean') return;
        visible = e.data.synthVisible;
        applyMaster();
        // Sent when the thesis page switches tabs: a frame that was hidden may
        // have changed width meanwhile, so tell it the height again
        resize();
        reportHeight();
        requestAnimationFrame(() => { resize(); reportHeight(); });
    });

    function reportHeight() {
        if (!embedded) return;
        const origin = window.location.origin === 'null' ? '*' : window.location.origin;
        window.parent.postMessage({ synthHeight: Math.ceil(document.body.getBoundingClientRect().height) }, origin);
    }

    if (!embedded) document.body.classList.add('synth-standalone');
    // In the thesis page's frame, never scroll: the frame grows to fit instead.
    // (A scrollbar would take width from the drawing and show as a pale strip.)
    if (embedded) document.documentElement.style.overflow = 'hidden';

    setView(window.location.hash.slice(1));
    resetAll();
    window.addEventListener('resize', () => { relayout(); resize(); reportHeight(); });
    new ResizeObserver(() => { resize(); reportHeight(); }).observe(document.body);
    loop();

    // For testing in the console
    window.synthDebug = {
        inst, setSound, setView, addCable, currentPatchName,
        get cables() { return cables; },
        get ctx() { return ctx; },
        get layout() { return L; },
    };
})();
