// Profilbild-Import: Bilddatei einlesen, quadratisch zuschneiden und verkleinern

import { normalizeAvatarImage } from './logic/avatars.js';

const AVATAR_SIZE = 128;
const JPEG_QUALITY = 0.82;
const BACKGROUND_COLOR = '#1e1e1e';

export function processAvatarFile(file) {
    return new Promise((resolve, reject) => {
        if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
            reject(new Error('not-an-image'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read-failed'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('decode-failed'));
            img.onload = () => {
                try {
                    if (!img.width || !img.height) {
                        reject(new Error('empty-image'));
                        return;
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = AVATAR_SIZE;
                    canvas.height = AVATAR_SIZE;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        reject(new Error('canvas-unavailable'));
                        return;
                    }
                    ctx.fillStyle = BACKGROUND_COLOR;
                    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);

                    // Bild mittig zuschneiden (cover) und auf 128x128 skalieren
                    const scale = Math.max(AVATAR_SIZE / img.width, AVATAR_SIZE / img.height);
                    const drawWidth = img.width * scale;
                    const drawHeight = img.height * scale;
                    const dx = (AVATAR_SIZE - drawWidth) / 2;
                    const dy = (AVATAR_SIZE - drawHeight) / 2;
                    ctx.drawImage(img, dx, dy, drawWidth, drawHeight);

                    const dataUrl = normalizeAvatarImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
                    if (!dataUrl) {
                        reject(new Error('encode-failed'));
                        return;
                    }
                    resolve(dataUrl);
                } catch (err) {
                    reject(err);
                }
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}
