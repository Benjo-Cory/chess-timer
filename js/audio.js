// Klick-, Tick- und Zeitnot-Töne sowie Vibrationsfeedback (mit wählbaren Sound-Paketen)

import { state } from './state.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = AudioCtx ? new AudioCtx() : null;
let noiseBuffer = null;

export const SOUND_PACKS = ['standard', 'wood', 'digital', 'tournament'];

function resumeAudio() {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function getNoiseBuffer() {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(audioCtx.sampleRate * 0.3);
    noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
}

function playTone({ type, from, to, duration, gainScale, delay = 0, decayOnly = false }) {
    const start = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    if (!decayOnly) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    }
    gain.gain.setValueAtTime(state.clickVolume * gainScale, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.01);
}

function playNoise({ duration, gainScale, filterType, frequency, q = 1, delay = 0 }) {
    const start = audioCtx.currentTime + delay;
    const source = audioCtx.createBufferSource();
    source.buffer = getNoiseBuffer();
    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, start);
    filter.Q.setValueAtTime(q, start);
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(state.clickVolume * gainScale, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    source.start(start);
    source.stop(start + duration + 0.01);
}

function playStandardClick() {
    playTone({ type: 'triangle', from: 600, to: 120, duration: 0.03, gainScale: 0.6 });
}

// Dumpfes Klacken einer echten Holz-Schachuhr
function playWoodClick() {
    playNoise({ duration: 0.05, gainScale: 0.65, filterType: 'bandpass', frequency: 850, q: 1.1 });
    playTone({ type: 'triangle', from: 175, to: 68, duration: 0.09, gainScale: 0.85 });
}

// Elektronisches Piepen einer digitalen Uhr
function playDigitalClick() {
    playTone({ type: 'square', from: 1760, to: 1760, duration: 0.055, gainScale: 0.28, decayOnly: true });
    playTone({ type: 'sine', from: 1760, to: 1760, duration: 0.06, gainScale: 0.22, decayOnly: true });
}

// Trockener, heller Klick einer mechanischen Turnieruhr
function playTournamentClick() {
    playNoise({ duration: 0.022, gainScale: 0.55, filterType: 'bandpass', frequency: 2600, q: 1.4 });
    playTone({ type: 'triangle', from: 430, to: 240, duration: 0.055, gainScale: 0.55 });
    playTone({ type: 'sine', from: 980, to: 700, duration: 0.03, gainScale: 0.22 });
}

export function triggerFeedback() {
    if (state.isVibrateEnabled && 'vibrate' in navigator) {
        navigator.vibrate(35);
    }
    if (state.clickVolume <= 0 || !audioCtx) return;
    resumeAudio();

    switch (state.soundPack) {
        case 'wood':
            playWoodClick();
            break;
        case 'digital':
            playDigitalClick();
            break;
        case 'tournament':
            playTournamentClick();
            break;
        default:
            playStandardClick();
    }
}

export function playTickSound() {
    if (state.tickVolume <= 0 || !audioCtx) return;
    resumeAudio();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(950, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.015);

    const actualTickGain = state.tickVolume * 0.25;
    gain.gain.setValueAtTime(actualTickGain, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.015);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.015);
}

export function playLowTimeSound() {
    if (state.tickVolume <= 0 || !audioCtx) return;
    resumeAudio();
    const now = audioCtx.currentTime;
    [0, 0.12].forEach((offset) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1200, now + offset);
        osc.frequency.exponentialRampToValueAtTime(900, now + offset + 0.07);
        gain.gain.setValueAtTime(state.tickVolume * 0.2, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.1);
    });
}
