// Partie-Zufalls-Ausloser im Spielen-Menü: „Münzwurf – Wer spielt Weiß?“

import { state } from './state.js';
import { hooks } from './hooks.js';
import { getPlayerById, formatPlayerName } from './core.js';
import { pickWhiteSlot, colorsForWhiteSlot } from './logic/cointoss.js';
import { triggerFeedback } from './audio.js';
import { updateDisplay } from './timer.js';
import { t } from '../i18n.js';

function slotDisplayName(slot) {
    const player = getPlayerById(slot === 1 ? state.selectedPlayer1Id : state.selectedPlayer2Id);
    if (player) return formatPlayerName(player);
    return slot === 1 ? t('gastUnten') : t('gastOben');
}

export function renderCoinToss() {
    const resultEl = document.getElementById('coinTossResult');
    const skipBtn = document.getElementById('coinTossSkipBtn');
    const tossBtn = document.getElementById('coinTossBtn');
    if (!resultEl || !skipBtn || !tossBtn) return;

    const whiteSlot = state.coinTossWhite;
    if (whiteSlot === 1 || whiteSlot === 2) {
        resultEl.textContent = t('muenzwurfErgebnis', { name: slotDisplayName(whiteSlot) });
        resultEl.style.display = 'block';
        skipBtn.style.display = '';
        tossBtn.textContent = t('muenzwurfNochmal');
    } else {
        resultEl.textContent = '';
        resultEl.style.display = 'none';
        skipBtn.style.display = 'none';
        tossBtn.textContent = t('muenzwurfBtn');
    }
}

// Überträgt das Auslosungsergebnis auf die Partie (nach resetGame aufrufen).
export function applyCoinTossColors(slot) {
    const colors = colorsForWhiteSlot(slot);
    if (!colors) return false;
    state.player1Color = colors.player1Color;
    state.player2Color = colors.player2Color;
    updateDisplay();
    return true;
}

export function initCoinToss() {
    hooks.refreshCoinToss = renderCoinToss;

    document.getElementById('coinTossBtn')?.addEventListener('click', () => {
        state.coinTossWhite = pickWhiteSlot();
        triggerFeedback();
        renderCoinToss();
    });

    document.getElementById('coinTossSkipBtn')?.addEventListener('click', () => {
        state.coinTossWhite = null;
        renderCoinToss();
    });

    renderCoinToss();
}
