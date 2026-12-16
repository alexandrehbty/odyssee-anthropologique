/**
 * src/js/museum/comparator.js
 * Mode « Mettre en regard » (?compare=id1,id2) harmonisé avec l'esthétique galerie blanche V1.
 */

import { getLocalizedField, getWorkContent, resolvePath } from '../core/data-loader.js';
import { getCurrentLang } from '../core/layout.js';

const PRESET_PAIRS = [
  {
    ids: [8, 9],
    label: {
      fr: 'Bayeux vs Ma Yuan (Logistique vs Contemplation)',
      en: 'Bayeux vs Ma Yuan (Logistics vs Contemplation)',
    },
  },
  {
    ids: [1, 13],
    label: {
      fr: 'Grotte Cosquer vs Grande Vague (Mémoires climatiques)',
      en: 'Cosquer Cave vs Great Wave (Climate archives)',
    },
  },
  {
    ids: [4, 15],
    label: {
      fr: 'Ulysse vs The Gulf Stream (Maîtrise vs Abandon)',
      en: 'Odysseus vs The Gulf Stream (Control vs Drift)',
    },
  },
  {
    ids: [7, 10],
    label: {
      fr: 'Al-Idrisi vs Piri Reis (Cartographies de l’océan)',
      en: 'Al-Idrisi vs Piri Reis (Mapping the ocean)',
    },
  },
];

const COPY = {
  fr: {
    backToCatalog: '← Catalogue',
    kicker: 'Atelier comparatif · Mise en regard',
    title: 'Mettre deux œuvres en regard',
    subtitle:
      'Confrontez deux jalons du corpus à travers les époques et les civilisations pour faire apparaître continuités, ruptures et circulations du regard sur la mer.',
    leftLabel: 'Œuvre A (gauche)',
    rightLabel: 'Œuvre B (droite)',
    swapBtn: '⇄ Inverser',
    presetsLabel: 'Dialogues suggérés :',
    synthesisTitle: 'Grille de lecture comparative',
    criterionHeading: 'Critère',
    rows: {
      period: 'Époque',
      date: 'Datation',
      location: 'Aire géographique',
      concept: 'Clé de lecture',
      medium: 'Support / Technique',
      themes: 'Thèmes',
    },
    sharedThemesLabel: 'Convergences thématiques :',
    divergentThemesLabel: 'Aucun thème commun — contraste anthropologique direct.',
    openSheet: 'Consulter la fiche',
    openGlobe: 'Globe 3D',
    analysisLabel: 'Analyse anthropologique',
  },
  en: {
    backToCatalog: '← Gallery',
    kicker: 'Comparative workshop · Side-by-side',
    title: 'Compare Two Artworks',
    subtitle:
      'Place two milestones from the corpus side by side across eras and civilizations to reveal continuities, ruptures, and contrasting visions of the sea.',
    leftLabel: 'Artwork A (left)',
    rightLabel: 'Artwork B (right)',
    swapBtn: '⇄ Swap',
    presetsLabel: 'Curated pairings:',
    synthesisTitle: 'Comparative reading grid',
    criterionHeading: 'Criterion',
    rows: {
      period: 'Era',
      date: 'Dating',
      location: 'Location',
      concept: 'Key concept',
      medium: 'Medium / Technique',
      themes: 'Themes',
    },
    sharedThemesLabel: 'Shared thematic bridges:',
    divergentThemesLabel: 'No shared tags — direct anthropological contrast.',
    openSheet: 'View artwork sheet',
    openGlobe: '3D Globe',
    analysisLabel: 'Anthropological analysis',
  },
};

function createSoberPlaceholderSvg(title, sub) {
  const safeTitle = (title || '').replace(/[<>&"']/g, '');
  const safeSub = (sub || '').replace(/[<>&"']/g, '');
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
      <rect width="800" height="500" fill="#f8fafc"/>
      <rect x="24" y="24" width="752" height="452" rx="12" fill="#ffffff" stroke="#e2e8f0" stroke-width="2"/>
      <text x="400" y="245" text-anchor="middle" fill="#334155" font-family="Georgia,serif" font-style="italic" font-size="24">${safeTitle}</text>
      <text x="400" y="280" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="13" letter-spacing="1.5">${safeSub.toUpperCase()}</text>
    </svg>`
  )}`;
}

export function renderComparatorView({ container, ids, corpus, periods, themes, onSelectPair }) {
  if (!container || !Array.isArray(corpus) || corpus.length < 2) return;

  const lang = getCurrentLang();
  const t = COPY[lang] ?? COPY.fr;

  const workA = corpus.find((w) => w.id === Number(ids[0])) || corpus[7] || corpus[0];
  const workB = corpus.find((w) => w.id === Number(ids[1])) || corpus[8] || corpus[1];

  const contentA = getWorkContent(workA, lang);
  const contentB = getWorkContent(workB, lang);

  const getPeriodName = (key) => {
    const p = periods.find((item) => item.key === key);
    return p ? getLocalizedField(p.label, lang) : key;
  };

  const getThemeName = (key) => {
    const th = themes.find((item) => item.key === key);
    return th ? getLocalizedField(th.label, lang) : key;
  };

  document.title = `${contentA.shortTitle} vs ${contentB.shortTitle} — Musée Virtuel`;

  const sharedThemes = (workA.themes || []).filter((tk) => (workB.themes || []).includes(tk));

  const buildSelectOptions = (selectedId) =>
    corpus
      .map((w) => {
        const c = getWorkContent(w, lang);
        return `<option value="${w.id}" ${w.id === selectedId ? 'selected' : ''}>#${String(w.id).padStart(2, '0')} — ${c.shortTitle} (${w.dublinCore?.date ?? ''})</option>`;
      })
      .join('');

  const presetsHtml = PRESET_PAIRS.map((pair) => {
    const isActive =
      (pair.ids[0] === workA.id && pair.ids[1] === workB.id) ||
      (pair.ids[0] === workB.id && pair.ids[1] === workA.id);
    const cls = isActive
      ? 'bg-slate-900 text-white border-slate-900'
      : 'bg-white text-slate-600 border-slate-200 hover:border-blue-500 hover:text-blue-600';
    return `
      <button
        type="button"
        data-preset-pair="${pair.ids[0]},${pair.ids[1]}"
        class="px-3 py-1 rounded-full border text-xs font-medium transition ${cls}"
      >${getLocalizedField(pair.label, lang)}</button>
    `;
  }).join('');

  const renderColumnCard = (work, content, badgeLetter) => {
    const imgSrc = resolvePath(work.media?.image);
    const fallback = createSoberPlaceholderSvg(content.shortTitle, content.location);
    const themeBadges = (work.themes || [])
      .map((tk) => {
        const isShared = sharedThemes.includes(tk);
        const cls = isShared
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';
        return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${cls}">${getThemeName(tk)}</span>`;
      })
      .join('');

    return `
      <article class="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-sm">
        <div class="relative aspect-[16/10] bg-slate-50 p-3 flex items-center justify-center border-b border-slate-100">
          <img
            src="${imgSrc}"
            alt="${content.title}"
            class="max-h-full max-w-full object-contain rounded-lg border-4 border-white shadow-sm"
            onerror="this.onerror=null;this.src='${fallback}';"
          >
          <span class="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-slate-900 text-white">
            ${badgeLetter} · #${String(work.id).padStart(2, '0')}
          </span>
        </div>

        <div class="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
          <div class="space-y-2.5">
            <p class="text-[10px] font-bold uppercase tracking-[0.22em] text-blue-600">
              ${getPeriodName(work.period)} · ${work.dublinCore?.date ?? ''}
            </p>
            <h2 class="font-serif italic text-2xl text-slate-950 leading-snug">
              ${content.title}
            </h2>
            <p class="text-xs text-slate-500">${content.location}</p>
            <p class="text-sm font-serif italic text-slate-700 bg-slate-50 border-l-2 border-blue-600 px-3 py-2">
              ${content.concept}
            </p>
            <div class="flex flex-wrap gap-1.5 pt-1">${themeBadges}</div>
            <p class="text-sm text-slate-600 leading-relaxed pt-1">${content.analysis}</p>
          </div>

          <div class="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <a
              href="./musee.html#${work.id}"
              class="text-xs font-bold uppercase tracking-wider text-slate-900 hover:text-blue-600 transition"
            >${t.openSheet} →</a>
            <a
              href="./globe.html?period=${encodeURIComponent(work.period)}"
              class="text-xs font-medium text-slate-400 hover:text-blue-600 transition"
            >${t.openGlobe}</a>
          </div>
        </div>
      </article>
    `;
  };

  container.innerHTML = `
    <section class="museum-fade-in space-y-6" id="comparator-root">
      <div class="flex items-center justify-between pb-3 border-b border-slate-100">
        <a href="./musee.html" class="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 hover:text-blue-600 transition">
          ${t.backToCatalog}
        </a>
      </div>

      <header>
        <p class="text-[11px] font-bold uppercase tracking-[0.28em] text-blue-600 mb-2">${t.kicker}</p>
        <h1 class="font-serif italic text-3xl sm:text-4xl text-slate-950 mb-2">${t.title}</h1>
        <p class="text-sm sm:text-base text-slate-600 font-light max-w-3xl">${t.subtitle}</p>
      </header>

      <!-- Barre de sélection -->
      <div class="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="grid grid-cols-1 md:grid-cols-11 gap-3 items-end">
          <div class="md:col-span-5">
            <label for="compare-select-a" class="museum-meta-label text-blue-600 mb-1">${t.leftLabel}</label>
            <select
              id="compare-select-a"
              class="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500"
            >${buildSelectOptions(workA.id)}</select>
          </div>

          <div class="md:col-span-1 flex justify-center">
            <button
              type="button"
              id="btn-compare-swap"
              class="w-full md:w-auto px-3 py-2 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold transition"
              title="${t.swapBtn}"
            >${t.swapBtn}</button>
          </div>

          <div class="md:col-span-5">
            <label for="compare-select-b" class="museum-meta-label text-blue-600 mb-1">${t.rightLabel}</label>
            <select
              id="compare-select-b"
              class="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500"
            >${buildSelectOptions(workB.id)}</select>
          </div>
        </div>

        <div class="pt-3 border-t border-slate-200/70 flex flex-wrap items-center gap-2">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">${t.presetsLabel}</span>
          ${presetsHtml}
        </div>
      </div>

      <!-- Écran scindé -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${renderColumnCard(workA, contentA, 'A')}
        ${renderColumnCard(workB, contentB, 'B')}
      </div>

      <!-- Tableau de synthèse comparative -->
      <section class="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 overflow-x-auto">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 class="font-serif italic text-xl text-slate-950">${t.synthesisTitle}</h2>
          <p class="text-xs font-medium ${sharedThemes.length ? 'text-blue-600' : 'text-slate-500'}">
            ${sharedThemes.length
      ? `${t.sharedThemesLabel} ${sharedThemes.map(getThemeName).join(' · ')}`
      : t.divergentThemesLabel
    }
          </p>
        </div>

        <table class="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr class="border-b border-slate-200 text-slate-400 uppercase text-[10px] tracking-wider">
              <th class="py-2.5 pr-4 font-bold w-1/5">${t.criterionHeading}</th>
              <th class="py-2.5 px-4 font-bold text-slate-900 w-2/5">A · ${contentA.shortTitle}</th>
              <th class="py-2.5 pl-4 font-bold text-slate-900 w-2/5">B · ${contentB.shortTitle}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-slate-700">
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.period}</th>
              <td class="py-2.5 px-4">${getPeriodName(workA.period)}</td>
              <td class="py-2.5 pl-4">${getPeriodName(workB.period)}</td>
            </tr>
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.date}</th>
              <td class="py-2.5 px-4">${workA.dublinCore?.date ?? '—'}</td>
              <td class="py-2.5 pl-4">${workB.dublinCore?.date ?? '—'}</td>
            </tr>
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.location}</th>
              <td class="py-2.5 px-4">${contentA.location}</td>
              <td class="py-2.5 pl-4">${contentB.location}</td>
            </tr>
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.concept}</th>
              <td class="py-2.5 px-4 font-serif italic text-slate-900">${contentA.concept}</td>
              <td class="py-2.5 pl-4 font-serif italic text-slate-900">${contentB.concept}</td>
            </tr>
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.medium}</th>
              <td class="py-2.5 px-4">${workA.dublinCore?.type ?? '—'}</td>
              <td class="py-2.5 pl-4">${workB.dublinCore?.type ?? '—'}</td>
            </tr>
            <tr>
              <th class="py-2.5 pr-4 font-semibold text-slate-500">${t.rows.themes}</th>
              <td class="py-2.5 px-4">${(workA.themes || []).map(getThemeName).join(', ')}</td>
              <td class="py-2.5 pl-4">${(workB.themes || []).map(getThemeName).join(', ')}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </section>
  `;

  const selectA = document.getElementById('compare-select-a');
  const selectB = document.getElementById('compare-select-b');
  const swapBtn = document.getElementById('btn-compare-swap');

  const notifyChange = (idA, idB) => {
    if (typeof onSelectPair === 'function') {
      onSelectPair(Number(idA), Number(idB));
    }
  };

  selectA?.addEventListener('change', () => notifyChange(selectA.value, selectB.value));
  selectB?.addEventListener('change', () => notifyChange(selectA.value, selectB.value));
  swapBtn?.addEventListener('click', () => notifyChange(workB.id, workA.id));

  container.querySelectorAll('[data-preset-pair]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [idA, idB] = btn.getAttribute('data-preset-pair').split(',').map(Number);
      notifyChange(idA, idB);
    });
  });
}
