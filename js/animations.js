// Hintergrund-Animation im Hauptmenü (Schachfiguren-Canvas), respektiert Reduced Motion

import { state } from './state.js';
import { prefersReducedMotion } from './core.js';

const MENU_PIECE_CHARS = ['♞', '♜', '♛', '♟', '♚', '♝'];
let mainMenuCanvas = null;
let menuAnimCtx = null;
let menuAnimPieces = [];
let menuAnimFrame = null;
let menuAnimLast = 0;
let menuAnimW = 0;
let menuAnimH = 0;

function traceBishopPath(ctx, s, cx, cy) {
    ctx.beginPath();
    ctx.moveTo(cx - 0.28 * s, cy + 0.48 * s);
    ctx.quadraticCurveTo(cx - 0.31 * s, cy + 0.48 * s, cx - 0.30 * s, cy + 0.44 * s);
    ctx.quadraticCurveTo(cx - 0.29 * s, cy + 0.40 * s, cx - 0.20 * s, cy + 0.39 * s);
    ctx.lineTo(cx - 0.17 * s, cy + 0.38 * s);
    ctx.lineTo(cx - 0.08 * s, cy + 0.30 * s);
    ctx.lineTo(cx - 0.08 * s, cy + 0.24 * s);
    ctx.bezierCurveTo(cx - 0.20 * s, cy + 0.16 * s, cx - 0.20 * s, cy - 0.08 * s, cx - 0.07 * s, cy - 0.20 * s);
    ctx.bezierCurveTo(cx - 0.03 * s, cy - 0.26 * s, cx - 0.015 * s, cy - 0.34 * s, cx - 0.02 * s, cy - 0.44 * s);
    ctx.quadraticCurveTo(cx, cy - 0.49 * s, cx + 0.02 * s, cy - 0.44 * s);
    ctx.bezierCurveTo(cx + 0.015 * s, cy - 0.34 * s, cx + 0.03 * s, cy - 0.26 * s, cx + 0.07 * s, cy - 0.20 * s);
    ctx.bezierCurveTo(cx + 0.20 * s, cy - 0.08 * s, cx + 0.20 * s, cy + 0.16 * s, cx + 0.08 * s, cy + 0.24 * s);
    ctx.lineTo(cx + 0.08 * s, cy + 0.30 * s);
    ctx.lineTo(cx + 0.17 * s, cy + 0.38 * s);
    ctx.lineTo(cx + 0.20 * s, cy + 0.39 * s);
    ctx.quadraticCurveTo(cx + 0.29 * s, cy + 0.40 * s, cx + 0.30 * s, cy + 0.44 * s);
    ctx.quadraticCurveTo(cx + 0.31 * s, cy + 0.48 * s, cx + 0.28 * s, cy + 0.48 * s);
    ctx.closePath();
}

function fillMenuPiece(ctx, piece, cx, cy, fillStyle) {
    ctx.fillStyle = fillStyle;
    if (piece.char === '♝') {
        traceBishopPath(ctx, piece.size, cx, cy);
        ctx.fill('nonzero');
    } else {
        ctx.font = `${piece.size}px "Segoe UI Symbol", "DejaVu Sans", "Arial Unicode MS", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(piece.char, cx, cy);
    }
}

function createMenuPieceSprite(piece) {
    const sprite = document.createElement('canvas');
    const dim = Math.ceil(piece.size * 2.4);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    sprite.width = Math.floor(dim * dpr);
    sprite.height = Math.floor(dim * dpr);
    const sctx = sprite.getContext('2d');
    sctx.scale(dpr, dpr);

    const cx = dim / 2;
    const cy = dim / 2;

    sctx.font = `${piece.size}px "Segoe UI Symbol", "DejaVu Sans", "Arial Unicode MS", sans-serif`;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';

    sctx.save();
    sctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    sctx.shadowBlur = piece.size * 0.18;
    sctx.shadowOffsetX = piece.size * 0.05;
    sctx.shadowOffsetY = piece.size * 0.1;

    const depthSteps = 6;
    const depth = piece.size * 0.075;
    for (let i = depthSteps; i >= 1; i--) {
        const t = i / depthSteps;
        const shade = Math.round(35 + 40 * (1 - t));
        fillMenuPiece(sctx, piece, cx + depth * t * 0.55, cy + depth * t, `rgba(${shade}, ${shade}, ${shade}, 0.95)`);
    }
    sctx.restore();

    const faceGradient = sctx.createLinearGradient(0, cy - piece.size * 0.5, 0, cy + piece.size * 0.5);
    faceGradient.addColorStop(0, '#ffffff');
    faceGradient.addColorStop(0.42, '#dcdcdc');
    faceGradient.addColorStop(0.75, '#a8a8a8');
    faceGradient.addColorStop(1, '#6e6e6e');
    fillMenuPiece(sctx, piece, cx, cy, faceGradient);

    const glossGradient = sctx.createLinearGradient(0, cy - piece.size * 0.5, 0, cy);
    glossGradient.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
    glossGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    fillMenuPiece(sctx, piece, cx, cy, glossGradient);

    if (piece.char === '♝') {
        sctx.save();
        sctx.globalCompositeOperation = 'destination-out';
        sctx.lineCap = 'round';
        sctx.lineWidth = piece.size * 0.04;
        sctx.beginPath();
        sctx.moveTo(cx + piece.size * 0.10, cy - piece.size * 0.09);
        sctx.lineTo(cx - piece.size * 0.02, cy - piece.size * 0.19);
        sctx.stroke();
        sctx.restore();
    }

    return { canvas: sprite, dim };
}

function randomMenuPiece(isInitial = false) {
    const size = 26 + Math.random() * 40;
    const w = menuAnimW || window.innerWidth;
    const h = menuAnimH || window.innerHeight;
    const char = MENU_PIECE_CHARS[Math.floor(Math.random() * MENU_PIECE_CHARS.length)];
    const radiusFactors = {
        '♟': 0.42,
        '♞': 0.48,
        '♜': 0.48,
        '♛': 0.52,
        '♚': 0.52,
        '♝': 0.46
    };
    const piece = {
        char,
        size,
        x: Math.random() * w,
        y: isInitial ? Math.random() * h : -size - Math.random() * h * 0.6,
        vy: isInitial ? 10 + Math.random() * 35 : 5 + Math.random() * 25,
        gravity: 9 + Math.random() * 13,
        maxV: 55 + Math.random() * 70,
        vx: (Math.random() - 0.5) * 30,
        radius: size * (radiusFactors[char] || 0.45),
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.5
    };
    piece.sprite = createMenuPieceSprite(piece);
    return piece;
}

function resizeMainMenuCanvas() {
    if (!mainMenuCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    menuAnimW = mainMenuCanvas.clientWidth || window.innerWidth;
    menuAnimH = mainMenuCanvas.clientHeight || window.innerHeight;
    mainMenuCanvas.width = Math.floor(menuAnimW * dpr);
    mainMenuCanvas.height = Math.floor(menuAnimH * dpr);
    menuAnimCtx = mainMenuCanvas.getContext('2d');
    if (menuAnimCtx) {
        menuAnimCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const desiredCount = Math.max(26, Math.min(80, Math.round((menuAnimW * menuAnimH) / 12000)));
    if (menuAnimPieces.length === 0) {
        for (let i = 0; i < desiredCount; i++) {
            menuAnimPieces.push(randomMenuPiece(true));
        }
    } else if (menuAnimPieces.length < desiredCount) {
        while (menuAnimPieces.length < desiredCount) {
            menuAnimPieces.push(randomMenuPiece(false));
        }
    } else if (menuAnimPieces.length > desiredCount) {
        menuAnimPieces.length = desiredCount;
    }
}

function resolveMenuPieceCollisions() {
    const restitution = 0.6;
    for (let i = 0; i < menuAnimPieces.length; i++) {
        const a = menuAnimPieces[i];
        for (let j = i + 1; j < menuAnimPieces.length; j++) {
            const b = menuAnimPieces[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.radius + b.radius;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minDist * minDist) continue;

            let dist = Math.sqrt(distSq);
            let nx, ny;
            if (dist < 0.001) {
                const randAngle = Math.random() * Math.PI * 2;
                nx = Math.cos(randAngle);
                ny = Math.sin(randAngle);
                dist = 0.001;
            } else {
                nx = dx / dist;
                ny = dy / dist;
            }

            const overlap = (minDist - dist) * 0.5;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal > 0) continue;

            const impulse = -(1 + restitution) * velAlongNormal / 2;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;

            const tangentX = -ny;
            const tangentY = nx;
            const relTangent = rvx * tangentX + rvy * tangentY;
            a.spin += relTangent * 0.004;
            b.spin -= relTangent * 0.004;
        }
    }
}

function updateMenuPieces(dt) {
    menuAnimPieces.forEach(p => {
        p.vy = Math.min(p.vy + p.gravity * dt, p.maxV);
        p.y += p.vy * dt;
        p.x += p.vx * dt;
        p.angle += p.spin * dt;

        if (p.x < p.radius) {
            p.x = p.radius;
            p.vx = Math.abs(p.vx) * 0.8;
        } else if (p.x > menuAnimW - p.radius) {
            p.x = menuAnimW - p.radius;
            p.vx = -Math.abs(p.vx) * 0.8;
        }

        if (p.y - p.size > menuAnimH + 60) {
            Object.assign(p, randomMenuPiece(false));
        }
    });

    resolveMenuPieceCollisions();
}

function drawMenuPieces() {
    if (!menuAnimCtx) return;
    menuAnimCtx.clearRect(0, 0, menuAnimW, menuAnimH);
    menuAnimCtx.globalAlpha = 0.32;
    menuAnimPieces.forEach(p => {
        if (!p.sprite) return;
        menuAnimCtx.save();
        menuAnimCtx.translate(p.x, p.y);
        menuAnimCtx.rotate(p.angle);
        const half = p.sprite.dim / 2;
        menuAnimCtx.drawImage(p.sprite.canvas, -half, -half, p.sprite.dim, p.sprite.dim);
        menuAnimCtx.restore();
    });
    menuAnimCtx.globalAlpha = 1;
}

function menuAnimLoop(now) {
    const mainMenu = document.getElementById('mainMenu');
    if (!state.isMenuAnimationEnabled || prefersReducedMotion() || !mainMenu || mainMenu.style.display === 'none') {
        menuAnimFrame = null;
        return;
    }
    const dt = Math.min((now - menuAnimLast) / 1000, 0.05);
    menuAnimLast = now;
    updateMenuPieces(dt);
    drawMenuPieces();
    menuAnimFrame = requestAnimationFrame(menuAnimLoop);
}

function startMenuAnimation() {
    const mainMenu = document.getElementById('mainMenu');
    if (!state.isMenuAnimationEnabled || !mainMenuCanvas || !mainMenu) return;
    if (prefersReducedMotion()) {
        stopMenuAnimation();
        return;
    }
    if (mainMenu.style.display === 'none') return;
    mainMenu.classList.add('menu-anim-enabled');
    resizeMainMenuCanvas();
    if (!menuAnimFrame) {
        menuAnimLast = performance.now();
        menuAnimFrame = requestAnimationFrame(menuAnimLoop);
    }
}

function stopMenuAnimation() {
    const mainMenu = document.getElementById('mainMenu');
    if (mainMenu) mainMenu.classList.remove('menu-anim-enabled');
    if (menuAnimFrame) {
        cancelAnimationFrame(menuAnimFrame);
        menuAnimFrame = null;
    }
    if (menuAnimCtx) {
        menuAnimCtx.clearRect(0, 0, menuAnimW, menuAnimH);
    }
}

export function initAnimations() {
    mainMenuCanvas = document.getElementById('mainMenuCanvas');
    const mainMenu = document.getElementById('mainMenu');
    if (!mainMenuCanvas || !mainMenu) return;

    const menuAnimationToggle = document.getElementById('menuAnimationToggle');
    if (menuAnimationToggle) {
        menuAnimationToggle.checked = state.isMenuAnimationEnabled;
        menuAnimationToggle.addEventListener('change', (e) => {
            state.isMenuAnimationEnabled = e.target.checked;
            localStorage.setItem('chessClockMenuAnimation', String(state.isMenuAnimationEnabled));
            if (state.isMenuAnimationEnabled) {
                startMenuAnimation();
            } else {
                stopMenuAnimation();
            }
        });
    }

    window.addEventListener('resize', () => {
        if (mainMenu.classList.contains('menu-anim-enabled')) {
            resizeMainMenuCanvas();
        }
    });

    const observer = new MutationObserver(() => {
        if (mainMenu.style.display === 'none') {
            stopMenuAnimation();
        } else if (state.isMenuAnimationEnabled) {
            startMenuAnimation();
        }
    });
    observer.observe(mainMenu, { attributes: true, attributeFilter: ['style'] });

    if (window.matchMedia) {
        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => {
            if (mediaQuery.matches) {
                stopMenuAnimation();
            } else if (state.isMenuAnimationEnabled && mainMenu.style.display !== 'none') {
                startMenuAnimation();
            }
        };
        if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onChange);
    }

    startMenuAnimation();
}
