/**
 * src/js/core/i18n.js
 * Module central de traduction dynamique FR / EN sur toutes les pages du projet.
 * - Lit data/ui-i18n.json via data-loader.js (avec repli intégré si absent/vide)
 * - Applique automatiquement les attributs [data-i18n], [data-i18n-html],
 *   [data-i18n-placeholder], [data-i18n-aria-label]
 * - Émet et réagit à "odyssee:langchange" et synchronise <html lang="fr|en">
 */

import { loadUiTranslations, getLocalizedField } from './data-loader.js';
import { getCurrentLang, setCurrentLang } from './layout.js';

const DEFAULT_FALLBACK_DICT = {
    brand: {
        title: { fr: "L'Homme et la Mer", en: 'Humans & the Sea' },
        subtitle: { fr: 'Odyssée Anthropologique', en: 'Anthropological Odyssey' },
    },
    nav: {
        home: { fr: 'Accueil', en: 'Home' },
        globe: { fr: 'Globe 3D', en: '3D Globe' },
        museum: { fr: 'Musée Virtuel', en: 'Virtual Museum' },
        project: { fr: 'Le Projet', en: 'The Project' },
    },
    network: {
        online: { fr: 'En ligne', en: 'Online' },
        offline: { fr: 'Mode hors-ligne actif', en: 'Offline mode active' },
        cachedReady: { fr: 'Prêt hors-ligne', en: 'Ready offline' },
    },
    citation: {
        heading: { fr: 'Citer & Exporter (FAIR)', en: 'Cite & Export (FAIR)' },
        apa: { fr: 'APA 7', en: 'APA 7' },
        chicago: { fr: 'Chicago', en: 'Chicago' },
        copy: { fr: 'Copier la citation', en: 'Copy citation' },
        copied: { fr: 'Citation copiée', en: 'Citation copied' },
        downloadJson: { fr: 'Exporter cette œuvre (JSON)', en: 'Export work (JSON)' },
        downloadCorpusJson: { fr: 'Corpus complet (JSON)', en: 'Full corpus (JSON)' },
        downloadCsv: { fr: 'Exporter le corpus (CSV)', en: 'Export corpus (CSV)' },
    },
};

let dictionary = DEFAULT_FALLBACK_DICT;
let initialized = false;

function lookupKey(dict, keyPath) {
    if (!dict || !keyPath) return null;
    return keyPath.split('.').reduce((acc, part) => (acc && typeof acc === 'object' ? acc[part] : null), dict);
}

/**
 * Traduit une clé pointée (ex. "nav.museum") dans la langue courante ou spécifiée.
 * @param {string} keyPath
 * @param {'fr' | 'en'} [lang]
 * @returns {string}
 */
export function t(keyPath, lang = getCurrentLang()) {
    const entry = lookupKey(dictionary, keyPath) ?? lookupKey(DEFAULT_FALLBACK_DICT, keyPath);
    if (!entry) return keyPath;
    return getLocalizedField(entry, lang);
}

/**
 * Applique les traductions aux éléments annotés du DOM.
 * @param {ParentNode} [root=document]
 * @param {'fr' | 'en'} [lang=getCurrentLang()]
 */
export function applyTranslations(root = document, lang = getCurrentLang()) {
    document.documentElement.lang = lang;

    root.querySelectorAll('[data-i18n]').forEach((el) => {
        const val = t(el.getAttribute('data-i18n'), lang);
        if (val) el.textContent = val;
    });

    root.querySelectorAll('[data-i18n-html]').forEach((el) => {
        const val = t(el.getAttribute('data-i18n-html'), lang);
        if (val) el.innerHTML = val;
    });

    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const val = t(el.getAttribute('data-i18n-placeholder'), lang);
        if (val && 'placeholder' in el) {
            el.placeholder = val;
        }
    });

    root.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
        const val = t(el.getAttribute('data-i18n-aria-label'), lang);
        if (val) el.setAttribute('aria-label', val);
    });
}

/**
 * Charge le dictionnaire ui-i18n.json et active la traduction globale.
 * @returns {Promise<'fr' | 'en'>}
 */
export async function initI18n() {
    try {
        const loaded = await loadUiTranslations();
        if (loaded && typeof loaded === 'object' && Object.keys(loaded).length > 0) {
            dictionary = { ...DEFAULT_FALLBACK_DICT, ...loaded };
        }
    } catch {
        dictionary = DEFAULT_FALLBACK_DICT;
    }

    const currentLang = getCurrentLang();
    applyTranslations(document, currentLang);

    if (!initialized) {
        initialized = true;
        window.addEventListener('odyssee:langchange', (event) => {
            const nextLang = event.detail?.lang || getCurrentLang();
            applyTranslations(document, nextLang);
        });
    }

    return currentLang;
}

export { getCurrentLang, setCurrentLang };
