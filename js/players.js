// Spieler: Liste, Profile, Bearbeiten/Löschen, Auswahl und Passwort-Modal

import { state, TOURNAMENT_MAX_PLAYERS } from './state.js';
import {
    savePlayers,
    saveMatchHistory,
    saveTournament,
    saveTournamentHistory,
    getPlayerById,
    formatPlayerStats,
    playerNameHtml,
    formatDuration,
    escapeHtml,
    makeKeyboardButton,
    createId
} from './core.js';
import { normalizeAvatarImage } from './logic/avatars.js';
import { processAvatarFile } from './avatarImage.js';
import { getEloSeriesFromHistory } from './logic/elo.js';
import { computePlayerMatchBreakdown, computeHeadToHead } from './logic/stats.js';
import { renamePlayerInTournament } from './logic/tournament.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

let editingPlayerId = null;
let newPlayerAvatarImage = '';
let editPlayerAvatarImage = '';
let renderNewAvatarPreview = null;
let renderEditAvatarPreview = null;

function renderAvatarPreview(previewId, removeBtnId, dataUrl) {
    const preview = document.getElementById(previewId);
    const removeBtn = document.getElementById(removeBtnId);
    if (!preview) return;
    if (dataUrl) {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = t('profilbildVorschau');
        preview.replaceChildren(img);
        preview.style.display = 'flex';
        if (removeBtn) removeBtn.style.display = '';
    } else {
        preview.replaceChildren();
        preview.style.display = 'none';
        if (removeBtn) removeBtn.style.display = 'none';
    }
}

function bindAvatarUpload({ inputId, chooseBtnId, removeBtnId, previewId, getValue, setValue }) {
    const input = document.getElementById(inputId);
    const chooseBtn = document.getElementById(chooseBtnId);
    const removeBtn = document.getElementById(removeBtnId);
    const render = () => renderAvatarPreview(previewId, removeBtnId, getValue());

    chooseBtn?.addEventListener('click', () => input?.click());
    removeBtn?.addEventListener('click', () => {
        setValue('');
        if (input) input.value = '';
        render();
    });
    input?.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return;
        try {
            const dataUrl = await processAvatarFile(file);
            setValue(dataUrl);
            render();
        } catch (err) {
            input.value = '';
            alert(t('bildUngueltig'));
        }
    });
    render();
    return render;
}

function renderPlayersList() {
    const containers = [
        { id: 'playersList', returnMenu: 'playerProfilesModal' },
        { id: 'addPlayersList', returnMenu: 'addPlayerModal' }
    ];

    containers.forEach(({ id, returnMenu }) => {
        const list = document.getElementById(id);
        if (!list) return;
        list.innerHTML = '';

        if (state.players.length === 0) {
            list.innerHTML = `<p class="menu-label">${escapeHtml(t('keinePersonen'))}</p>`;
            return;
        }

        const sorted = [...state.players].sort((a, b) => b.elo - a.elo);

        sorted.forEach(p => {
            const card = document.createElement('div');
            card.className = 'player-card';
            makeKeyboardButton(card);
            const lockIcon = p.password ? '🔒 ' : '';
            card.innerHTML = `
                <div>
                    <strong>${lockIcon}${playerNameHtml(p)}</strong>
                    <span class="player-stats">${escapeHtml(formatPlayerStats(p))}</span>
                </div>
                <div>
                    <span class="player-elo-badge">${p.elo} Elo</span>
                    ${returnMenu === 'addPlayerModal'
                        ? `<button class="delete-player-btn" title="${escapeHtml(t('loeschen'))}" aria-label="${escapeHtml(t('loeschen'))}">✕</button>
                           <button class="edit-player-btn" title="${escapeHtml(t('bearbeiten'))}" aria-label="${escapeHtml(t('bearbeiten'))}">✎</button>`
                        : ''}
                </div>
            `;
            card.addEventListener('click', () => openPlayerStats(p.id, returnMenu));
            const deleteBtn = card.querySelector('.delete-player-btn');
            if (deleteBtn) {
                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    requestDeletePlayer(p.id);
                });
            }
            const editBtn = card.querySelector('.edit-player-btn');
            if (editBtn) {
                editBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openEditPlayerModal(p.id);
                });
            }
            list.appendChild(card);
        });
    });
}

const STATS_RETURN_OVERLAYS = {
    addPlayerModal: 'addPlayerModal',
    tournamentMatch: 'tournamentMatchDetailModal',
    eloRankingModal: 'eloRankingModal',
    playerProfilesModal: 'playerProfilesModal',
    playersMenu: 'playersMenu'
};

function openPlayerStats(playerId, returnMenu = 'playersMenu') {
    state.currentProfilePlayerId = playerId;
    state.statsReturnMenu = returnMenu;
    const hideId = STATS_RETURN_OVERLAYS[returnMenu] || 'playersMenu';
    const hideEl = document.getElementById(hideId);
    if (hideEl) hideEl.style.display = 'none';
    document.getElementById('playerStatsModal').style.display = 'flex';
    renderPlayerStats();
}

function colorLine(record) {
    return `${record.winRate}% (${record.wins}S / ${record.draws}U / ${record.losses}N)`;
}

function renderPlayerStats() {
    const p = getPlayerById(state.currentProfilePlayerId);
    if (!p) return;

    document.getElementById('playerStatsName').innerHTML = playerNameHtml(p);
    const wins = p.wins || 0;
    const draws = p.draws || 0;
    const losses = p.losses || 0;
    const total = wins + draws + losses;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
    const breakdown = computePlayerMatchBreakdown(state.matchHistory, p);
    const durationText = breakdown.duration.count > 0
        ? t('dauerMitAnzahl', {
            duration: formatDuration(breakdown.duration.averageSeconds),
            count: breakdown.duration.count
        })
        : t('keineDauerDaten');

    const box = document.getElementById('playerStatsBox');
    box.innerHTML = `
        <div class="stat-row"><span>${escapeHtml(t('eloLabel'))}</span><strong>${p.elo}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('siege'))}</span><strong>${wins}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('remisLabel'))}</span><strong>${draws}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('niederlagen'))}</span><strong>${losses}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('partienGesamt'))}</span><strong>${total}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('siegquote'))}</span><strong>${winRate}%</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('siegquoteNachFarbe'))}</span><strong></strong></div>
        <div class="stat-row"><span>${escapeHtml(t('farbeWeiss'))}</span><strong>${escapeHtml(colorLine(breakdown.color.white))}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('farbeSchwarz'))}</span><strong>${escapeHtml(colorLine(breakdown.color.black))}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('durchschnittlichePartiedauer'))}</span><strong>${escapeHtml(durationText)}</strong></div>
    `;

    syncEloChartControls();
    drawEloChart(p);
}

function getEloChartSince() {
    const day = 86400000;
    if (state.eloChartPeriod === '30') return Date.now() - 30 * day;
    if (state.eloChartPeriod === '90') return Date.now() - 90 * day;
    if (state.eloChartPeriod === '365') return Date.now() - 365 * day;
    return null;
}

function syncEloChartControls() {
    const rangeSelect = document.getElementById('eloRangeSelect');
    const periodSelect = document.getElementById('eloPeriodSelect');
    if (rangeSelect) rangeSelect.value = state.eloChartCount;
    if (periodSelect) periodSelect.value = state.eloChartPeriod;
}

function drawEloChart(player) {
    const canvas = document.getElementById('eloChartCanvas');
    const emptyMsg = document.getElementById('eloChartEmpty');
    if (!canvas) return;

    const limit = state.eloChartCount === 'all' ? null : parseInt(state.eloChartCount, 10);
    const series = getEloSeriesFromHistory(state.matchHistory, player, {
        limit,
        since: getEloChartSince()
    });
    const ctx = canvas.getContext('2d');
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 150;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (series.length === 0) {
        canvas.style.display = 'none';
        if (emptyMsg) emptyMsg.style.display = 'block';
        return;
    }
    canvas.style.display = 'block';
    if (emptyMsg) emptyMsg.style.display = 'none';

    const padLeft = 38;
    const padRight = 12;
    const padTop = 14;
    const padBottom = 16;
    const plotW = Math.max(10, width - padLeft - padRight);
    const plotH = Math.max(10, height - padTop - padBottom);

    const minVal = Math.min(...series);
    const maxVal = Math.max(...series);
    let low = minVal;
    let high = maxVal;
    if (high - low < 20) {
        const mid = (high + low) / 2;
        low = mid - 10;
        high = mid + 10;
    } else {
        const pad = (high - low) * 0.15;
        low -= pad;
        high += pad;
    }
    const range = high - low;

    const xFor = (i) => series.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (series.length - 1)) * plotW;
    const yFor = (v) => padTop + (1 - (v - low) / range) * plotH;

    const accent = getComputedStyle(document.body).getPropertyValue('--accent-color').trim() || '#81b64c';

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [high, low].forEach(v => {
        const y = yFor(v);
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();
        ctx.fillText(String(Math.round(v)), padLeft - 6, y);
    });

    ctx.beginPath();
    series.forEach((v, i) => {
        const x = xFor(i);
        const y = yFor(v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    const firstX = xFor(0);
    const lastX = xFor(series.length - 1);
    ctx.lineTo(lastX, padTop + plotH);
    ctx.lineTo(firstX, padTop + plotH);
    ctx.closePath();
    const fillGrad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    fillGrad.addColorStop(0, accent + '55');
    fillGrad.addColorStop(1, accent + '00');
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.beginPath();
    series.forEach((v, i) => {
        const x = xFor(i);
        const y = yFor(v);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    series.forEach((v, i) => {
        const x = xFor(i);
        const y = yFor(v);
        ctx.beginPath();
        ctx.arc(x, y, i === series.length - 1 ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.fill();
    });
}

function requestDeletePlayer(id) {
    const person = getPlayerById(id);
    if (!person) return;
    state.pendingDeleteId = id;
    document.getElementById('deleteConfirmText').textContent = t('wirklichLoeschen', { name: person.name });
    document.getElementById('deleteConfirmModal').style.display = 'flex';
}

function performDeletePlayer(id) {
    const person = getPlayerById(id);
    if (!person) return;

    if (person.password) {
        const entered = prompt(t('passwortLoeschen', { name: person.name }));
        if (entered !== person.password) {
            alert(t('falschesPasswort'));
            return;
        }
    }

    state.players = state.players.filter(p => p.id !== id);
    if (state.selectedPlayer1Id === id) state.selectedPlayer1Id = null;
    if (state.selectedPlayer2Id === id) state.selectedPlayer2Id = null;
    savePlayers();
    renderPlayersList();
    updateSelectedPlayerButtons();
    hooks.renderGlobalStatistics?.();
    hooks.renderMatchHistory?.();
    hooks.refreshTournamentHistoryViews?.();
    if (state.tournament) hooks.renderTournament?.();
}

function openEditPlayerModal(id) {
    const p = getPlayerById(id);
    if (!p) return;
    if (p.password) {
        const entered = prompt(t('passwortFuer', { name: p.name }));
        if (entered !== p.password) {
            if (entered !== null) alert(t('falschesPasswort'));
            return;
        }
    }
    editingPlayerId = id;
    editPlayerAvatarImage = normalizeAvatarImage(p.avatarImage);
    const editAvatarInput = document.getElementById('editPlayerAvatarInput');
    if (editAvatarInput) editAvatarInput.value = '';
    renderEditAvatarPreview?.();
    document.getElementById('editPlayerName').value = p.name;
    document.getElementById('editPlayerPass').value = '';
    document.getElementById('editPlayerRemovePass').checked = false;
    document.getElementById('editPlayerError').style.display = 'none';
    document.getElementById('editPlayerEloLabel').textContent = t('eloNichtAenderbar', { elo: p.elo });
    document.getElementById('editPlayerModal').style.display = 'flex';
}

function savePlayerEdit() {
    const p = getPlayerById(editingPlayerId);
    if (!p) return;
    const name = document.getElementById('editPlayerName').value.trim();
    const newPass = document.getElementById('editPlayerPass').value;
    const removePass = document.getElementById('editPlayerRemovePass').checked;
    const errEl = document.getElementById('editPlayerError');
    if (!name) {
        errEl.textContent = t('bitteName');
        errEl.style.display = 'block';
        return;
    }
    if (state.players.some(x => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase())) {
        errEl.textContent = t('nameExistiert');
        errEl.style.display = 'block';
        return;
    }
    p.name = name;
    const avatarImage = normalizeAvatarImage(editPlayerAvatarImage);
    if (avatarImage) p.avatarImage = avatarImage;
    else delete p.avatarImage;
    delete p.avatar;
    if (removePass) p.password = '';
    else if (newPass) p.password = newPass;
    state.matchHistory.forEach(entry => {
        if (entry.p1Id === p.id) entry.p1Name = name;
        if (entry.p2Id === p.id) entry.p2Name = name;
    });
    renamePlayerInTournament(state.tournament, p.id, name);
    state.tournamentHistory.forEach(tour => renamePlayerInTournament(tour, p.id, name));
    savePlayers();
    saveMatchHistory();
    saveTournament();
    saveTournamentHistory();
    editingPlayerId = null;
    document.getElementById('editPlayerModal').style.display = 'none';
    renderPlayersList();
    updateSelectedPlayerButtons();
    hooks.renderMatchHistory?.();
    hooks.renderGlobalStatistics?.();
    if (state.currentProfilePlayerId === p.id) renderPlayerStats();
    hooks.refreshTournamentHistoryViews?.();
    if (document.getElementById('tournamentMenu')?.style.display !== 'none') {
        hooks.renderTournament?.();
    }
}

function updateSelectedPlayerButtons() {
    const p1 = getPlayerById(state.selectedPlayer1Id);
    const p2 = getPlayerById(state.selectedPlayer2Id);

    const selectP1 = document.getElementById('selectP1Btn');
    const selectP2 = document.getElementById('selectP2Btn');
    if (selectP1) selectP1.innerHTML = p1 ? `${playerNameHtml(p1)} (${p1.elo})` : escapeHtml(t('gast'));
    if (selectP2) selectP2.innerHTML = p2 ? `${playerNameHtml(p2)} (${p2.elo})` : escapeHtml(t('gast'));
    hooks.refreshCoinToss?.();

    const headToHead = document.getElementById('headToHeadInfo');
    if (headToHead) {
        if (p1 && p2) {
            const record = computeHeadToHead(state.matchHistory, p1, p2);
            headToHead.textContent = t('headToHead', record);
            headToHead.style.display = 'block';
        } else {
            headToHead.style.display = 'none';
        }
    }
}

function openChoosePersonModal(slot) {
    state.choosingForSlot = slot;
    document.getElementById('choosePersonTitle').textContent =
        slot === 1 ? t('spieler1Wahlen') : t('spieler2Wahlen');

    const list = document.getElementById('choosePersonList');
    list.innerHTML = '';

    const guestBtn = document.createElement('button');
    guestBtn.className = 'player-card-btn';
    guestBtn.innerHTML = `<span>${escapeHtml(t('gastOhneElo'))}</span><span>-</span>`;
    guestBtn.addEventListener('click', () => {
        if (state.choosingForSlot === 1) state.selectedPlayer1Id = null;
        else state.selectedPlayer2Id = null;
        updateSelectedPlayerButtons();
        document.getElementById('choosePersonModal').style.display = 'none';
        document.getElementById('playMenu').style.display = 'flex';
    });
    list.appendChild(guestBtn);

    const otherSlotId = slot === 1 ? state.selectedPlayer2Id : state.selectedPlayer1Id;

    state.players.forEach(p => {
        if (p.id === otherSlotId) return;

        const btn = document.createElement('button');
        btn.className = 'player-card-btn';
        const lockIcon = p.password ? '🔒 ' : '';
        btn.innerHTML = `<span>${lockIcon}${playerNameHtml(p)}<span class="player-stats">${escapeHtml(formatPlayerStats(p))}</span></span><span class="player-elo-badge">${p.elo}</span>`;
        btn.addEventListener('click', () => {
            if (p.password) {
                state.pendingPlayerChoice = p;
                state.pendingPasswordContext = 'play';
                document.getElementById('passwordModalTitle').textContent = t('passwortFuer', { name: p.name });
                document.getElementById('verifyPasswordInput').value = '';
                document.getElementById('passwordErrorMsg').style.display = 'none';
                document.getElementById('choosePersonModal').style.display = 'none';
                document.getElementById('passwordModal').style.display = 'flex';
            } else {
                assignPlayerToSlot(p.id);
                document.getElementById('choosePersonModal').style.display = 'none';
                document.getElementById('playMenu').style.display = 'flex';
            }
        });
        list.appendChild(btn);
    });

    document.getElementById('playMenu').style.display = 'none';
    document.getElementById('choosePersonModal').style.display = 'flex';
}

function assignPlayerToSlot(playerId) {
    if (state.choosingForSlot === 1) state.selectedPlayer1Id = playerId;
    else state.selectedPlayer2Id = playerId;
    updateSelectedPlayerButtons();
}

function initPlayers() {
    hooks.openPlayerStats = openPlayerStats;
    hooks.updateSelectedPlayerButtons = updateSelectedPlayerButtons;
    hooks.renderPlayerStats = renderPlayerStats;
    hooks.renderPlayersList = renderPlayersList;

    renderNewAvatarPreview = bindAvatarUpload({
        inputId: 'newPlayerAvatarInput',
        chooseBtnId: 'newPlayerAvatarBtn',
        removeBtnId: 'newPlayerAvatarRemoveBtn',
        previewId: 'newPlayerAvatarPreview',
        getValue: () => newPlayerAvatarImage,
        setValue: (value) => { newPlayerAvatarImage = value; }
    });
    renderEditAvatarPreview = bindAvatarUpload({
        inputId: 'editPlayerAvatarInput',
        chooseBtnId: 'editPlayerAvatarBtn',
        removeBtnId: 'editPlayerAvatarRemoveBtn',
        previewId: 'editPlayerAvatarPreview',
        getValue: () => editPlayerAvatarImage,
        setValue: (value) => { editPlayerAvatarImage = value; }
    });
    hooks.refreshAvatarPickers = () => {
        renderNewAvatarPreview?.();
        renderEditAvatarPreview?.();
    };

    document.getElementById('selectP1Btn')?.addEventListener('click', () => openChoosePersonModal(1));
    document.getElementById('selectP2Btn')?.addEventListener('click', () => openChoosePersonModal(2));

    document.getElementById('cancelChoosePersonBtn')?.addEventListener('click', () => {
        document.getElementById('choosePersonModal').style.display = 'none';
        document.getElementById('playMenu').style.display = 'flex';
    });

    document.getElementById('confirmPasswordBtn')?.addEventListener('click', () => {
        const entered = document.getElementById('verifyPasswordInput').value;
        if (state.pendingPlayerChoice && entered === state.pendingPlayerChoice.password) {
            const context = state.pendingPasswordContext;
            const chosen = state.pendingPlayerChoice;
            state.pendingPlayerChoice = null;
            state.pendingPasswordContext = null;
            document.getElementById('passwordModal').style.display = 'none';
            if (context === 'tournament') {
                if (!state.tournamentSelectedIds.includes(chosen.id) &&
                    state.tournamentSelectedIds.length < TOURNAMENT_MAX_PLAYERS) {
                    state.tournamentSelectedIds.push(chosen.id);
                }
                hooks.renderTournamentSetup?.();
            } else {
                assignPlayerToSlot(chosen.id);
                document.getElementById('playMenu').style.display = 'flex';
            }
        } else {
            document.getElementById('passwordErrorMsg').style.display = 'block';
        }
    });

    document.getElementById('cancelPasswordBtn')?.addEventListener('click', () => {
        const context = state.pendingPasswordContext;
        state.pendingPlayerChoice = null;
        state.pendingPasswordContext = null;
        document.getElementById('passwordModal').style.display = 'none';
        if (context !== 'tournament') {
            document.getElementById('choosePersonModal').style.display = 'flex';
        }
    });

    document.getElementById('confirmDeleteBtn')?.addEventListener('click', () => {
        const id = state.pendingDeleteId;
        state.pendingDeleteId = null;
        document.getElementById('deleteConfirmModal').style.display = 'none';
        if (id) performDeletePlayer(id);
    });

    document.getElementById('cancelDeleteBtn')?.addEventListener('click', () => {
        state.pendingDeleteId = null;
        document.getElementById('deleteConfirmModal').style.display = 'none';
    });

    document.getElementById('backFromStatsBtn')?.addEventListener('click', () => {
        document.getElementById('playerStatsModal').style.display = 'none';
        renderPlayersList();
        if (state.statsReturnMenu === 'addPlayerModal') {
            document.getElementById('addPlayerModal').style.display = 'flex';
        } else if (state.statsReturnMenu === 'tournamentMatch') {
            hooks.returnFromStatsToMatchDetail?.();
        } else {
            const showId = STATS_RETURN_OVERLAYS[state.statsReturnMenu] || 'playersMenu';
            document.getElementById(showId).style.display = 'flex';
        }
    });

    document.getElementById('addPlayerBtn')?.addEventListener('click', () => {
        const nameInput = document.getElementById('newPlayerName');
        const passInput = document.getElementById('newPlayerPass');
        const name = nameInput.value.trim();
        const password = passInput.value;

        if (!name) {
            alert(t('bitteName'));
            return;
        }
        if (state.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
            alert(t('nameExistiert'));
            return;
        }

        const avatarImage = normalizeAvatarImage(newPlayerAvatarImage);
        const newPlayer = {
            id: createId(),
            name,
            password,
            elo: 300,
            wins: 0,
            losses: 0,
            draws: 0
        };
        if (avatarImage) newPlayer.avatarImage = avatarImage;
        state.players.push(newPlayer);

        savePlayers();
        nameInput.value = '';
        passInput.value = '';
        newPlayerAvatarImage = '';
        const addAvatarInput = document.getElementById('newPlayerAvatarInput');
        if (addAvatarInput) addAvatarInput.value = '';
        renderNewAvatarPreview?.();
        renderPlayersList();
        hooks.renderGlobalStatistics?.();
    });

    document.getElementById('savePlayerEditBtn')?.addEventListener('click', savePlayerEdit);
    document.getElementById('cancelEditPlayerBtn')?.addEventListener('click', () => {
        editingPlayerId = null;
        document.getElementById('editPlayerModal').style.display = 'none';
    });

    document.getElementById('eloRangeSelect')?.addEventListener('change', (e) => {
        state.eloChartCount = e.target.value;
        if (state.currentProfilePlayerId) {
            const p = getPlayerById(state.currentProfilePlayerId);
            if (p) drawEloChart(p);
        }
    });
    document.getElementById('eloPeriodSelect')?.addEventListener('change', (e) => {
        state.eloChartPeriod = e.target.value;
        if (state.currentProfilePlayerId) {
            const p = getPlayerById(state.currentProfilePlayerId);
            if (p) drawEloChart(p);
        }
    });

    window.addEventListener('resize', () => {
        if (state.currentProfilePlayerId && document.getElementById('playerStatsModal')?.style.display !== 'none') {
            const profilePlayer = getPlayerById(state.currentProfilePlayerId);
            if (profilePlayer) drawEloChart(profilePlayer);
        }
    });
}

export {
    renderPlayersList,
    openPlayerStats,
    renderPlayerStats,
    updateSelectedPlayerButtons,
    initPlayers
};
