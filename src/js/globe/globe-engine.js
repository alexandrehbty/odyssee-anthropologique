/**
 * src/js/globe/globe-engine.js
 * Moteur WebGL HiDPI du Globe 3D (globe.gl) :
 * - Frise chronologique verticale interactive à gauche (de l'époque la plus ancienne en haut
 *   à la plus récente en bas), déclenchant la découverte des œuvres de l'époque et la transition
 *   de niveau marin GEBCO
 * - Aucun rappel de polygonsData() lors du changement d'époque ou survol
 * - Marqueurs vectoriels HTML (.map-pin), ondes (.ringsData) et séparation clic / drag (< 6 px)
 */

import {
    loadAllData,
    getLocalizedField,
    getWorkContent,
    filterWorks,
    resolvePath,
} from '../core/data-loader.js';
import { initLayout, getCurrentLang, prefersReducedMotion } from '../core/layout.js';
import { initSeaLevelBlend } from './sea-level-blend.js';

const GLOBE_CDN_FALLBACK = 'https://unpkg.com/globe.gl@2.35.1/dist/globe.gl.min.js';
const GEOJSON_REMOTE_FALLBACK =
    'https://raw.githubusercontent.com/vasturiano/globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson';
const EARTH_TEXTURE_FALLBACK =
    'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg';
const EARTH_BUMP_FALLBACK =
    'https://unpkg.com/three-globe/example/img/earth-topology.png';

const UI_TEXT = {
    fr: {
        currentEraKicker: 'Époque actuelle',
        timelineLabel: 'Frise chronologique',
        resetView: 'Vue d’ensemble',
        mobilePanelLabel: 'Frise chronologique',
        openMuseum: 'Découvrir l’œuvre',
        worksCount: (n) => `${n} ${n > 1 ? 'œuvres' : 'œuvre'}`,
        loading: 'Initialisation de l’Odyssée 3D…',
    },
    en: {
        currentEraKicker: 'Current era',
        timelineLabel: 'Chronological timeline',
        resetView: 'Overview',
        mobilePanelLabel: 'Timeline',
        openMuseum: 'Discover artwork',
        worksCount: (n) => `${n} ${n > 1 ? 'works' : 'work'}`,
        loading: 'Initializing 3D Odyssey…',
    },
};

function formatPeriodDate(period, lang) {
    if (!period) return '';
    if (period.datesLocalized && typeof period.datesLocalized === 'object') {
        if (lang === 'en') {
            return period.datesLocalized.en || period.datesLocalized.fr || period.dates || '';
        }
        return period.datesLocalized.fr || period.dates || period.datesLocalized.en || '';
    }
    return period.dates || '';
}

const state = {
    periods: [],
    corpus: [],
    themes: [],
    selectedPeriod: 'paleolithic',
    selectedTheme: 'all',
    activeWorkId: null,
    hoveredIso: null,
    globe: null,
    polygonsLoaded: false,
    reducedMotion: prefersReducedMotion(),
};

const els = {
    container: document.getElementById('globe-canvas-container'),
    loader: document.getElementById('globe-loader'),
    loaderText: document.getElementById('globe-loader-text'),
    fallback: document.getElementById('globe-fallback'),
    fallbackMsg: document.getElementById('globe-fallback-msg'),
    sidebar: document.getElementById('globe-sidebar'),
    mobileToggle: document.getElementById('panel-mobile-toggle'),
    mobileToggleLabel: document.getElementById('panel-mobile-toggle-label'),
    periodDatesBadge: document.getElementById('period-dates-badge'),
    periodTitle: document.getElementById('period-title'),
    periodDesc: document.getElementById('period-desc'),
    btnResetView: document.getElementById('btn-reset-view'),
    timelineLabel: document.getElementById('timeline-label'),
    periodButtons: document.getElementById('period-buttons'),
    popup: document.getElementById('work-popup'),
    popupImg: document.getElementById('popup-img'),
    popupClose: document.getElementById('popup-close'),
    popupMetaBadge: document.getElementById('popup-meta-badge'),
    popupLocation: document.getElementById('popup-location'),
    popupTitle: document.getElementById('popup-title'),
    popupConcept: document.getElementById('popup-concept'),
    popupSummary: document.getElementById('popup-summary'),
    popupMuseumLink: document.getElementById('popup-museum-link'),
    popupMuseumCta: document.getElementById('popup-museum-cta'),
    popupCoords: document.getElementById('popup-coords'),
};

function createArtworkPlaceholder(title, location) {
    const safeTitle = String(title || '').replace(/[<>&"']/g, '');
    const safeLoc = String(location || '').replace(/[<>&"']/g, '');
    const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">' +
        '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1d4ed8"/>' +
        '</linearGradient></defs>' +
        '<rect width="800" height="450" fill="url(#bg)"/>' +
        '<text x="42" y="205" fill="#f8fafc" font-family="Georgia,serif" font-size="28" font-weight="700">' +
        safeTitle +
        '</text>' +
        '<text x="42" y="245" fill="#93c5fd" font-family="sans-serif" font-size="18">' +
        safeLoc +
        '</text></svg>';
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function supportsWebGL() {
    try {
        const canvas = document.createElement('canvas');
        return Boolean(
            window.WebGLRenderingContext &&
            (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
        );
    } catch {
        return false;
    }
}

async function ensureGlobeLibrary() {
    if (typeof window.Globe === 'function') {
        return window.Globe;
    }

    await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = GLOBE_CDN_FALLBACK;
        script.async = true;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Impossible de charger la librairie globe.gl.'));
        document.head.appendChild(script);
    });

    if (typeof window.Globe !== 'function') {
        throw new Error('La librairie globe.gl ne s’est pas initialisée.');
    }

    return window.Globe;
}

function probeImage(url) {
    return new Promise((resolve) => {
        if (!url) {
            resolve(false);
            return;
        }
        const img = new Image();
        img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
        img.onerror = () => resolve(false);
        img.src = url;
    });
}

function getFeatureIso(feature) {
    const p = feature?.properties || {};
    return p.ISO_A3 || p.ADM0_A3 || p.iso_a3 || p.ISO_A3_EH || '';
}

function getVisibleWorks() {
    return filterWorks(state.corpus, {
        period: state.selectedPeriod,
        theme: 'all',
        lang: getCurrentLang(),
    });
}

function getActiveIsoSet(works) {
    return new Set(works.map((w) => w.geo?.iso).filter(Boolean));
}

function syncUrlParams() {
    const url = new URL(window.location.href);
    if (state.selectedPeriod && state.selectedPeriod !== 'all') {
        url.searchParams.set('period', state.selectedPeriod);
    } else {
        url.searchParams.delete('period');
    }
    url.searchParams.delete('theme');
    window.history.replaceState({}, '', url.toString());
}

function refreshPolygonStyles() {
    if (!state.globe || !state.polygonsLoaded) return;
    const activeIsos = getActiveIsoSet(getVisibleWorks());

    state.globe
        .polygonCapColor((feat) => {
            const iso = getFeatureIso(feat);
            if (iso && iso === state.hoveredIso) {
                return 'rgba(96, 165, 250, 0.42)';
            }
            if (iso && activeIsos.has(iso)) {
                return 'rgba(37, 99, 235, 0.34)';
            }
            return 'rgba(15, 23, 42, 0.14)';
        })
        .polygonStrokeColor((feat) => {
            const iso = getFeatureIso(feat);
            if (iso && (iso === state.hoveredIso || activeIsos.has(iso))) {
                return 'rgba(147, 197, 253, 0.85)';
            }
            return 'rgba(148, 163, 184, 0.16)';
        })
        .polygonAltitude((feat) => {
            const iso = getFeatureIso(feat);
            if (iso && iso === state.hoveredIso) return 0.022;
            if (iso && activeIsos.has(iso)) return 0.012;
            return 0.004;
        });
}

function focusCameraOn(lat, lng, altitude = 1.75) {
    if (!state.globe) return;
    const duration = state.reducedMotion ? 0 : 950;
    state.globe.pointOfView({ lat, lng, altitude }, duration);
}

function focusCameraOnWorks(works) {
    if (!state.globe) return;
    if (!works.length) {
        focusCameraOn(24, 15, 2.35);
        return;
    }
    if (works.length === 1) {
        focusCameraOn(works[0].geo.lat, works[0].geo.lon, 1.55);
        return;
    }

    const avgLat = works.reduce((acc, w) => acc + w.geo.lat, 0) / works.length;
    const avgLng = works.reduce((acc, w) => acc + w.geo.lon, 0) / works.length;
    const altitude = works.length >= 10 ? 2.35 : 2.0;
    focusCameraOn(avgLat, avgLng, altitude);
}

function openWorkPopup(work, { moveCamera = true } = {}) {
    if (!work) return;
    const lang = getCurrentLang();
    const t = UI_TEXT[lang] || UI_TEXT.fr;
    const content = getWorkContent(work, lang);
    const periodObj = state.periods.find((p) => p.key === work.period);
    const periodLabel = periodObj ? getLocalizedField(periodObj.label, lang) : work.period;

    state.activeWorkId = work.id;

    const fallbackImg = createArtworkPlaceholder(content.shortTitle, content.location);
    els.popupImg.onerror = () => {
        els.popupImg.onerror = null;
        els.popupImg.src = fallbackImg;
    };
    els.popupImg.src = resolvePath(work.media?.image);
    els.popupImg.alt = content.title;

    els.popupMetaBadge.textContent = `${periodLabel} · ${work.dublinCore?.date || ''}`;
    els.popupLocation.textContent = content.location;
    els.popupTitle.textContent = content.title;
    els.popupConcept.textContent = content.concept;
    els.popupSummary.textContent = content.summary;
    els.popupMuseumCta.textContent = t.openMuseum;
    els.popupMuseumLink.href = `./musee.html#${work.id}`;
    els.popupCoords.textContent = `${work.geo.lat.toFixed(2)}°, ${work.geo.lon.toFixed(2)}°`;

    els.popup.classList.remove('hidden');

    if (moveCamera) {
        focusCameraOn(work.geo.lat, work.geo.lon, 1.45);
    }

    updateActivePinStates();
}

function closeWorkPopup() {
    state.activeWorkId = null;
    els.popup.classList.add('hidden');
    updateActivePinStates();
}

function updateActivePinStates() {
    document.querySelectorAll('.map-pin').forEach((pin) => {
        const pinId = Number(pin.dataset.workId);
        pin.classList.toggle('is-active', pinId === state.activeWorkId);
        pin.setAttribute('aria-pressed', String(pinId === state.activeWorkId));
    });
}

function renderSidebarHeader() {
    const lang = getCurrentLang();
    const t = UI_TEXT[lang] || UI_TEXT.fr;

    if (els.periodDatesBadge) els.periodDatesBadge.textContent = t.currentEraKicker;
    if (els.timelineLabel) els.timelineLabel.textContent = t.timelineLabel;
    if (els.btnResetView) els.btnResetView.textContent = t.resetView;
    if (els.mobileToggleLabel) els.mobileToggleLabel.textContent = t.mobilePanelLabel;

    const period = state.periods.find((p) => p.key === state.selectedPeriod) || state.periods[0];
    if (period) {
        if (els.periodTitle) els.periodTitle.textContent = getLocalizedField(period.title, lang);
        if (els.periodDesc) els.periodDesc.textContent = getLocalizedField(period.desc, lang);
    }
}

function renderPeriodTimeline() {
    if (!els.periodButtons) return;
    const lang = getCurrentLang();
    const t = UI_TEXT[lang] || UI_TEXT.fr;

    els.periodButtons.innerHTML = state.periods
        .map((p) => {
            const isSelected = state.selectedPeriod === p.key;
            const label = getLocalizedField(p.label, lang);
            const dateStr = formatPeriodDate(p, lang);
            const count = state.corpus.filter((w) => w.period === p.key).length;

            return `
        <button
          type="button"
          data-period-key="${p.key}"
          aria-pressed="${isSelected}"
          class="vtimeline-step ${isSelected ? 'is-active' : ''}"
        >
          <span class="vtimeline-step__node" aria-hidden="true"></span>
          <span class="min-w-0 flex-1">
            <span class="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider opacity-85">
              <span class="truncate">${dateStr}</span>
              <span class="font-mono shrink-0">${p.num}</span>
            </span>
            <span class="block font-serif italic text-base leading-snug mt-0.5 truncate">
              ${label}
            </span>
            <span class="block text-[11px] opacity-70 mt-0.5">
              ${t.worksCount(count)}
            </span>
          </span>
        </button>
      `;
        })
        .join('');

    els.periodButtons.querySelectorAll('[data-period-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const nextKey = btn.getAttribute('data-period-key');
            if (nextKey) {
                selectPeriod(nextKey);
            }
        });
    });
}

function renderGlobeMarkersAndRings() {
    if (!state.globe) return;
    const lang = getCurrentLang();
    const works = getVisibleWorks();

    state.globe
        .htmlElementsData(works)
        .htmlLat((w) => w.geo.lat)
        .htmlLng((w) => w.geo.lon)
        .htmlAltitude(0.025)
        .htmlElement((work) => {
            const content = getWorkContent(work, lang);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `map-pin${work.id === state.activeWorkId ? ' is-active' : ''}`;
            btn.dataset.workId = String(work.id);
            btn.setAttribute('aria-label', `${content.title} — ${content.location}`);
            btn.setAttribute('aria-pressed', String(work.id === state.activeWorkId));
            btn.innerHTML = `<span class="map-pin__dot" aria-hidden="true"></span><span>${content.shortTitle}</span>`;

            btn.addEventListener('click', (event) => {
                event.stopPropagation();
                openWorkPopup(work, { moveCamera: true });
            });

            return btn;
        });

    if (state.reducedMotion) {
        state.globe.ringsData([]);
    } else {
        state.globe
            .ringsData(works)
            .ringLat((w) => w.geo.lat)
            .ringLng((w) => w.geo.lon)
            .ringColor(() => (t) => `rgba(96, 165, 250, ${Math.max(0, 1 - t)})`)
            .ringMaxRadius(4.2)
            .ringPropagationSpeed(1.6)
            .ringRepeatPeriod(1600);
    }

    refreshPolygonStyles();
}

function selectPeriod(periodKey, { focus = true } = {}) {
    const validPeriod =
        state.periods.find((p) => p.key === periodKey) || state.periods[0];
    if (!validPeriod) return;

    state.selectedPeriod = validPeriod.key;
    syncUrlParams();
    renderSidebarHeader();
    renderPeriodTimeline();
    renderGlobeMarkersAndRings();

    const works = getVisibleWorks();
    if (state.activeWorkId && !works.some((w) => w.id === state.activeWorkId)) {
        closeWorkPopup();
    }

    if (focus) {
        focusCameraOnWorks(works);
    }

    window.dispatchEvent(
        new CustomEvent('odyssee:periodchange', {
            detail: { periodKey: validPeriod.key, period: validPeriod, theme: 'all' },
        })
    );
}

async function loadCountriesAsync() {
    const localUrl = resolvePath('data/geo/countries-110m.geojson');
    let geojson = null;

    try {
        const res = await fetch(localUrl);
        if (res.ok) {
            const text = await res.text();
            if (text.trim().length > 10) {
                geojson = JSON.parse(text);
            }
        }
    } catch {
        // Repli ci-dessous
    }

    if (!geojson) {
        try {
            const remoteRes = await fetch(GEOJSON_REMOTE_FALLBACK);
            if (remoteRes.ok) {
                geojson = await remoteRes.json();
            }
        } catch (err) {
            console.warn('[globe-engine] Impossible de charger les frontières GeoJSON 110m :', err.message);
            return;
        }
    }

    const features = Array.isArray(geojson?.features)
        ? geojson.features.filter((f) => getFeatureIso(f) !== 'ATA')
        : [];

    if (!features.length || !state.globe) return;

    state.globe
        .polygonsData(features)
        .polygonSideColor(() => 'rgba(15, 23, 42, 0.25)')
        .onPolygonHover((hoverFeat) => {
            const nextIso = hoverFeat ? getFeatureIso(hoverFeat) : null;
            if (nextIso !== state.hoveredIso) {
                state.hoveredIso = nextIso;
                refreshPolygonStyles();
            }
        });

    state.polygonsLoaded = true;
    refreshPolygonStyles();
}

function showFallback(message) {
    if (els.loader) els.loader.classList.add('hidden');
    if (els.fallbackMsg && message) {
        els.fallbackMsg.textContent = message;
    }
    els.fallback?.classList.remove('hidden');
}

function setupUiInteractions() {
    els.btnResetView?.addEventListener('click', () => {
        closeWorkPopup();
        focusCameraOnWorks(getVisibleWorks());
    });

    els.popupClose?.addEventListener('click', closeWorkPopup);

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !els.popup.classList.contains('hidden')) {
            closeWorkPopup();
        }
    });

    let pointerStart = null;
    els.container.addEventListener('pointerdown', (event) => {
        pointerStart = { x: event.clientX, y: event.clientY };
    });

    els.container.addEventListener('pointerup', (event) => {
        if (!pointerStart) return;
        const dx = event.clientX - pointerStart.x;
        const dy = event.clientY - pointerStart.y;
        pointerStart = null;

        if (Math.hypot(dx, dy) < 6 && !event.target.closest('.map-pin')) {
            if (!els.popup.classList.contains('hidden')) {
                closeWorkPopup();
            }
        }
    });

    els.mobileToggle?.addEventListener('click', () => {
        const isHidden = els.sidebar.classList.contains('hidden');
        els.sidebar.classList.toggle('hidden', !isHidden);
        els.sidebar.classList.toggle('flex', isHidden);
        els.mobileToggle.setAttribute('aria-expanded', String(isHidden));
    });

    window.addEventListener('resize', () => {
        if (!state.globe || !els.container) return;
        state.globe.width(els.container.clientWidth).height(els.container.clientHeight);
    });

    window.addEventListener('odyssee:langchange', () => {
        renderSidebarHeader();
        renderPeriodTimeline();
        renderGlobeMarkersAndRings();
        if (state.activeWorkId) {
            const currentWork = state.corpus.find((w) => w.id === state.activeWorkId);
            if (currentWork) openWorkPopup(currentWork, { moveCamera: false });
        }
    });
}

async function init() {
    initLayout({ activePage: 'globe', fixedHeader: true, hideFooter: true });

    const lang = getCurrentLang();
    if (els.loaderText) {
        els.loaderText.textContent = (UI_TEXT[lang] || UI_TEXT.fr).loading;
    }

    if (!supportsWebGL()) {
        showFallback(
            'Votre navigateur ou carte graphique ne prend pas en charge WebGL. Vous pouvez explorer les 15 œuvres directement dans le Musée Virtuel.'
        );
        return;
    }

    try {
        const [GlobeFactory, data] = await Promise.all([ensureGlobeLibrary(), loadAllData()]);
        state.periods = data.periods;
        state.corpus = data.corpus;
        state.themes = data.themes;

        const params = new URLSearchParams(window.location.search);
        const paramPeriod = params.get('period');
        if (paramPeriod && state.periods.some((p) => p.key === paramPeriod)) {
            state.selectedPeriod = paramPeriod;
        } else if (state.periods.length > 0) {
            state.selectedPeriod = state.periods[0].key;
        }

        const localEarthUrl = resolvePath('assets/textures/earth_present.webp');
        const localBumpUrl = resolvePath('assets/textures/earth_bump.webp');
        const [hasLocalEarth, hasLocalBump] = await Promise.all([
            probeImage(localEarthUrl),
            probeImage(localBumpUrl),
        ]);

        const earthTextureUrl = hasLocalEarth ? localEarthUrl : EARTH_TEXTURE_FALLBACK;
        const bumpTextureUrl = hasLocalBump ? localBumpUrl : EARTH_BUMP_FALLBACK;

        const myGlobe = GlobeFactory({
            rendererConfig: {
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance',
            },
        })(els.container)
            .width(els.container.clientWidth)
            .height(els.container.clientHeight)
            .backgroundColor('rgba(0,0,0,0)')
            .globeImageUrl(earthTextureUrl)
            .bumpImageUrl(bumpTextureUrl)
            .showAtmosphere(true)
            .atmosphereColor('#3b82f6')
            .atmosphereAltitude(0.16)
            .onGlobeReady(() => {
                const renderer = myGlobe.renderer();
                if (renderer) {
                    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
                }

                const mat = myGlobe.globeMaterial();
                if (mat) {
                    mat.bumpScale = 6;
                    mat.shininess = 18;
                    if (mat.map && renderer?.capabilities?.getMaxAnisotropy) {
                        mat.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
                    }
                }

                const controls = myGlobe.controls();
                if (controls) {
                    controls.enableDamping = true;
                    controls.dampingFactor = 0.08;
                    controls.minDistance = 155;
                    controls.maxDistance = 440;
                    controls.autoRotate = !state.reducedMotion;
                    controls.autoRotateSpeed = 0.35;
                    controls.addEventListener('start', () => {
                        controls.autoRotate = false;
                    });
                }

                if (els.loader) {
                    els.loader.style.opacity = '0';
                    window.setTimeout(() => els.loader.classList.add('hidden'), 320);
                }

                const seaBlend = initSeaLevelBlend({
                    globe: myGlobe,
                    periods: state.periods,
                    fallbackBaseTextureUrl: earthTextureUrl,
                });

                const activePeriodObj =
                    state.periods.find((p) => p.key === state.selectedPeriod) || null;
                if (activePeriodObj) {
                    seaBlend?.transitionToPeriod(activePeriodObj);
                }

                window.__odysseeGlobe = {
                    instance: myGlobe,
                    getState: () => ({ ...state }),
                    openWorkById: (id) => {
                        const w = state.corpus.find((item) => item.id === Number(id));
                        if (w) openWorkPopup(w, { moveCamera: true });
                    },
                    selectPeriod,
                    seaBlend,
                };
            });

        state.globe = myGlobe;

        setupUiInteractions();
        renderSidebarHeader();
        renderPeriodTimeline();
        renderGlobeMarkersAndRings();
        focusCameraOnWorks(getVisibleWorks());

        loadCountriesAsync();
    } catch (err) {
        console.error('[globe-engine] Erreur d’initialisation :', err);
        showFallback(err.message);
    }
}

init();
