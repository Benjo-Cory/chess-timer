// Backup: alle chessClock-Einstellungen und Daten exportieren/importieren

import { GAME_STATE_KEY } from './state.js';
import { t } from '../i18n.js';

export function initBackup() {
    document.getElementById('exportBackupBtn')?.addEventListener('click', () => {
        const data = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('chessClock') && key !== GAME_STATE_KEY) {
                data[key] = localStorage.getItem(key);
            }
        }
        const backup = {
            app: 'chess-clock',
            version: 1,
            exportedAt: new Date().toISOString(),
            data
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `schachuhr-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    document.getElementById('importBackupBtn')?.addEventListener('click', () => {
        document.getElementById('importBackupInput')?.click();
    });

    document.getElementById('importBackupInput')?.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            let parsed = null;
            try {
                parsed = JSON.parse(reader.result);
            } catch (err) {
                alert(t('backupUngueltig'));
                return;
            }
            if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
                alert(t('backupUngueltig'));
                return;
            }
            const entries = Object.keys(parsed.data).filter(k => k.startsWith('chessClock'));
            if (entries.length === 0) {
                alert(t('backupUngueltig'));
                return;
            }
            if (!confirm(t('backupImportBestaetigen'))) return;
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith('chessClock')) keysToRemove.push(key);
            }
            keysToRemove.forEach(k => localStorage.removeItem(k));
            entries.forEach(key => {
                const value = parsed.data[key];
                if (typeof value === 'string') localStorage.setItem(key, value);
            });
            alert(t('backupImportErfolg'));
            location.reload();
        };
        reader.readAsText(file);
    });
}
