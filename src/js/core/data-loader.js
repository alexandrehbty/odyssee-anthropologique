/**
 * src/js/core/data-loader.js
 * Source unique de vérité : chargement, cache mémoire, résolution de chemins
 * et filtrage des jeux de données JSON (periods, corpus, themes, flows).
 */

const cache = new Map();
const pending = new Map();

/**
 * Retourne le préfixe relatif vers la racine du projet selon la profondeur de la page.
 * - Depuis index.html (racine)       -> "./"
 * - Depuis pages/globe.html (pages/) -> "../"
 * @returns {string}
 */
export function getBasePath() {
    const path = window.location.pathname.replace(/\\/g, '/');
    return path.includes('/pages/') ? '../' : './';
}

/**
 * Normalise un chemin relatif d'asset ou de donnée (ex. "../assets/img/..." ou "data/corpus.json")
 * afin qu'il fonctionne indifféremment depuis la racine ou depuis le dossier /pages/.
 * @param {string | null | undefined} rawPath
 * @returns {string}
 */
export function resolvePath(rawPath) {
    if (!rawPath) return '';
    if (/^(https?:|data:|blob:|\/)/i.test(rawPath)) {
        return rawPath;
    }
    const cleaned = rawPath.replace(/^(\.\.\/|\.\/)+/, '');
    return `${getBasePath()}${cleaned}`;
}

/**
 * Charge et met en cache un fichier JSON avec déduplication des requêtes simultanées.
 * @param {string} relativePath Chemin relatif à la racine du projet (ex. "data/corpus.json")
 * @param {{ optional?: boolean, fallback?: any }} [options]
 * @returns {Promise<any>}
 */
async function fetchJsonCached(relativePath, { optional = false, fallback = null } = {}) {
    if (cache.has(relativePath)) {
        return cache.get(relativePath);
    }

    if (pending.has(relativePath)) {
        return pending.get(relativePath);
    }

    const url = resolvePath(relativePath);

    const request = (async () => {
        try {
            const response = await fetch(url, {
                headers: { Accept: 'application/json' },
            });

            if (!response.ok) {
                if (optional) {
                    cache.set(relativePath, fallback);
                    return fallback;
                }
                throw new Error(`HTTP ${response.status} lors du chargement de ${url}`);
            }

            const rawText = await response.text();
            if (!rawText.trim()) {
                if (optional) {
                    cache.set(relativePath, fallback);
                    return fallback;
                }
                throw new Error(`Le fichier JSON "${relativePath}" est vide.`);
            }

            const parsed = JSON.parse(rawText);
            cache.set(relativePath, parsed);
            return parsed;
        } catch (error) {
            if (optional) {
                console.warn(`[data-loader] Fichier optionnel indisponible (${relativePath}) :`, error.message);
                cache.set(relativePath, fallback);
                return fallback;
            }

            const isFileProtocol = window.location.protocol === 'file:';
            const hint = isFileProtocol
                ? ' Lancez le site via un serveur HTTP local (ex. "python -m http.server 8000") pour éviter le blocage CORS.'
                : '';

            throw new Error(`[data-loader] Impossible de charger "${relativePath}" (${error.message}).${hint}`);
        } finally {
            pending.delete(relativePath);
        }
    })();

    pending.set(relativePath, request);
    return request;
}

/** @returns {Promise<Array<object>>} */
export function loadPeriods() {
    return fetchJsonCached('data/periods.json');
}

/** @returns {Promise<Array<object>>} */
export function loadCorpus() {
    return fetchJsonCached('data/corpus.json');
}

/** @returns {Promise<Array<object>>} */
export function loadThemes() {
    return fetchJsonCached('data/themes.json');
}

/**
 * Charge les flux culturels (optionnel tant que Palier 2 n'est pas rempli).
 * @returns {Promise<Array<object>>}
 */
export function loadFlows() {
    return fetchJsonCached('data/flows.json', { optional: true, fallback: [] });
}

/**
 * Charge les traductions d'interface (optionnel tant que Palier 3 n'est pas rempli).
 * @returns {Promise<object>}
 */
export function loadUiTranslations() {
    return fetchJsonCached('data/ui-i18n.json', { optional: true, fallback: {} });
}

/**
 * Charge simultanément les jeux de données fondamentaux du projet.
 * @returns {Promise<{ periods: Array<object>, corpus: Array<object>, themes: Array<object> }>}
 */
export async function loadAllData() {
    const [periods, corpus, themes] = await Promise.all([
        loadPeriods(),
        loadCorpus(),
        loadThemes(),
    ]);
    return { periods, corpus, themes };
}

/**
 * Retourne une œuvre par son identifiant numérique (ou chaîne numérique).
 * @param {number | string} id
 * @returns {Promise<object | null>}
 */
export async function getWorkById(id) {
    const numericId = Number(id);
    if (!Number.isFinite(numericId)) return null;
    const corpus = await loadCorpus();
    return corpus.find((work) => work.id === numericId) ?? null;
}

/**
 * Retourne une période par sa clé (ex. "paleolithic").
 * @param {string} key
 * @returns {Promise<object | null>}
 */
export async function getPeriodByKey(key) {
    if (!key) return null;
    const periods = await loadPeriods();
    return periods.find((period) => period.key === key) ?? null;
}

/**
 * Extrait un texte localisé ({ fr, en }) avec repli garanti sur le français.
 * @param {object | string | null | undefined} localizedObj
 * @param {'fr' | 'en'} [lang='fr']
 * @returns {string}
 */
export function getLocalizedField(localizedObj, lang = 'fr') {
    if (!localizedObj) return '';
    if (typeof localizedObj === 'string') return localizedObj;
    return localizedObj[lang] ?? localizedObj.fr ?? localizedObj.en ?? '';
}

/**
 * Retourne le bloc de contenu éditorial d'une œuvre dans la langue demandée.
 * @param {object} work
 * @param {'fr' | 'en'} [lang='fr']
 * @returns {object}
 */
export function getWorkContent(work, lang = 'fr') {
    if (!work?.content) return {};
    return work.content[lang] ?? work.content.fr ?? {};
}

/**
 * Filtre un tableau d'œuvres par période, thème transversal et recherche plein texte.
 * @param {Array<object>} corpus
 * @param {{ period?: string | null, theme?: string | null, search?: string, lang?: 'fr' | 'en' }} [filters]
 * @returns {Array<object>}
 */
export function filterWorks(corpus, { period = null, theme = null, search = '', lang = 'fr' } = {}) {
    const normalizedQuery = search.trim().toLowerCase();

    return corpus.filter((work) => {
        if (period && period !== 'all' && work.period !== period) {
            return false;
        }

        if (theme && theme !== 'all') {
            const themes = Array.isArray(work.themes) ? work.themes : [];
            if (!themes.includes(theme)) {
                return false;
            }
        }

        if (normalizedQuery) {
            const content = getWorkContent(work, lang);
            const haystack = [
                content.title,
                content.shortTitle,
                content.civil,
                content.location,
                content.concept,
                content.summary,
                content.analysis,
                work.geo?.country,
                work.dublinCore?.creator,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            if (!haystack.includes(normalizedQuery)) {
                return false;
            }
        }

        return true;
    });
}

/**
 * Vide le cache mémoire (utile pour le débogage ou un rechargement forcé).
 */
export function clearDataCache() {
    cache.clear();
    pending.clear();
}
