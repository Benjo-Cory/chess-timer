import test from 'node:test';
import assert from 'node:assert/strict';
import {
    AVATAR_IMAGE_MAX_LENGTH,
    normalizeAvatarImage
} from '../js/logic/avatars.js';

test('Profilbilder: gültige Bild-Data-URLs werden übernommen', () => {
    const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    assert.equal(normalizeAvatarImage(jpeg), jpeg);
    assert.equal(normalizeAvatarImage('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');
    assert.equal(normalizeAvatarImage('data:image/webp;base64,UklGRg=='), 'data:image/webp;base64,UklGRg==');
    assert.equal(normalizeAvatarImage(`  ${jpeg}  `), jpeg);
});

test('Profilbilder: Emojis, Skripte und fremde Formate werden verworfen', () => {
    assert.equal(normalizeAvatarImage('🦁'), '');
    assert.equal(normalizeAvatarImage(''), '');
    assert.equal(normalizeAvatarImage(null), '');
    assert.equal(normalizeAvatarImage(undefined), '');
    assert.equal(normalizeAvatarImage(42), '');
    assert.equal(normalizeAvatarImage('data:image/svg+xml;base64,PHN2Zz4='), '');
    assert.equal(normalizeAvatarImage('data:text/html;base64,PHNjcmlwdD4='), '');
    assert.equal(normalizeAvatarImage('javascript:alert(1)'), '');
    assert.equal(normalizeAvatarImage('data:image/png;base64,PHNjcmlwdD4="><script>'), '');
});

test('Profilbilder: zu große Daten werden abgelehnt', () => {
    const prefix = 'data:image/jpeg;base64,';
    const tooLong = prefix + 'A'.repeat(AVATAR_IMAGE_MAX_LENGTH - prefix.length + 1);
    assert.equal(normalizeAvatarImage(tooLong), '');
    const atLimit = prefix + 'A'.repeat(AVATAR_IMAGE_MAX_LENGTH - prefix.length);
    assert.equal(normalizeAvatarImage(atLimit).length, AVATAR_IMAGE_MAX_LENGTH);
});
