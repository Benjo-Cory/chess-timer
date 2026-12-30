// Einstellungen, Spielen-Menü, Wunschzeit, Ton/Theme, Sprache und Vollbild

import { state } from './state.js';
import {
    applyTheme,
    formatTime,
    getPlayerById,
    playerNameHtml
} from './core.js';
import { triggerFeedback, playTickSound } from './audio.js';
import { resetGame, updateDisplay } from './timer.js';
import { hooks } from './hooks.js';
import { applyCoinTossColors } from './cointoss.js';
import { t, getLanguageMode, setLanguage } from '../i18n.js';

export function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {
            alert(t('vollbildNichtUnterstützt'));
        });
    } else if (document.exitFullscreen) {
        document.exitFullscreen();
    }
}

function updateCustomTimeInfo() {
    const customTimeInfo = document.getElementById('customTimeInfo');
    if (!customTimeInfo || customTimeInfo.style.display === 'none') return;
    const eloStatusText = state.isEloEnabled ? t('eloAn') : t('eloAus');
    customTimeInfo.textContent = t('customTimeInfoLabel', {
        time1: formatTime(state.startTime1),
        time2: formatTime(state.startTime2),
        eloStatus: eloStatusText
    });
}

function registerLanguageRefresh() {
    hooks.refreshLanguage = () => {
        const pauseBtn = document.getElementById('pauseBtn');
        if (pauseBtn) {
            pauseBtn.textContent = state.isPaused ? t('weiter') : t('pause');
        }

        updateCustomTimeInfo();

        const winP1Btn = document.getElementById('winP1Btn');
        const winP2Btn = document.getElementById('winP2Btn');
        const p1 = getPlayerById(state.selectedPlayer1Id);
        const p2 = getPlayerById(state.selectedPlayer2Id);
        if (winP1Btn && p1) winP1Btn.innerHTML = t('p1Gewinnt', { name: playerNameHtml(p1) });
        if (winP2Btn && p2) winP2Btn.innerHTML = t('p2Gewinnt', { name: playerNameHtml(p2) });

        if (state.pendingDeleteId) {
            const pendingPerson = getPlayerById(state.pendingDeleteId);
            const deleteConfirmText = document.getElementById('deleteConfirmText');
            if (pendingPerson && deleteConfirmText) {
                deleteConfirmText.textContent = t('wirklichLoeschen', { name: pendingPerson.name });
            }
        }

        hooks.updateSelectedPlayerButtons?.();
        hooks.renderPlayersList?.();
        hooks.renderMatchHistory?.();
        hooks.refreshTournamentHistoryViews?.();
        hooks.renderTournament?.();
        if (state.currentProfilePlayerId) hooks.renderPlayerStats?.();
        hooks.renderGlobalStatistics?.();
        if (document.getElementById('resultModal')?.style.display !== 'none') {
            hooks.refreshResultReview?.();
            hooks.refreshResultHint?.();
        }
        hooks.refreshCoinToss?.();
        hooks.refreshAvatarPickers?.();
        hooks.refreshNotationTrainer?.();
        hooks.refreshChess?.();
        updateDisplay();
    };
}

export function initSettings() {
    applyTheme(state.currentTheme);

    // Hauptmenü-Navigation Spielen / Einstellungen
    document.getElementById('playMenuBtn')?.addEventListener('click', () => {
        state.activeTournamentMatchId = null;
        hooks.updateSelectedPlayerButtons?.();
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('playModesMenu').style.display = 'flex';
    });

    // Gemeinsames Vorbereitungsmenü: Timer und Schach mit Spielzeit
    const openPlaySetup = (mode) => {
        const playMenu = document.getElementById('playMenu');
        if (!playMenu) return;
        state.activeTournamentMatchId = null;
        playMenu.dataset.mode = mode;
        const title = document.getElementById('playSetupTitle');
        if (title) {
            const key = mode === 'chess' ? 'spielenSchach' : 'timerHeader';
            title.setAttribute('data-i18n', key);
            title.textContent = t(key);
        }
        const timeSection = document.getElementById('playTimeSection');
        if (timeSection) timeSection.style.display = '';
        const eloRow = document.getElementById('playEloRow');
        if (eloRow) eloRow.style.display = mode === 'chess' ? 'flex' : 'none';
        const playEloToggle = document.getElementById('playEloToggle');
        if (playEloToggle) playEloToggle.checked = state.isEloEnabled;
        hooks.updateSelectedPlayerButtons?.();
        hooks.refreshCoinToss?.();
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('playModesMenu').style.display = 'none';
        playMenu.style.display = 'flex';
    };

    document.getElementById('timerModeBtn')?.addEventListener('click', () => {
        openPlaySetup('timer');
    });

    document.getElementById('chessModeBtn')?.addEventListener('click', () => {
        openPlaySetup('chess');
    });

    document.getElementById('playEloToggle')?.addEventListener('change', (e) => {
        state.isEloEnabled = e.target.checked;
        localStorage.setItem('chessClockEloEnabled', state.isEloEnabled);
        const eloToggle = document.getElementById('eloEnabledToggle');
        if (eloToggle) eloToggle.checked = state.isEloEnabled;
        updateCustomTimeInfo();
    });

    document.getElementById('backFromPlayModesBtn')?.addEventListener('click', () => {
        document.getElementById('playModesMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    document.getElementById('settingsMenuBtn')?.addEventListener('click', () => {
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('settingsMenu').style.display = 'flex';
    });

    document.getElementById('backToMainBtn')?.addEventListener('click', () => {
        state.coinTossWhite = null;
        hooks.refreshCoinToss?.();
        document.getElementById('playMenu').style.display = 'none';
        document.getElementById('playModesMenu').style.display = 'flex';
    });

    document.getElementById('backFromSettingsBtn')?.addEventListener('click', () => {
        document.getElementById('settingsMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    document.getElementById('backToMenuFromClockBtn')?.addEventListener('click', () => {
        state.activeTournamentMatchId = null;
        state.selectedPlayer1Id = null;
        state.selectedPlayer2Id = null;
        hooks.updateSelectedPlayerButtons?.();
        resetGame();
        document.getElementById('playMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    const timeOptions = document.querySelectorAll('.time-option[data-seconds]');
    const customTimeBtn = document.getElementById('customTimeBtn');
    const customTimeInfo = document.getElementById('customTimeInfo');

    timeOptions.forEach(btn => {
        btn.addEventListener('click', () => {
            timeOptions.forEach(b => b.classList.remove('selected'));
            customTimeBtn?.classList.remove('selected');
            btn.classList.add('selected');

            const secs = parseInt(btn.dataset.seconds, 10);
            state.startTime1 = secs;
            state.startTime2 = secs;
            if (customTimeInfo) customTimeInfo.style.display = 'none';
        });
    });

    const eloEnabledToggle = document.getElementById('eloEnabledToggle');
    if (eloEnabledToggle) eloEnabledToggle.checked = state.isEloEnabled;

    customTimeBtn?.addEventListener('click', () => {
        if (eloEnabledToggle) eloEnabledToggle.checked = state.isEloEnabled;
        document.getElementById('playMenu').style.display = 'none';
        document.getElementById('customTimeMenu').style.display = 'flex';
    });

    document.getElementById('backFromCustomBtn')?.addEventListener('click', () => {
        document.getElementById('customTimeMenu').style.display = 'none';
        document.getElementById('playMenu').style.display = 'flex';
    });

    document.getElementById('saveCustomTimeBtn')?.addEventListener('click', () => {
        const p1Min = parseInt(document.getElementById('p1Min').value, 10) || 0;
        const p1Sec = parseInt(document.getElementById('p1Sec').value, 10) || 0;
        const p2Min = parseInt(document.getElementById('p2Min').value, 10) || 0;
        const p2Sec = parseInt(document.getElementById('p2Sec').value, 10) || 0;

        const total1 = Math.max(1, p1Min * 60 + p1Sec);
        const total2 = Math.max(1, p2Min * 60 + p2Sec);

        state.startTime1 = total1;
        state.startTime2 = total2;

        state.isEloEnabled = eloEnabledToggle.checked;
        localStorage.setItem('chessClockEloEnabled', state.isEloEnabled);
        const playEloToggle = document.getElementById('playEloToggle');
        if (playEloToggle) playEloToggle.checked = state.isEloEnabled;

        timeOptions.forEach(b => b.classList.remove('selected'));
        customTimeBtn?.classList.add('selected');

        const eloStatusText = state.isEloEnabled ? t('eloAn') : t('eloAus');
        if (customTimeInfo) {
            customTimeInfo.textContent = t('customTimeInfoLabel', {
                time1: formatTime(total1),
                time2: formatTime(total2),
                eloStatus: eloStatusText
            });
            customTimeInfo.style.display = 'block';
        }

        document.getElementById('customTimeMenu').style.display = 'none';
        document.getElementById('playMenu').style.display = 'flex';
    });

    const playIncrementToggle = document.getElementById('playIncrementToggle');
    const playIncrementInput = document.getElementById('playIncrementSeconds');
    if (playIncrementToggle && playIncrementInput) {
        playIncrementToggle.checked = state.playIncrementEnabled;
        playIncrementInput.value = state.playIncrementSeconds;
        playIncrementInput.disabled = !state.playIncrementEnabled;
        playIncrementToggle.addEventListener('change', (e) => {
            state.playIncrementEnabled = e.target.checked;
            localStorage.setItem('chessClockPlayIncrementEnabled', String(state.playIncrementEnabled));
            playIncrementInput.disabled = !state.playIncrementEnabled;
        });
        playIncrementInput.addEventListener('input', () => {
            state.playIncrementSeconds = Math.min(60, Math.max(0, parseInt(playIncrementInput.value, 10) || 0));
            localStorage.setItem('chessClockPlayIncrement', String(state.playIncrementSeconds));
        });
    }

    document.getElementById('startGameBtn')?.addEventListener('click', () => {
        const whiteSlot = state.coinTossWhite;
        const mode = document.getElementById('playMenu')?.dataset.mode || 'timer';
        state.activeTournamentMatchId = null;
        state.currentIncrementSeconds = state.playIncrementEnabled ? state.playIncrementSeconds : 0;
        resetGame();
        applyCoinTossColors(whiteSlot);
        document.getElementById('playMenu').style.display = 'none';
        if (mode === 'chess') {
            hooks.startChessMatch?.(whiteSlot);
        }
    });

    const soundPackSelect = document.getElementById('soundPackSelect');
    if (soundPackSelect) {
        soundPackSelect.value = state.soundPack;
        soundPackSelect.addEventListener('change', (e) => {
            state.soundPack = e.target.value;
            localStorage.setItem('chessClockSoundPack', state.soundPack);
            triggerFeedback();
        });
    }

    // Einstellungen: Lautstärke, Vibration, Theme, Sprache
    const volumeSlider = document.getElementById('volumeSlider');
    const volumeValue = document.getElementById('volumeValue');
    if (volumeSlider && volumeValue) {
        volumeSlider.value = Math.round(state.clickVolume * 100);
        volumeValue.textContent = `${Math.round(state.clickVolume * 100)}%`;
        volumeSlider.addEventListener('input', (e) => {
            const percent = parseInt(e.target.value, 10);
            state.clickVolume = percent / 100;
            volumeValue.textContent = `${percent}%`;
            localStorage.setItem('chessClockVolume', state.clickVolume);
        });
    }

    document.getElementById('testSoundBtn')?.addEventListener('click', triggerFeedback);

    const vibrateToggle = document.getElementById('vibrateToggle');
    if (vibrateToggle) {
        vibrateToggle.checked = state.isVibrateEnabled;
        vibrateToggle.addEventListener('change', (e) => {
            state.isVibrateEnabled = e.target.checked;
            localStorage.setItem('chessClockVibrate', state.isVibrateEnabled);
            if (state.isVibrateEnabled && 'vibrate' in navigator) {
                navigator.vibrate(40);
            }
        });
    }

    const lowTimeSoundToggle = document.getElementById('lowTimeSoundToggle');
    if (lowTimeSoundToggle) {
        lowTimeSoundToggle.checked = state.isLowTimeSoundEnabled;
        lowTimeSoundToggle.addEventListener('change', (e) => {
            state.isLowTimeSoundEnabled = e.target.checked;
            localStorage.setItem('chessClockLowTimeSound', String(state.isLowTimeSoundEnabled));
        });
    }

    const tickVolumeSlider = document.getElementById('tickVolumeSlider');
    const tickVolumeValue = document.getElementById('tickVolumeValue');
    if (tickVolumeSlider && tickVolumeValue) {
        const initialTickPercent = Math.round(state.tickVolume * 100);
        tickVolumeSlider.value = initialTickPercent;
        tickVolumeValue.textContent = `${initialTickPercent}%`;
        tickVolumeSlider.addEventListener('input', (e) => {
            const percent = parseInt(e.target.value, 10);
            state.tickVolume = percent / 100;
            tickVolumeValue.textContent = `${percent}%`;
            localStorage.setItem('chessClockTickVolume', state.tickVolume);
        });
    }

    document.getElementById('testTickBtn')?.addEventListener('click', playTickSound);

    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect) {
        themeSelect.value = state.currentTheme;
        themeSelect.addEventListener('change', (e) => {
            state.currentTheme = e.target.value;
            applyTheme(e.target.value);
        });
    }

    document.getElementById('fullscreenBtn')?.addEventListener('click', toggleFullscreen);
    document.getElementById('quickFullscreenBtn')?.addEventListener('click', toggleFullscreen);

    const languageSelect = document.getElementById('languageSelect');
    if (languageSelect) {
        languageSelect.value = getLanguageMode();
        languageSelect.addEventListener('change', (e) => {
            setLanguage(e.target.value);
        });
    }

    registerLanguageRefresh();
}
