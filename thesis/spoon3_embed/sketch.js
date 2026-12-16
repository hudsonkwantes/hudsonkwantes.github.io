// Spoon 3 — responsive version of ../spoon3_interaction/sketch.js for embedding.
// Same sound and controls; p5 handles audio only, and the interface is plain HTML.

let spoonSound;
let delay;

const el = (id) => document.getElementById(id);

// Opened on its own (not inside the thesis page): add page padding
if (window.parent === window) {
    document.body.classList.add('spoon-standalone');
}

const controls = {
    amp: el('amp'),
    rate: el('rate'),
    feedback: el('feedback'),
    time: el('time'),
    loop: el('loop'),
    loopStart: el('loop-start'),
    loopLength: el('loop-length'),
};

function preload() {
    spoonSound = loadSound('../spoon3_interaction/spoonDrop.mp3');
}

// Run fn once the audio engine is running. Starting the engine takes a moment,
// and a sound started before it's running loses its opening (the clink itself).
function whenAudioRuns(fn) {
    const ctx = getAudioContext();
    if (ctx.state === 'running') return fn();
    ctx.resume().then(fn);
}

function setup() {
    noCanvas();

    // The thesis page opens this frame from a click and lets it play sound,
    // so start the engine now rather than on the first tap
    getAudioContext().resume().catch(() => {});

    delay = new p5.Delay();
    delay.process(spoonSound, 0, 0);

    // Loop sliders range over the length of the sample
    const duration = spoonSound.duration();
    controls.loopStart.max = duration;
    controls.loopLength.max = duration;
    controls.loopLength.value = duration;

    spoonSound.setVolume(Number(controls.amp.value));

    el('play').addEventListener('click', playOnce);

    controls.amp.addEventListener('input', () => {
        spoonSound.setVolume(Number(controls.amp.value));
    });

    controls.rate.addEventListener('input', () => {
        spoonSound.rate(Number(controls.rate.value));
    });

    controls.feedback.addEventListener('input', updateDelay);
    controls.time.addEventListener('input', updateDelay);

    controls.loop.addEventListener('change', toggleLoop);
    controls.loopStart.addEventListener('input', toggleLoop);
    controls.loopLength.addEventListener('input', toggleLoop);

    document.querySelectorAll('.spoon-control input').forEach((input) => {
        input.addEventListener('input', updateReadouts);
    });

    // Ready
    Object.values(controls).forEach((c) => (c.disabled = false));
    el('play').disabled = false;
    el('status').textContent = 'tap the spoon';
    updateReadouts();
    reportHeight();
}

function draw() {
    if (spoonSound && spoonSound.isPlaying()) {
        const progress = spoonSound.currentTime() / spoonSound.duration();
        el('playhead').style.width = `${Math.min(progress, 1) * 100}%`;
    }
}

// The thesis page sends { spoon3: 'stop' } when the player is minimized
window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data || e.data.spoon3 !== 'stop') return;
    stopAll();
});

function stopAll() {
    if (!spoonSound) return;
    spoonSound.stop();
    controls.loop.checked = false;
    el('playhead').style.width = '0';
    // Fade the output out too, so delay echoes don't keep ringing
    outputVolume(0, 0.05);
}

function playOnce() {
    if (getAudioContext().state !== 'running') return whenAudioRuns(playOnce);
    outputVolume(1);

    // Tapping the spoon while looping stops the loop, as in the original
    if (controls.loop.checked) {
        spoonSound.stop();
        controls.loop.checked = false;
    }

    spoonSound.setLoop(false);
    spoonSound.play();
}

function updateDelay() {
    delay.delayTime(Number(controls.time.value));
    delay.feedback(Number(controls.feedback.value));
}

function toggleLoop() {
    if (getAudioContext().state !== 'running') return whenAudioRuns(toggleLoop);
    outputVolume(1);

    if (controls.loop.checked) {
        spoonSound.stop();
        spoonSound.loop(
            0,
            Number(controls.rate.value),
            Number(controls.amp.value),
            Number(controls.loopStart.value),
            Number(controls.loopLength.value)
        );
    } else {
        spoonSound.stop();
    }
}

function updateReadouts() {
    el('amp-out').textContent = Number(controls.amp.value).toFixed(2);
    el('rate-out').textContent = Number(controls.rate.value).toFixed(2);
    el('feedback-out').textContent = Number(controls.feedback.value).toFixed(2);
    el('time-out').textContent = Number(controls.time.value).toFixed(2);
    el('loop-start-out').textContent = Number(controls.loopStart.value).toFixed(2);
    el('loop-length-out').textContent = Number(controls.loopLength.value).toFixed(2);
}

// When embedded in the thesis page, tell it how tall to make the frame
function reportHeight() {
    if (window.parent === window) return;
    // origin is "null" when opened from a file, which postMessage won't accept
    const origin = window.location.origin === 'null' ? '*' : window.location.origin;
    window.parent.postMessage(
        { spoon3Height: Math.ceil(document.body.getBoundingClientRect().height) },
        origin
    );
}

new ResizeObserver(reportHeight).observe(document.body);
