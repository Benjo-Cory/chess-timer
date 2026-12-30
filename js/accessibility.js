// Barrierefreiheit: Fokus-Management, Escape/„Zurück“ für alle Overlays, Tastaturbedienung

const BACK_TRIGGERS = {
    playModesMenu: 'backFromPlayModesBtn',
    chessMenu: 'chessBackBtn',
    chessPromotionModal: 'chessPromoCancelBtn',
    minigamesMenu: 'backFromMinigamesBtn',
    coordsTrainerModal: 'backFromCoordsTrainerBtn',
    notationTrainerModal: 'backFromNotationTrainerBtn',
    playersMenu: 'backFromPlayersBtn',
    eloRankingModal: 'backFromEloRankingBtn',
    tournamentStatsModal: 'backFromTournamentStatsBtn',
    playerProfilesModal: 'backFromProfilesBtn',
    addPlayerModal: 'backFromAddPlayerBtn',
    deleteConfirmModal: 'cancelDeleteBtn',
    editPlayerModal: 'cancelEditPlayerBtn',
    playerStatsModal: 'backFromStatsBtn',
    historyMenu: 'backFromHistoryBtn',
    tournamentArchiveModal: 'backFromArchiveBtn',
    tournamentMatchDetailModal: 'backFromMatchDetailBtn',
    playMenu: 'backToMainBtn',
    tournamentMenu: 'backFromTournamentBtn',
    tournamentWinnerOverlay: 'closeWinnerBtn',
    tournamentTimeModal: 'cancelTournamentTimeBtn',
    choosePersonModal: 'cancelChoosePersonBtn',
    passwordModal: 'cancelPasswordBtn',
    customTimeMenu: 'backFromCustomBtn',
    settingsMenu: 'backFromSettingsBtn',
    resultModal: 'closeResultBtn'
    // resumeGameModal: bewusst keine Escape-Aktion, damit eine laufende Partie
    // nicht versehentlich verworfen wird – der Nutzer muss explizit wählen.
};

const PREFERRED_INITIAL_FOCUS = {
    deleteConfirmModal: 'cancelDeleteBtn',
    resumeGameModal: 'resumeGameBtn',
    tournamentWinnerOverlay: 'closeWinnerBtn',
    editPlayerModal: 'editPlayerName',
    passwordModal: 'verifyPasswordInput'
};

const FOCUSABLE_SELECTOR = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
].join(', ');

let overlayStack = [];

function isOverlayVisible(el) {
    if (!el || el.style.display === 'none') return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
}

function getFocusable(root) {
    if (!root) return [];
    return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(el =>
        el.offsetParent !== null || el === document.activeElement
    );
}

function focusOverlay(el) {
    if (!el) return;
    const preferredId = PREFERRED_INITIAL_FOCUS[el.id] || el.dataset.preferredFocus || null;
    const preferred = preferredId ? document.getElementById(preferredId) : null;
    const target = preferred || getFocusable(el)[0] || el;
    if (target === el && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    try {
        target.focus({ preventScroll: true });
    } catch (err) {
        target.focus();
    }
}

function registerOverlay(el) {
    if (overlayStack.some(entry => entry.el === el)) return;
    const entry = { el, prevFocus: document.activeElement };
    overlayStack.push(entry);
    if (!el.hasAttribute('role')) el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    if (!el.hasAttribute('aria-label')) {
        const heading = el.querySelector('h2, h1');
        if (heading && heading.textContent.trim()) {
            el.setAttribute('aria-label', heading.textContent.trim());
        }
    }
    queueMicrotask(() => {
        if (overlayStack.length && overlayStack[overlayStack.length - 1].el === el) {
            focusOverlay(el);
        }
    });
}

function unregisterOverlay(el) {
    const index = overlayStack.findIndex(entry => entry.el === el);
    if (index < 0) return;
    const [entry] = overlayStack.splice(index, 1);
    const top = overlayStack[overlayStack.length - 1];
    if (top) {
        queueMicrotask(() => focusOverlay(top.el));
    } else if (entry.prevFocus && typeof entry.prevFocus.focus === 'function' && document.contains(entry.prevFocus)) {
        queueMicrotask(() => {
            if (overlayStack.length === 0) {
                try {
                    entry.prevFocus.focus({ preventScroll: true });
                } catch (err) {
                    entry.prevFocus.focus();
                }
            }
        });
    }
}

function handleEscape() {
    const overlays = Array.from(document.querySelectorAll('.menu-overlay'));
    for (let i = overlays.length - 1; i >= 0; i--) {
        const el = overlays[i];
        if (!isOverlayVisible(el)) continue;
        if (el.id === 'mainMenu') return false;
        if (el.id === 'resumeGameModal') return true;
        const triggerId = BACK_TRIGGERS[el.id];
        if (!triggerId) return true;
        const trigger = document.getElementById(triggerId);
        if (trigger) trigger.click();
        return true;
    }
    return false;
}

function trapFocus(e) {
    if (e.key !== 'Tab') return;
    const top = overlayStack[overlayStack.length - 1];
    if (!top) return;
    const focusable = getFocusable(top.el);
    if (focusable.length === 0) {
        e.preventDefault();
        return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
        if (active === first || !top.el.contains(active)) {
            e.preventDefault();
            last.focus();
        }
    } else if (active === last || !top.el.contains(active)) {
        e.preventDefault();
        first.focus();
    }
}

export function initAccessibility() {
    document.querySelectorAll('.menu-overlay').forEach(el => {
        if (el.id === 'mainMenu') return;
        const observer = new MutationObserver(() => {
            if (isOverlayVisible(el)) registerOverlay(el);
            else unregisterOverlay(el);
        });
        observer.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
        if (isOverlayVisible(el)) registerOverlay(el);
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (handleEscape()) e.preventDefault();
            return;
        }
        if (e.key === 'Tab') {
            trapFocus(e);
            return;
        }
        if (e.defaultPrevented) return;
        if (e.key === 'Enter' || e.key === ' ') {
            const target = e.target && e.target.closest
                ? e.target.closest('[role="button"][tabindex]')
                : null;
            if (target && target.tagName !== 'BUTTON' && target.tagName !== 'A') {
                e.preventDefault();
                target.click();
            }
        }
    });

    // Klick auf den dunklen Dialog-Hintergrund schließt einfache Bestätigungsdialoge
    document.querySelectorAll('.confirm-overlay').forEach(overlay => {
        overlay.addEventListener('click', (e) => {
            if (e.target !== overlay) return;
            const triggerId = BACK_TRIGGERS[overlay.id];
            const trigger = triggerId ? document.getElementById(triggerId) : null;
            if (trigger) trigger.click();
        });
    });
}
