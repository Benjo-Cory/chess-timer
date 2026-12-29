// Profilbilder: Validierung gespeicherter Bild-Data-URLs (reine Logik)

export const AVATAR_IMAGE_MAX_LENGTH = 400000;

const AVATAR_DATA_URL_PATTERN = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function normalizeAvatarImage(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > AVATAR_IMAGE_MAX_LENGTH) return '';
    return AVATAR_DATA_URL_PATTERN.test(trimmed) ? trimmed : '';
}
