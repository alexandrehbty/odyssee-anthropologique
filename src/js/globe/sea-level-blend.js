/**
 * src/js/globe/sea-level-blend.js
 * Animation fluide du niveau marin sur le Globe 3D (Palier 2) :
 * - Aucun curseur manuel : déclenchée uniquement par les boutons d'époques (frise)
 * - Fondu enchaîné sur 900 ms sur un <canvas> hors écran (2048x1024)
 * - Utilise les textures GEBCO locales (.webp) dès qu'elles existent ; sinon synthétise
 *   un rendu paléogéographique progressif sans erreur CORS ni fuite CPU
 * - Respect strict de prefers-reduced-motion et cancelAnimationFrame systématique
 */

import { resolvePath } from '../core/data-loader.js';
import { prefersReducedMotion } from '../core/layout.js';

const CANVAS_WIDTH = 2048;
const CANVAS_HEIGHT = 1024;
const DEFAULT_DURATION_MS = 900;

/**
 * Charge une image avec CORS anonyme et vérifie qu'elle contient réellement des pixels.
 * @param {string} url
 * @returns {Promise<HTMLImageElement | null>}
 */
function loadImageSafe(url) {
    return new Promise((resolve) => {
        if (!url) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                resolve(img);
            } else {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

/**
 * Crée un canvas pré-calculé à partir d'une image de base avec un traitement visuel doux
 * lorsque les textures GEBCO locales (-120 m / Holocène) ne sont pas encore générées.
 * Dès que les fichiers assets/textures/*.webp sont présents, ils sont utilisés directement.
 */
function createSyntheticPaleoCanvas(baseImage, seaLevelMeters) {
    const c = document.createElement('canvas');
    c.width = CANVAS_WIDTH;
    c.height = CANVAS_HEIGHT;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    try {
        ctx.drawImage(baseImage, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    } catch {
        return null;
    }

    if (seaLevelMeters <= -100) {
        // Paléolithique (~ -120 m) : teinte glaciaire, calottes polaires étendues et plateau continental plus clair
        const iceNorth = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT * 0.28);
        iceNorth.addColorStop(0, 'rgba(226, 232, 240, 0.72)');
        iceNorth.addColorStop(0.55, 'rgba(186, 230, 253, 0.28)');
        iceNorth.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = iceNorth;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT * 0.28);

        const iceSouth = ctx.createLinearGradient(0, CANVAS_HEIGHT, 0, CANVAS_HEIGHT * 0.78);
        iceSouth.addColorStop(0, 'rgba(226, 232, 240, 0.65)');
        iceSouth.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = iceSouth;
        ctx.fillRect(0, CANVAS_HEIGHT * 0.78, CANVAS_WIDTH, CANVAS_HEIGHT * 0.22);

        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgba(191, 219, 254, 0.88)';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.globalCompositeOperation = 'source-over';
    } else if (seaLevelMeters < 0) {
        // Néolithique / Transgression holocène (~ -10 m) : nuance côtière intermédiaire
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = 'rgba(219, 234, 254, 0.94)';
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        ctx.globalCompositeOperation = 'source-over';
    }

    return c;
}

/**
 * Initialise le contrôleur de fondu paléo-marin sur une instance globe.gl prête.
 *
 * @param {{
 *   globe: any,
 *   periods: Array<object>,
 *   fallbackBaseTextureUrl: string
 * }} config
 */
export function initSeaLevelBlend({ globe, periods, fallbackBaseTextureUrl }) {
    if (!globe) return null;

    const blendCanvas = document.createElement('canvas');
    blendCanvas.width = CANVAS_WIDTH;
    blendCanvas.height = CANVAS_HEIGHT;
    const blendCtx = blendCanvas.getContext('2d');

    // Cache clé de texture -> CanvasImageSource prêt à dessiner
    const sourceCache = new Map();
    let fallbackBaseImg = null;
    let currentKey = 'present';
    let currentSource = null;
    let rafId = null;
    let initializedMaterial = false;
    let transitionToken = 0;

    const stopAnimation = () => {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    };

    const applyCanvasToGlobe = () => {
        const mat = globe.globeMaterial?.();
        if (!mat || !mat.map) return false;

        if (!initializedMaterial) {
            mat.map.image = blendCanvas;
            initializedMaterial = true;
        }
        mat.map.needsUpdate = true;
        return true;
    };

    /**
     * Charge ou prépare la texture correspondant à une période donnée.
     */
    async function resolveTextureSource(periodObj) {
        const key = periodObj ? periodObj.key : 'present';
        if (sourceCache.has(key)) {
            return sourceCache.get(key);
        }

        const texturePath = periodObj?.texture
            ? resolvePath(periodObj.texture)
            : resolvePath('assets/textures/earth_present.webp');

        // 1. Priorité absolue : texture GEBCO locale précalculée (.webp)
        const localImg = await loadImageSafe(texturePath);
        if (localImg) {
            sourceCache.set(key, localImg);
            return localImg;
        }

        // 2. Repli propre tant que les textures GEBCO ne sont pas générées localement
        if (!fallbackBaseImg) {
            fallbackBaseImg =
                (await loadImageSafe(resolvePath('assets/textures/earth_present.webp'))) ||
                (await loadImageSafe(fallbackBaseTextureUrl));
        }

        if (!fallbackBaseImg) {
            return null;
        }

        const seaLevel = typeof periodObj?.seaLevelMeters === 'number' ? periodObj.seaLevelMeters : 0;
        const synthetic = createSyntheticPaleoCanvas(fallbackBaseImg, seaLevel);
        if (synthetic) {
            sourceCache.set(key, synthetic);
            return synthetic;
        }

        return null;
    }

    /**
     * Anime la transition vers la texture de la période demandée (900 ms).
     * @param {object | null} periodObj
     */
    async function transitionToPeriod(periodObj) {
        if (!blendCtx) return;

        const targetKey = periodObj ? periodObj.key : 'present';
        if (targetKey === currentKey && currentSource) {
            return;
        }

        const myToken = ++transitionToken;
        const targetSource = await resolveTextureSource(periodObj);

        // Une autre transition a démarré pendant le chargement
        if (myToken !== transitionToken || !targetSource) {
            return;
        }

        // Couleur d'atmosphère subtilement adaptée au climat de l'époque
        const seaLevel = typeof periodObj?.seaLevelMeters === 'number' ? periodObj.seaLevelMeters : 0;
        if (typeof globe.atmosphereColor === 'function') {
            if (seaLevel <= -100) {
                globe.atmosphereColor('#93c5fd'); // Halo glaciaire plus clair
            } else if (seaLevel < 0) {
                globe.atmosphereColor('#60a5fa'); // Transgression holocène
            } else {
                globe.atmosphereColor('#3b82f6'); // Bleu océanique actuel
            }
        }

        // Premier rendu ou préférence d'animations réduites -> bascule instantanée sans boucle rAF
        if (!currentSource || prefersReducedMotion()) {
            stopAnimation();
            blendCtx.globalAlpha = 1;
            blendCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            blendCtx.drawImage(targetSource, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            applyCanvasToGlobe();
            currentSource = targetSource;
            currentKey = targetKey;
            return;
        }

        // Capturer l'état actuel affiché pour un fondu propre même en cas de clics rapides
        const fromSnapshot = document.createElement('canvas');
        fromSnapshot.width = CANVAS_WIDTH;
        fromSnapshot.height = CANVAS_HEIGHT;
        const snapCtx = fromSnapshot.getContext('2d');
        snapCtx?.drawImage(blendCanvas, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

        stopAnimation();
        const startTime = performance.now();

        const step = (now) => {
            if (myToken !== transitionToken) {
                stopAnimation();
                return;
            }

            const rawProgress = Math.min((now - startTime) / DEFAULT_DURATION_MS, 1);
            // Courbe ease-in-out cubique douce
            const eased =
                rawProgress < 0.5
                    ? 4 * rawProgress * rawProgress * rawProgress
                    : 1 - Math.pow(-2 * rawProgress + 2, 3) / 2;

            blendCtx.globalAlpha = 1;
            blendCtx.drawImage(fromSnapshot, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            blendCtx.globalAlpha = eased;
            blendCtx.drawImage(targetSource, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            blendCtx.globalAlpha = 1;

            applyCanvasToGlobe();

            if (rawProgress < 1) {
                rafId = requestAnimationFrame(step);
            } else {
                stopAnimation();
                currentSource = targetSource;
                currentKey = targetKey;
            }
        };

        rafId = requestAnimationFrame(step);
    }

    // Pré-initialiser la source courante dès le démarrage
    const initialPresent = periods.find((p) => p.seaLevelMeters === 0) ?? null;
    resolveTextureSource(initialPresent).then((src) => {
        if (src && !currentSource && blendCtx) {
            blendCtx.globalAlpha = 1;
            blendCtx.drawImage(src, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            currentSource = src;
            currentKey = 'present';
        }
    });

    // Écouter les changements d'époque déclenchés par la frise
    const onPeriodChange = (event) => {
        const periodObj = event.detail?.period ?? null;
        transitionToPeriod(periodObj);
    };
    window.addEventListener('odyssee:periodchange', onPeriodChange);

    // Effet discret sur le badge de niveau marin lors de la transition
    const onBadgePulse = (event) => {
        const badge = document.getElementById('sea-level-badge');
        if (!badge || prefersReducedMotion()) return;
        badge.classList.add('ring-2', 'ring-blue-400/70');
        window.setTimeout(() => badge.classList.remove('ring-2', 'ring-blue-400/70'), 900);
    };
    window.addEventListener('odyssee:periodchange', onBadgePulse);

    return {
        transitionToPeriod,
        destroy: () => {
            stopAnimation();
            window.removeEventListener('odyssee:periodchange', onPeriodChange);
            window.removeEventListener('odyssee:periodchange', onBadgePulse);
        },
    };
}
