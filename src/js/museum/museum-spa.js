/**
 * src/js/museum/museum-spa.js
 * Musee Virtuel SPA - Sobriete museale (style galerie claire V1, layout tasse et dynamique).
 * Lit data/corpus.json, data/periods.json et data/themes.json via src/js/core/data-loader.js.
 */

import {
  loadAllData,
  getLocalizedField,
  getWorkContent,
  filterWorks,
  resolvePath,
} from '../core/data-loader.js';
import { initLayout, getCurrentLang, prefersReducedMotion } from '../core/layout.js';
import { mountImageHotspots } from './image-hotspots.js';
import { renderComparatorView } from './comparator.js';
import { mountAudioPlayer, cleanupAudioPlayer } from './audio-player.js';

const MUSEUM_FEATURES = {
  audio: false,
  hotspots: false,
};

const MUSEUM_COPY = {
  fr: {
    kicker: 'Musée Virtuel · Collection permanente',
    catalogTitle: 'Galerie des 15 Œuvres',
    catalogSubtitle:
      'Parcourez le corpus par époque, thème ou mot-clé, ou ouvrez directement une fiche d’exposition.',
    openComparatorCta: '⇄ Comparer deux œuvres',
    searchPlaceholder: 'Rechercher un titre, un lieu, un concept…',
    allPeriods: 'Toutes les époques',
    allThemes: 'Tous les thèmes',
    resetFilters: 'Réinitialiser',
    resultsCount: (n) => `${n} ${n > 1 ? 'œuvres' : 'œuvre'}`,
    noResults: 'Aucune œuvre ne correspond à ces critères.',
    openSheet: 'Consulter la fiche',
    backToCatalog: '← Catalogue',
    backToGlobe: 'Voir sur le Globe 3D',
    previousLabel: 'Précédent',
    nextLabel: 'Suivant',
    journeyLabel: 'Parcours',
    techSheetTitle: 'Fiche Technique',
    sourcesTitle: 'Sources & Bibliographie',
    dcLabels: {
      title: 'Titre',
      creator: 'Artiste / Culture',
      civil: 'Civilisation',
      date: 'Datation',
      location: 'Localisation',
      type: 'Technique',
      source: 'Conservation / Source',
      rights: 'Droits',
    },
    consultSourceBtn: 'Consulter au Musée',
    compareBtn: 'Mettre en regard',
    workPrefix: 'Œuvre',
    imageMissing: 'Visuel haute résolution en attente',
  },
  en: {
    kicker: 'Virtual Museum · Permanent Collection',
    catalogTitle: 'Gallery of 15 Artworks',
    catalogSubtitle:
      'Browse the corpus by era, theme, or keyword, or open any exhibition sheet directly.',
    openComparatorCta: '⇄ Compare two works',
    searchPlaceholder: 'Search title, place, concept…',
    allPeriods: 'All eras',
    allThemes: 'All themes',
    resetFilters: 'Reset',
    resultsCount: (n) => `${n} ${n > 1 ? 'artworks' : 'artwork'}`,
    noResults: 'No artworks match these criteria.',
    openSheet: 'View artwork sheet',
    backToCatalog: '← Gallery',
    backToGlobe: 'View on 3D Globe',
    previousLabel: 'Previous',
    nextLabel: 'Next',
    journeyLabel: 'Journey',
    techSheetTitle: 'Technical Sheet',
    sourcesTitle: 'Sources & Bibliography',
    dcLabels: {
      title: 'Title',
      creator: 'Artist / Culture',
      civil: 'Civilization',
      date: 'Dating',
      location: 'Location',
      type: 'Medium',
      source: 'Repository / Source',
      rights: 'Rights',
    },
    consultSourceBtn: 'View at Museum',
    compareBtn: 'Compare',
    workPrefix: 'Work',
    imageMissing: 'High-resolution visual pending',
  },
};

const state = {
  periods: [],
  corpus: [],
  themes: [],
  filterPeriod: 'all',
  filterTheme: 'all',
  searchQuery: '',
};

const rootEl = document.getElementById('museum-app');

function createSoberPlaceholderSvg(title, subtitle) {
  const safeTitle = String(title || '').replace(/[<>&"']/g, '');
  const safeSub = String(subtitle || '').replace(/[<>&"']/g, '');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">' +
    '<rect width="800" height="500" fill="#f8fafc"/>' +
    '<rect x="24" y="24" width="752" height="452" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>' +
    '<circle cx="400" cy="195" r="34" fill="#eff6ff" stroke="#bfdbfe" stroke-width="2"/>' +
    '<path d="M382 204 Q 391 196 400 204 T 418 204" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round"/>' +
    '<path d="M386 193 Q 393 187 400 193 T 414 193" fill="none" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>' +
    '<text x="400" y="275" text-anchor="middle" fill="#334155" font-family="Georgia,serif" font-style="italic" font-size="24">' +
    safeTitle +
    '</text>' +
    '<text x="400" y="308" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="13" letter-spacing="1.5">' +
    safeSub.toUpperCase() +
    '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function getHashWorkId() {
  const raw = window.location.hash.replace(/^#/, '').trim();
  if (!raw || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

function getCompareIds() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('compare');
  if (!raw) return null;
  const ids = raw
    .split(',')
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isFinite(n));
  return ids.length === 2 ? ids : null;
}

function getPeriodLabel(periodKey, lang) {
  const p = state.periods.find((item) => item.key === periodKey);
  return p ? getLocalizedField(p.label, lang) : periodKey;
}

function getThemeLabel(themeKey, lang) {
  const th = state.themes.find((item) => item.key === themeKey);
  return th ? getLocalizedField(th.label, lang) : themeKey;
}

function renderCatalog() {
  if (!rootEl) return;
  if (MUSEUM_FEATURES.audio) {
    cleanupAudioPlayer();
  }

  const lang = getCurrentLang();
  const t = MUSEUM_COPY[lang] || MUSEUM_COPY.fr;
  const filtered = filterWorks(state.corpus, {
    period: state.filterPeriod,
    theme: state.filterTheme,
    search: state.searchQuery,
    lang,
  });

  document.title = `${t.catalogTitle} — L'Homme et la Mer`;

  const periodOptions = [
    `<option value="all">${t.allPeriods}</option>`,
    ...state.periods.map(
      (p) =>
        `<option value="${p.key}" ${state.filterPeriod === p.key ? 'selected' : ''}>${p.num}. ${getLocalizedField(p.label, lang)}</option>`
    ),
  ].join('');

  const themeOptions = [
    `<option value="all">${t.allThemes}</option>`,
    ...state.themes.map(
      (th) =>
        `<option value="${th.key}" ${state.filterTheme === th.key ? 'selected' : ''}>${getLocalizedField(th.label, lang)}</option>`
    ),
  ].join('');

  const cardsHtml = filtered.length
    ? filtered
      .map((work) => {
        const content = getWorkContent(work, lang);
        const periodLabel = getPeriodLabel(work.period, lang);
        const imgSrc = resolvePath(work.media?.image);
        const fallback = createSoberPlaceholderSvg(content.shortTitle, content.location);
        const numStr = String(work.id).padStart(2, '0');

        return `
            <article class="group bg-white border border-slate-200/90 hover:border-blue-500/50 rounded-2xl overflow-hidden flex flex-col transition shadow-sm hover:shadow-md">
              <a href="#${work.id}" class="block aspect-[16/10] bg-slate-50 overflow-hidden relative border-b border-slate-100">
                <img
                  src="${imgSrc}"
                  alt="${content.title}"
                  loading="lazy"
                  class="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                  onerror="this.onerror=null;this.src='${fallback}';"
                >
                <span class="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-slate-900 text-white">
                  #${numStr}
                </span>
              </a>
              <div class="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <p class="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600 mb-1.5">
                    ${periodLabel} · ${work.dublinCore?.date || ''}
                  </p>
                  <h2 class="font-serif italic text-xl text-slate-950 leading-snug mb-1.5">
                    <a href="#${work.id}" class="hover:text-blue-600 transition">${content.title}</a>
                  </h2>
                  <p class="text-xs text-slate-500 mb-2.5">${content.location}</p>
                  <p class="text-sm text-slate-600 leading-relaxed line-clamp-3">${content.summary}</p>
                </div>
                <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <a
                    href="#${work.id}"
                    class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-900 hover:text-blue-600 transition"
                  >
                    <span>${t.openSheet}</span>
                    <span aria-hidden="true">→</span>
                  </a>
                  <a
                    href="./globe.html?period=${encodeURIComponent(work.period)}"
                    class="text-[11px] font-medium text-slate-400 hover:text-blue-600 transition"
                  >Globe 3D</a>
                </div>
              </div>
            </article>
          `;
      })
      .join('')
    : `<div class="col-span-full bg-slate-50 border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">${t.noResults}</div>`;

  rootEl.innerHTML = `
    <section class="museum-fade-in">
      <header class="mb-7 pb-6 border-b border-slate-100 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.28em] text-blue-600 mb-2">${t.kicker}</p>
          <h1 class="font-serif italic text-3xl sm:text-5xl text-slate-950 leading-tight mb-2">${t.catalogTitle}</h1>
          <p class="text-slate-600 max-w-2xl text-sm sm:text-base font-light">${t.catalogSubtitle}</p>
        </div>
        <a
          href="./musee.html?compare=8,9"
          class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold uppercase tracking-widest transition shrink-0"
        >${t.openComparatorCta}</a>
      </header>

      <div class="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 sm:p-4 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div class="md:col-span-5">
          <label for="museum-search" class="sr-only">${t.searchPlaceholder}</label>
          <input
            id="museum-search"
            type="search"
            value="${state.searchQuery.replace(/"/g, '&quot;')}"
            placeholder="${t.searchPlaceholder}"
            class="w-full rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500"
          >
        </div>

        <div class="md:col-span-3">
          <label for="museum-period-filter" class="sr-only">${t.allPeriods}</label>
          <select
            id="museum-period-filter"
            class="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-500"
          >${periodOptions}</select>
        </div>

        <div class="md:col-span-3">
          <label for="museum-theme-filter" class="sr-only">${t.allThemes}</label>
          <select
            id="museum-theme-filter"
            class="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-500"
          >${themeOptions}</select>
        </div>

        <div class="md:col-span-1 flex justify-end">
          <button
            type="button"
            id="museum-reset-filters"
            class="w-full md:w-auto px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 transition"
          >${t.resetFilters}</button>
        </div>
      </div>

      <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-4">
        ${t.resultsCount(filtered.length)}
      </p>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        ${cardsHtml}
      </div>
    </section>
  `;

  const searchInput = document.getElementById('museum-search');
  searchInput?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderCatalog();
    const nextInput = document.getElementById('museum-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  document.getElementById('museum-period-filter')?.addEventListener('change', (e) => {
    state.filterPeriod = e.target.value || 'all';
    renderCatalog();
  });

  document.getElementById('museum-theme-filter')?.addEventListener('change', (e) => {
    state.filterTheme = e.target.value || 'all';
    renderCatalog();
  });

  document.getElementById('museum-reset-filters')?.addEventListener('click', () => {
    state.filterPeriod = 'all';
    state.filterTheme = 'all';
    state.searchQuery = '';
    renderCatalog();
  });
}

function renderWorkDetail(workId) {
  if (!rootEl) return;
  if (MUSEUM_FEATURES.audio) {
    cleanupAudioPlayer();
  }

  const lang = getCurrentLang();
  const t = MUSEUM_COPY[lang] || MUSEUM_COPY.fr;
  const index = state.corpus.findIndex((w) => w.id === workId);

  if (index === -1) {
    renderCatalog();
    return;
  }

  const work = state.corpus[index];
  const prevWork = state.corpus[(index - 1 + state.corpus.length) % state.corpus.length];
  const nextWork = state.corpus[(index + 1) % state.corpus.length];
  const content = getWorkContent(work, lang);
  const periodLabel = getPeriodLabel(work.period, lang);
  const imgSrc = resolvePath(work.media?.image);
  const fallback = createSoberPlaceholderSvg(content.title, `${content.location} · ${t.imageMissing}`);
  const dc = work.dublinCore || {};
  const idFormatted = String(work.id).padStart(2, '0');
  const biblioText = dc.bibliographicCitation || dc.source || '';

  document.title = `${content.title} — Musée Virtuel`;

  const dotNavHtml = state.corpus
    .map((item, i) => {
      const isActive = i === index;
      const itemTitle = getWorkContent(item, lang).shortTitle;
      const dotClasses = isActive
        ? 'w-7 bg-blue-600'
        : 'w-1.5 bg-slate-200 hover:bg-slate-400';
      return `
        <a
          href="#${item.id}"
          title="#${String(item.id).padStart(2, '0')} — ${itemTitle}"
          aria-label="${t.workPrefix} ${item.id} : ${itemTitle}"
          ${isActive ? 'aria-current="page"' : ''}
          class="block h-1.5 rounded-full transition-all duration-300 ${dotClasses}"
        ></a>
      `;
    })
    .join('');

  const themeTagsHtml = (work.themes || [])
    .map(
      (tk) =>
        `<a href="./musee.html?theme=${encodeURIComponent(tk)}" class="text-[11px] font-medium text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-2.5 py-0.5 rounded-full transition">${getThemeLabel(tk, lang)}</a>`
    )
    .join('');

  rootEl.innerHTML = `
    <article class="museum-fade-in" data-work-id="${work.id}">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-6 pb-3 border-b border-slate-100">
        <a
          href="./musee.html"
          class="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 hover:text-blue-600 transition"
        >${t.backToCatalog}</a>

        <div class="flex flex-wrap items-center gap-2">
          <a
            href="./musee.html?compare=${work.id},${nextWork.id}"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-slate-200 hover:border-slate-400 text-[11px] font-semibold text-slate-700 hover:text-slate-950 transition"
          >⇄ ${t.compareBtn}</a>
          <a
            href="./globe.html?period=${encodeURIComponent(work.period)}"
            class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-900 hover:bg-blue-600 text-white text-[11px] font-bold uppercase tracking-wider transition"
          >${t.backToGlobe} →</a>
        </div>
      </div>

      <section class="flex justify-center mb-8 sm:mb-10">
        <div class="museum-viewer">
          ${MUSEUM_FEATURES.hotspots ? '<div id="artwork-zoom-controls" class="w-full mb-3"></div>' : ''}

          <div id="artwork-stage" class="relative overflow-hidden ${MUSEUM_FEATURES.hotspots ? 'cursor-zoom-in' : ''}">
            <img
              id="artwork-main-img"
              src="${imgSrc}"
              alt="${content.title}"
              class="museum-art-frame select-none"
              onerror="this.onerror=null;this.src='${fallback}';"
            >
            ${MUSEUM_FEATURES.hotspots ? '<div id="artwork-hotspots-layer" class="absolute inset-0 pointer-events-none"></div>' : ''}
          </div>

          ${MUSEUM_FEATURES.hotspots ? '<div id="hotspot-active-card" class="hidden w-full mt-3" aria-live="polite"></div>' : ''}
        </div>
      </section>

      <section class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div class="lg:hidden text-center">
          <span class="text-blue-600 font-bold uppercase tracking-[0.32em] text-[10px] mb-2 block">${periodLabel}</span>
          <h1 class="font-serif italic text-3xl text-slate-950 leading-tight">${content.title}</h1>
          <div class="w-10 h-0.5 bg-blue-600 mx-auto mt-4"></div>
        </div>

        <aside class="lg:col-span-4 lg:border-l border-slate-200/80 lg:pl-7 space-y-6 order-2 lg:order-1">
          <div class="flex items-center justify-between gap-2">
            <span class="inline-block bg-slate-900 text-white text-[10px] font-bold px-3.5 py-1 rounded-full uppercase tracking-widest">
              ${t.workPrefix} #${idFormatted}
            </span>
            <span class="text-[11px] font-mono text-slate-400">
              ${work.geo.lat.toFixed(2)}°, ${work.geo.lon.toFixed(2)}°
            </span>
          </div>

          <div>
            <span class="text-blue-600 font-bold uppercase tracking-[0.26em] text-[10px] mb-5 block">
              ${t.techSheetTitle}
            </span>

            <dl class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div>
                <dt class="museum-meta-label">${t.dcLabels.title}</dt>
                <dd class="museum-meta-value font-serif italic font-semibold text-slate-950">${content.title}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.creator}</dt>
                <dd class="museum-meta-value font-semibold text-blue-600">${dc.creator || '—'}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.civil}</dt>
                <dd class="museum-meta-value font-medium">${content.civil}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.date}</dt>
                <dd class="museum-meta-value">${dc.date || '—'}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.location}</dt>
                <dd class="museum-meta-value italic text-slate-700">${content.location}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.type}</dt>
                <dd class="museum-meta-value">${dc.type || '—'}</dd>
              </div>
              <div>
                <dt class="museum-meta-label">${t.dcLabels.source}</dt>
                <dd class="museum-meta-value text-slate-700">${dc.source || '—'}</dd>
              </div>
            </dl>
          </div>

          ${work.media?.museumUrl
      ? `
                <div class="pt-5 border-t border-slate-100">
                  <a
                    href="${work.media.museumUrl}"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex items-center justify-center gap-2.5 w-full px-5 py-3 rounded-full bg-slate-900 hover:bg-blue-600 text-white text-[10px] font-bold uppercase tracking-widest transition shadow-sm"
                  >
                    <span>${t.consultSourceBtn}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                </div>
              `
      : ''
    }
        </aside>

        <div class="lg:col-span-8 order-1 lg:order-2">
          <header class="hidden lg:block mb-6">
            <span class="text-blue-600 font-bold uppercase tracking-[0.35em] text-[11px] mb-3 block">
              ${periodLabel}
            </span>
            <h1 class="font-serif italic text-4xl xl:text-5xl text-slate-950 leading-[1.14]">
              ${content.title}
            </h1>
          </header>

          <div class="mb-6 pb-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm font-serif italic text-slate-600">
              ${content.concept}
            </p>
            <div class="flex flex-wrap gap-1.5">${themeTagsHtml}</div>
          </div>

          <div class="text-base sm:text-lg text-slate-700 leading-[1.8] font-light museum-drop-cap mb-8">
            <p>${content.analysis}</p>
          </div>

          ${MUSEUM_FEATURES.audio ? '<div id="audio-player-mount" class="mb-6"></div>' : ''}

          <section class="p-5 sm:p-7 bg-slate-50 rounded-2xl border border-slate-200/70">
            <h2 class="text-slate-400 font-bold uppercase tracking-[0.26em] text-[10px] mb-3">
              ${t.sourcesTitle}
            </h2>
            <p class="text-xs sm:text-sm text-slate-600 italic leading-relaxed">
              ${biblioText}
            </p>
            <div id="citation-export-mount" class="mt-3"></div>
          </section>
        </div>
      </section>

      <nav
        class="mt-10 sm:mt-14 pt-6 border-t border-slate-200/80"
        aria-label="Navigation dans le parcours des œuvres"
      >
        <div class="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <a
            href="#${prevWork.id}"
            class="group flex flex-col text-left py-2 md:w-64 transition"
          >
            <span class="text-[10px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-blue-600 mb-1 transition">
              ← ${t.previousLabel}
            </span>
            <span class="font-serif italic text-base sm:text-lg text-slate-900 group-hover:text-blue-600 transition truncate">
              ${getWorkContent(prevWork, lang).shortTitle}
            </span>
          </a>

          <div class="flex flex-col items-center">
            <span class="text-[10px] font-bold tracking-[0.38em] text-slate-300 uppercase mb-2.5">
              ${t.journeyLabel} · ${idFormatted}/15
            </span>
            <div class="flex items-center gap-1.5" role="list">
              ${dotNavHtml}
            </div>
          </div>

          <a
            href="#${nextWork.id}"
            class="group flex flex-col text-right py-2 md:w-64 transition"
          >
            <span class="text-[10px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-blue-600 mb-1 transition">
              ${t.nextLabel} →
            </span>
            <span class="font-serif italic text-base sm:text-lg text-slate-900 group-hover:text-blue-600 transition truncate">
              ${getWorkContent(nextWork, lang).shortTitle}
            </span>
          </a>
        </div>
      </nav>
    </article>
  `;

  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });

  if (MUSEUM_FEATURES.hotspots) {
    mountImageHotspots(work);
  }
  if (MUSEUM_FEATURES.audio) {
    mountAudioPlayer(work);
  }

  window.dispatchEvent(new CustomEvent('odyssee:workrender', { detail: { work, lang } }));
}

function renderComparator(ids) {
  if (!rootEl) return;
  if (MUSEUM_FEATURES.audio) {
    cleanupAudioPlayer();
  }

  renderComparatorView({
    container: rootEl,
    ids,
    corpus: state.corpus,
    periods: state.periods,
    themes: state.themes,
    onSelectPair: (idA, idB) => {
      const url = new URL(window.location.href);
      url.hash = '';
      url.searchParams.set('compare', `${idA},${idB}`);
      window.history.replaceState({}, '', url.toString());
      renderComparator([idA, idB]);
    },
  });
}

function renderRoute() {
  const hashId = getHashWorkId();
  if (hashId !== null) {
    renderWorkDetail(hashId);
    return;
  }

  const compareIds = getCompareIds();
  if (compareIds) {
    renderComparator(compareIds);
    return;
  }

  renderCatalog();
}

async function init() {
  initLayout({ activePage: 'museum' });

  try {
    const data = await loadAllData();
    state.periods = data.periods;
    state.corpus = data.corpus;
    state.themes = data.themes;

    const params = new URLSearchParams(window.location.search);
    const paramPeriod = params.get('period');
    const paramTheme = params.get('theme');
    if (paramPeriod && state.periods.some((p) => p.key === paramPeriod)) {
      state.filterPeriod = paramPeriod;
    }
    if (paramTheme && state.themes.some((th) => th.key === paramTheme)) {
      state.filterTheme = paramTheme;
    }

    renderRoute();

    window.addEventListener('hashchange', renderRoute);
    window.addEventListener('odyssee:langchange', renderRoute);

    document.addEventListener('keydown', (event) => {
      if (event.target.matches('input, textarea, select')) return;
      const currentId = getHashWorkId();
      if (currentId === null) return;
      const idx = state.corpus.findIndex((w) => w.id === currentId);
      if (idx === -1) return;

      if (event.key === 'ArrowRight') {
        const next = state.corpus[(idx + 1) % state.corpus.length];
        window.location.hash = `#${next.id}`;
      } else if (event.key === 'ArrowLeft') {
        const prev = state.corpus[(idx - 1 + state.corpus.length) % state.corpus.length];
        window.location.hash = `#${prev.id}`;
      }
    });
  } catch (err) {
    console.error('[museum-spa] Erreur :', err);
    if (rootEl) {
      rootEl.innerHTML = `
        <div class="bg-red-50 border border-red-200 rounded-2xl p-8 text-red-900">
          <h1 class="font-serif italic text-2xl mb-2">Erreur de chargement</h1>
          <p class="text-sm">${err.message}</p>
        </div>
      `;
    }
  }
}

init();
