/**
 * src/js/museum/citation-export.js
 * Générateur de citation académique (APA 7 & Chicago) + export FAIR (JSON & CSV)
 * pour chaque fiche du Musée Virtuel (#citation-export-mount).
 */

import { loadCorpus, getWorkContent } from '../core/data-loader.js';
import { getCurrentLang } from '../core/layout.js';

const COPY = {
    fr: {
        heading: 'Citer & Exporter (FAIR)',
        apaLabel: 'APA 7',
        chicagoLabel: 'Chicago',
        copyBtn: 'Copier la citation',
        copiedBtn: 'Citation copiée',
        exportWorkJson: 'JSON de l’œuvre',
        exportCorpusCsv: 'Corpus CSV',
    },
    en: {
        heading: 'Cite & Export (FAIR)',
        apaLabel: 'APA 7',
        chicagoLabel: 'Chicago',
        copyBtn: 'Copy citation',
        copiedBtn: 'Citation copied',
        exportWorkJson: 'Work JSON',
        exportCorpusCsv: 'Corpus CSV',
    },
};

function buildApaCitation(work, lang) {
    const dc = work.dublinCore || {};
    const content = getWorkContent(work, lang);
    const creator = dc.creator || content.civil || 'Unknown';
    const year = dc.date || 'n.d.';
    const title = content.title || content.shortTitle || `Work #${work.id}`;
    const source = dc.source || 'L’Homme et la Mer : Une Odyssée Anthropologique';
    const url = `${window.location.origin}${window.location.pathname}#${work.id}`;

    return `${creator} (${year}). ${title} [${dc.type || 'Artwork'}]. In L’Homme et la Mer : Une Odyssée Anthropologique (${source}). ${url}`;
}

function buildChicagoCitation(work, lang) {
    const dc = work.dublinCore || {};
    const content = getWorkContent(work, lang);
    const creator = dc.creator || content.civil || 'Unknown';
    const title = content.title || content.shortTitle || `Work #${work.id}`;
    const dateStr = dc.date || 'n.d.';
    const source = dc.source || 'L’Homme et la Mer : Une Odyssée Anthropologique';
    const url = `${window.location.origin}${window.location.pathname}#${work.id}`;

    return `${creator}. "${title}." ${dateStr}. ${source}. L’Homme et la Mer : Une Odyssée Anthropologique. ${url}.`;
}

function escapeCsvCell(value) {
    const str = String(value ?? '').replace(/"/g, '""');
    return `"${str}"`;
}

function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

async function exportCorpusCsvFile() {
    const corpus = await loadCorpus();
    const headers = [
        'id',
        'slug',
        'period',
        'themes',
        'iso',
        'country',
        'lat',
        'lon',
        'title_fr',
        'title_en',
        'creator',
        'date',
        'type',
        'source',
        'bibliographicCitation',
        'museumUrl',
        'wikidata',
        'rights',
    ];

    const rows = corpus.map((w) => {
        const fr = getWorkContent(w, 'fr');
        const en = getWorkContent(w, 'en');
        const dc = w.dublinCore || {};
        return [
            w.id,
            w.slug,
            w.period,
            (w.themes || []).join(';'),
            w.geo?.iso,
            w.geo?.country,
            w.geo?.lat,
            w.geo?.lon,
            fr.title,
            en.title,
            dc.creator,
            dc.date,
            dc.type,
            dc.source,
            dc.bibliographicCitation || '',
            w.media?.museumUrl || '',
            dc.identifier,
            dc.rights,
        ]
            .map(escapeCsvCell)
            .join(',');
    });

    triggerDownload('corpus-odyssee.csv', '\uFEFF' + [headers.join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8;');
}

/**
 * Monte le bloc Citation & Export FAIR dans #citation-export-mount.
 * @param {object} work
 * @param {'fr' | 'en'} [lang=getCurrentLang()]
 */
export function mountCitationExport(work, lang = getCurrentLang()) {
    const mount = document.getElementById('citation-export-mount');
    if (!mount || !work) return;

    const t = COPY[lang] || COPY.fr;
    let styleMode = 'apa';

    const getCurrentCitation = () =>
        styleMode === 'chicago' ? buildChicagoCitation(work, lang) : buildApaCitation(work, lang);

    mount.innerHTML = `
    <div class="pt-4 border-t border-slate-200/80 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
          ${t.heading}
        </span>
        <div class="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            data-cite-mode="apa"
            aria-pressed="true"
            class="px-2.5 py-0.5 rounded-md bg-slate-900 text-white transition"
          >${t.apaLabel}</button>
          <button
            type="button"
            data-cite-mode="chicago"
            aria-pressed="false"
            class="px-2.5 py-0.5 rounded-md text-slate-600 hover:text-slate-900 transition"
          >${t.chicagoLabel}</button>
        </div>
      </div>

      <p
        id="citation-preview-text"
        class="text-xs text-slate-600 bg-white border border-slate-200/80 rounded-xl p-3 leading-relaxed select-all"
      >${getCurrentCitation()}</p>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          id="btn-copy-citation"
          class="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-blue-600 text-white text-[11px] font-semibold transition"
        >${t.copyBtn}</button>

        <button
          type="button"
          id="btn-export-work-json"
          class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold transition"
        >${t.exportWorkJson}</button>

        <button
          type="button"
          id="btn-export-corpus-csv"
          class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold transition"
        >${t.exportCorpusCsv}</button>
      </div>
    </div>
  `;

    const previewEl = document.getElementById('citation-preview-text');
    const copyBtn = document.getElementById('btn-copy-citation');
    const modeBtns = mount.querySelectorAll('[data-cite-mode]');

    modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            styleMode = btn.getAttribute('data-cite-mode') === 'chicago' ? 'chicago' : 'apa';
            modeBtns.forEach((b) => {
                const active = b.getAttribute('data-cite-mode') === styleMode;
                b.setAttribute('aria-pressed', String(active));
                b.className = active
                    ? 'px-2.5 py-0.5 rounded-md bg-slate-900 text-white transition'
                    : 'px-2.5 py-0.5 rounded-md text-slate-600 hover:text-slate-900 transition';
            });
            if (previewEl) {
                previewEl.textContent = getCurrentCitation();
            }
            if (copyBtn) {
                copyBtn.textContent = t.copyBtn;
            }
        });
    });

    copyBtn?.addEventListener('click', async () => {
        const textToCopy = getCurrentCitation();
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(textToCopy);
            } else {
                const area = document.createElement('textarea');
                area.value = textToCopy;
                document.body.appendChild(area);
                area.select();
                document.execCommand('copy');
                area.remove();
            }
            copyBtn.textContent = `✓ ${t.copiedBtn}`;
            window.setTimeout(() => {
                copyBtn.textContent = t.copyBtn;
            }, 1800);
        } catch {
            copyBtn.textContent = t.copyBtn;
        }
    });

    document.getElementById('btn-export-work-json')?.addEventListener('click', () => {
        triggerDownload(
            `oeuvre-${String(work.id).padStart(2, '0')}-${work.slug || work.id}.json`,
            JSON.stringify(work, null, 2),
            'application/json;charset=utf-8;'
        );
    });

    document.getElementById('btn-export-corpus-csv')?.addEventListener('click', () => {
        exportCorpusCsvFile().catch((err) => console.error('[citation-export] CSV error:', err));
    });
}

// Écoute automatique lorsque museum-spa.js rend une fiche détaillée
window.addEventListener('odyssee:workrender', (event) => {
    const { work, lang } = event.detail || {};
    if (work) {
        mountCitationExport(work, lang);
    }
});
