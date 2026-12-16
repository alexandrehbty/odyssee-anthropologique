/**
 * src/js/museum/image-hotspots.js
 * Annotations iconographiques interactives (x% / y%) et zoom profond sur détail (Palier 2).
 * - Pastilles cliquables (.hotspot-dot) positionnées en pourcentages sur l'œuvre
 * - Zoom fluide centré sur le détail sélectionné (transform-origin dynamique)
 * - Synchronisation bidirectionnelle avec la liste « Repères iconographiques »
 * - Accessibilité clavier (Tab, Escape pour réinitialiser le zoom) et respect de prefers-reduced-motion
 */

import { getLocalizedField } from '../core/data-loader.js';
import { getCurrentLang, prefersReducedMotion } from '../core/layout.js';

const COPY = {
    fr: {
        zoomIn: 'Zoomer',
        zoomOut: 'Dézoomer',
        resetZoom: 'Vue entière',
        togglePinsShow: 'Afficher les repères',
        togglePinsHide: 'Masquer les repères',
        clickHint: 'Cliquez sur une pastille numérotée ou un repère ci-dessous pour zoomer sur le détail.',
        closeDetail: 'Fermer l’annotation',
        detailPrefix: 'Détail',
        noHotspots: 'Aucun repère annoté pour cette œuvre.',
    },
    en: {
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        resetZoom: 'Full view',
        togglePinsShow: 'Show markers',
        togglePinsHide: 'Hide markers',
        clickHint: 'Click a numbered marker or highlight below to zoom into that detail.',
        closeDetail: 'Close annotation',
        detailPrefix: 'Detail',
        noHotspots: 'No annotated highlights for this artwork.',
    },
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.6;
const DETAIL_ZOOM = 2.05;

let activeCleanup = null;

/**
 * Monte le système d'annotations et de zoom sur la fiche d'œuvre courante.
 *
 * @param {object} work
 */
export function mountImageHotspots(work) {
    if (typeof activeCleanup === 'function') {
        activeCleanup();
        activeCleanup = null;
    }

    const stage = document.getElementById('artwork-stage');
    const img = document.getElementById('artwork-main-img');
    const layer = document.getElementById('artwork-hotspots-layer');
    const controlsMount = document.getElementById('artwork-zoom-controls');
    const detailBanner = document.getElementById('hotspot-active-card');
    const listEl = document.getElementById('hotspots-list');

    if (!stage || !img || !layer) return null;

    const lang = getCurrentLang();
    const t = COPY[lang] ?? COPY.fr;
    const hotspots = Array.isArray(work?.hotspots) ? work.hotspots : [];
    const reducedMotion = prefersReducedMotion();

    let zoomLevel = 1;
    let originX = 50;
    let originY = 50;
    let activeIndex = null;
    let pinsVisible = true;

    // Créer un conteneur interne qui zoome l'image ET ses pastilles ensemble
    // afin que les coordonnées x%/y% restent parfaitement alignées au zoom.
    let viewport = stage.querySelector('#artwork-zoom-viewport');
    if (!viewport) {
        viewport = document.createElement('div');
        viewport.id = 'artwork-zoom-viewport';
        viewport.className = 'relative w-full h-full';
        if (!reducedMotion) {
            viewport.style.transition = 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)';
        }
        stage.insertBefore(viewport, stage.firstChild);
        viewport.appendChild(img);
        viewport.appendChild(layer);
    }

    img.style.transition = 'none';
    img.style.transform = 'none';

    function applyTransform() {
        viewport.style.transformOrigin = `${originX}% ${originY}%`;
        viewport.style.transform = `scale(${zoomLevel})`;

        // Compenser l'échelle sur les pastilles pour qu'elles restent lisibles sans devenir géantes
        const inverseScale = 1 / Math.sqrt(zoomLevel);
        layer.querySelectorAll('.hotspot-dot').forEach((dot) => {
            dot.style.setProperty('--pin-scale', String(inverseScale));
            dot.style.transform = `translate(-50%, -50%) scale(${inverseScale})`;
        });

        updateToolbarState();
    }

    function updateToolbarState() {
        const zoomLabel = document.getElementById('zoom-level-readout');
        const resetBtn = document.getElementById('btn-zoom-reset');
        const zoomInBtn = document.getElementById('btn-zoom-in');
        const zoomOutBtn = document.getElementById('btn-zoom-out');
        const toggleBtn = document.getElementById('btn-toggle-hotspots');

        if (zoomLabel) {
            zoomLabel.textContent = `${Math.round(zoomLevel * 100)}%`;
        }
        if (resetBtn) {
            resetBtn.disabled = zoomLevel === 1 && activeIndex === null;
        }
        if (zoomInBtn) {
            zoomInBtn.disabled = zoomLevel >= MAX_ZOOM - 0.01;
        }
        if (zoomOutBtn) {
            zoomOutBtn.disabled = zoomLevel <= MIN_ZOOM + 0.01;
        }
        if (toggleBtn) {
            toggleBtn.setAttribute('aria-pressed', String(pinsVisible));
            toggleBtn.textContent = pinsVisible ? t.togglePinsHide : t.togglePinsShow;
        }
    }

    function renderActiveCard() {
        if (!detailBanner) return;

        if (activeIndex === null || !hotspots[activeIndex]) {
            detailBanner.classList.add('hidden');
            detailBanner.innerHTML = '';
            return;
        }

        const hs = hotspots[activeIndex];
        const label = getLocalizedField(hs.label, lang);
        const detail = getLocalizedField(hs.detail, lang);

        detailBanner.classList.remove('hidden');
        detailBanner.innerHTML = `
      <div class="p-4 bg-blue-950/75 border-t border-blue-500/40 flex items-start justify-between gap-3 animate-fade-in-up">
        <div class="min-w-0">
          <p class="text-[11px] font-bold uppercase tracking-wider text-blue-300 mb-0.5">
            ${t.detailPrefix} ${activeIndex + 1} / ${hotspots.length}
          </p>
          <h3 class="font-display text-base font-bold text-slate-50 mb-1">${label}</h3>
          <p class="text-xs sm:text-sm text-slate-200 leading-relaxed">${detail}</p>
        </div>
        <button
          type="button"
          id="btn-close-hotspot-card"
          aria-label="${t.closeDetail}"
          class="shrink-0 w-7 h-7 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center transition"
        >✕</button>
      </div>
    `;

        document.getElementById('btn-close-hotspot-card')?.addEventListener('click', () => {
            resetView();
        });
    }

    function syncActiveHighlights() {
        layer.querySelectorAll('.hotspot-dot').forEach((dot) => {
            const idx = Number(dot.dataset.hotspotIndex);
            const isSelected = idx === activeIndex;
            dot.classList.toggle('is-active', isSelected);
            dot.setAttribute('aria-pressed', String(isSelected));
        });

        if (listEl) {
            listEl.querySelectorAll('[data-hotspot-item]').forEach((itemBtn) => {
                const idx = Number(itemBtn.dataset.hotspotItem);
                const isSelected = idx === activeIndex;
                itemBtn.setAttribute('aria-pressed', String(isSelected));
                itemBtn.classList.toggle('border-blue-400', isSelected);
                itemBtn.classList.toggle('bg-blue-600/20', isSelected);
                itemBtn.classList.toggle('border-slate-800', !isSelected);
                itemBtn.classList.toggle('bg-slate-900/80', !isSelected);
            });
        }

        renderActiveCard();
    }

    function focusHotspot(index) {
        const hs = hotspots[index];
        if (!hs) return;

        if (activeIndex === index) {
            resetView();
            return;
        }

        activeIndex = index;
        originX = Math.max(8, Math.min(92, Number(hs.x) || 50));
        originY = Math.max(8, Math.min(92, Number(hs.y) || 50));
        zoomLevel = DETAIL_ZOOM;
        pinsVisible = true;
        layer.classList.remove('hidden');

        applyTransform();
        syncActiveHighlights();
    }

    function resetView() {
        activeIndex = null;
        zoomLevel = 1;
        originX = 50;
        originY = 50;
        applyTransform();
        syncActiveHighlights();
    }

    // 1. Injecter les pastilles cliquables sur le calque
    layer.innerHTML = '';
    layer.classList.toggle('hidden', !pinsVisible);

    hotspots.forEach((hs, idx) => {
        const label = getLocalizedField(hs.label, lang);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hotspot-dot pointer-events-auto';
        btn.dataset.hotspotIndex = String(idx);
        btn.style.left = `${hs.x}%`;
        btn.style.top = `${hs.y}%`;
        btn.setAttribute('aria-label', `${t.detailPrefix} ${idx + 1} : ${label}`);
        btn.setAttribute('aria-pressed', 'false');
        btn.title = label;
        btn.textContent = String(idx + 1);

        btn.addEventListener('click', (event) => {
            event.stopPropagation();
            focusHotspot(idx);
        });

        layer.appendChild(btn);
    });

    // 2. Injecter la barre d'outils de zoom & bascule des pastilles
    if (controlsMount) {
        controlsMount.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950/85 border-b border-slate-800/80 text-xs">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            id="btn-zoom-out"
            aria-label="${t.zoomOut}"
            class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-bold transition"
          >−</button>
          <span id="zoom-level-readout" class="min-w-[3.1rem] text-center font-mono text-blue-300">100%</span>
          <button
            type="button"
            id="btn-zoom-in"
            aria-label="${t.zoomIn}"
            class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 font-bold transition"
          >+</button>
          <button
            type="button"
            id="btn-zoom-reset"
            disabled
            class="ml-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-medium transition"
          >${t.resetZoom}</button>
        </div>

        ${hotspots.length
                ? `
              <button
                type="button"
                id="btn-toggle-hotspots"
                aria-pressed="true"
                class="px-3 py-1 rounded-full bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-blue-200 font-semibold transition"
              >${t.togglePinsHide}</button>
            `
                : `<span class="text-slate-500">${t.noHotspots}</span>`
            }
      </div>
    `;

        document.getElementById('btn-zoom-in')?.addEventListener('click', () => {
            zoomLevel = Math.min(MAX_ZOOM, Number((zoomLevel + 0.4).toFixed(2)));
            applyTransform();
        });

        document.getElementById('btn-zoom-out')?.addEventListener('click', () => {
            zoomLevel = Math.max(MIN_ZOOM, Number((zoomLevel - 0.4).toFixed(2)));
            if (zoomLevel <= 1.01) {
                resetView();
            } else {
                applyTransform();
            }
        });

        document.getElementById('btn-zoom-reset')?.addEventListener('click', resetView);

        document.getElementById('btn-toggle-hotspots')?.addEventListener('click', () => {
            pinsVisible = !pinsVisible;
            layer.classList.toggle('hidden', !pinsVisible);
            if (!pinsVisible && activeIndex !== null) {
                resetView();
            } else {
                updateToolbarState();
            }
        });
    }

    // 3. Rendre la liste « Repères iconographiques » interactive (clic = zoom sur l'œuvre)
    if (listEl && hotspots.length) {
        listEl.querySelectorAll('[data-hotspot-item]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const idx = Number(btn.dataset.hotspotItem);
                focusHotspot(idx);
                stage.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
            });
        });
    }

    // Clic direct sur l'image zoomée -> réinitialise ou zoome au point cliqué
    const onStageClick = (event) => {
        if (event.target.closest('.hotspot-dot')) return;
        if (zoomLevel > 1) {
            resetView();
        } else {
            const rect = stage.getBoundingClientRect();
            originX = Math.max(10, Math.min(90, ((event.clientX - rect.left) / rect.width) * 100));
            originY = Math.max(10, Math.min(90, ((event.clientY - rect.top) / rect.height) * 100));
            zoomLevel = 1.85;
            applyTransform();
        }
    };
    stage.addEventListener('click', onStageClick);

    // Touche Escape -> réinitialiser le zoom et fermer le détail
    const onKeyDown = (event) => {
        if (event.key === 'Escape' && (zoomLevel > 1 || activeIndex !== null)) {
            resetView();
        }
    };
    document.addEventListener('keydown', onKeyDown);

    applyTransform();
    syncActiveHighlights();

    activeCleanup = () => {
        stage.removeEventListener('click', onStageClick);
        document.removeEventListener('keydown', onKeyDown);
    };

    return { focusHotspot, resetView, destroy: activeCleanup };
}
