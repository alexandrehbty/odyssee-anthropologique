/**
 * src/js/core/layout.js
 * Injection unifiée du header, du menu mobile burger, du sélecteur de langue FR/EN
 * et du footer sur toutes les pages du projet.
 */

import { getBasePath } from './data-loader.js';

const LANG_STORAGE_KEY = 'odyssee_lang';
const SUPPORTED_LANGS = ['fr', 'en'];

const UI_COPY = {
    fr: {
        skipToContent: 'Aller au contenu principal',
        brandTitle: "L'Homme et la Mer",
        brandSubtitle: 'Odyssée Anthropologique',
        navLabel: 'Navigation principale',
        mobileMenuOpen: 'Ouvrir le menu de navigation',
        mobileMenuClose: 'Fermer le menu de navigation',
        langSwitchLabel: 'Choisir la langue',
        links: {
            home: 'Accueil',
            globe: 'Globe 3D',
            museum: 'Musée Virtuel',
            project: 'Le Projet',
        },
        footer: {
            aboutTitle: "L'Homme et la Mer",
            aboutDesc:
                'Application de médiation culturelle et d’humanités numériques explorant 30 000 ans de relations entre les sociétés humaines et l’océan.',
            exploreTitle: 'Explorer',
            standardsTitle: 'Standards & Open Data',
            corpusJson: 'Corpus JSON (Dublin Core)',
            methodology: 'Démarche scientifique & FAIR',
            comparator: 'Comparateur d’œuvres',
            online: 'En ligne',
            offline: 'Mode hors-ligne actif',
            copyright: '© 2026 — L’Homme et la Mer : Une Odyssée Anthropologique (Architecture V2 Static-First & FAIR)',
        },
    },
    en: {
        skipToContent: 'Skip to main content',
        brandTitle: 'Humans & the Sea',
        brandSubtitle: 'Anthropological Odyssey',
        navLabel: 'Main navigation',
        mobileMenuOpen: 'Open navigation menu',
        mobileMenuClose: 'Close navigation menu',
        langSwitchLabel: 'Select language',
        links: {
            home: 'Home',
            globe: '3D Globe',
            museum: 'Virtual Museum',
            project: 'The Project',
        },
        footer: {
            aboutTitle: 'Humans & the Sea',
            aboutDesc:
                'A digital humanities and cultural mediation platform tracing 30,000 years of evolving relationships between human societies and the ocean.',
            exploreTitle: 'Explore',
            standardsTitle: 'Standards & Open Data',
            corpusJson: 'JSON Corpus (Dublin Core)',
            methodology: 'Scientific Approach & FAIR',
            comparator: 'Artwork Comparator',
            online: 'Online',
            offline: 'Offline mode active',
            copyright: '© 2026 — Humans & the Sea: An Anthropological Odyssey (V2 Static-First & FAIR Architecture)',
        },
    },
};

/**
 * Retourne la langue courante persistée ("fr" par défaut).
 * @returns {'fr' | 'en'}
 */
export function getCurrentLang() {
    try {
        const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
        if (SUPPORTED_LANGS.includes(saved)) {
            return /** @type {'fr' | 'en'} */ (saved);
        }
    } catch {
        // Stockage indisponible (mode privé restrictif)
    }
    return 'fr';
}

/**
 * Met à jour la langue courante, synchronise <html lang> et émet "odyssee:langchange".
 * @param {'fr' | 'en'} lang
 */
export function setCurrentLang(lang) {
    const safeLang = SUPPORTED_LANGS.includes(lang) ? lang : 'fr';
    try {
        window.localStorage.setItem(LANG_STORAGE_KEY, safeLang);
    } catch {
        // Ignorer si localStorage est bloqué
    }
    document.documentElement.lang = safeLang;
    window.dispatchEvent(new CustomEvent('odyssee:langchange', { detail: { lang: safeLang } }));
}

/**
 * Indique si l'utilisateur préfère les animations réduites.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Calcule les URLs de navigation correctes selon la page courante.
 */
function getNavRoutes() {
    const base = getBasePath();
    return {
        home: `${base}index.html`,
        globe: `${base}pages/globe.html`,
        museum: `${base}pages/musee.html`,
        project: `${base}pages/projet.html`,
        corpusJson: `${base}data/corpus.json`,
        comparator: `${base}pages/musee.html?compare=8,9`,
    };
}

/**
 * Construit le HTML du header et du menu mobile burger.
 */
function buildHeaderMarkup(activePage, lang, fixedHeader) {
    const copy = UI_COPY[lang] ?? UI_COPY.fr;
    const routes = getNavRoutes();
    const navItems = [
        { key: 'home', href: routes.home, label: copy.links.home },
        { key: 'globe', href: routes.globe, label: copy.links.globe },
        { key: 'museum', href: routes.museum, label: copy.links.museum },
        { key: 'project', href: routes.project, label: copy.links.project },
    ];

    const desktopLinks = navItems
        .map(
            (item) => `
      <a
        href="${item.href}"
        class="site-nav__link"
        ${activePage === item.key ? 'aria-current="page"' : ''}
      >${item.label}</a>`
        )
        .join('');

    const mobileLinks = navItems
        .map(
            (item) => `
      <a
        href="${item.href}"
        class="mobile-nav__link"
        ${activePage === item.key ? 'aria-current="page"' : ''}
      >
        <span>${item.label}</span>
        <span aria-hidden="true">→</span>
      </a>`
        )
        .join('');

    return `
    <header class="site-header ${fixedHeader ? 'site-header--fixed' : ''}" role="banner">
      <div class="site-header__inner">
        <a href="${routes.home}" class="site-brand" aria-label="${copy.brandTitle} — ${copy.brandSubtitle}">
          <span class="site-brand__mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9"></circle>
              <path d="M3.6 13.5c2.2-1.4 4.3-1.4 6.4 0s4.2 1.4 6.4 0c1.3-.8 2.6-1.1 3.9-.9"></path>
              <path d="M5 17c1.8-1 3.6-1 5.4 0s3.6 1 5.4 0c1-.6 2-.8 3-.7"></path>
            </svg>
          </span>
          <span class="site-brand__text">
            <span class="site-brand__title">${copy.brandTitle}</span>
            <span class="site-brand__subtitle">${copy.brandSubtitle}</span>
          </span>
        </a>

        <nav class="site-nav" aria-label="${copy.navLabel}">
          ${desktopLinks}
        </nav>

        <div class="site-header__actions">
          <div class="lang-switch" role="group" aria-label="${copy.langSwitchLabel}">
            <button
              type="button"
              class="lang-switch__btn"
              data-lang-choice="fr"
              aria-pressed="${lang === 'fr' ? 'true' : 'false'}"
            >FR</button>
            <button
              type="button"
              class="lang-switch__btn"
              data-lang-choice="en"
              aria-pressed="${lang === 'en' ? 'true' : 'false'}"
            >EN</button>
          </div>

          <button
            type="button"
            class="burger-btn"
            id="mobile-menu-toggle"
            aria-expanded="false"
            aria-controls="mobile-nav-drawer"
            aria-label="${copy.mobileMenuOpen}"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <line x1="4" y1="7" x2="20" y2="7"></line>
              <line x1="4" y1="12" x2="20" y2="12"></line>
              <line x1="4" y1="17" x2="20" y2="17"></line>
            </svg>
          </button>
        </div>
      </div>
    </header>

    <nav id="mobile-nav-drawer" class="mobile-nav" aria-label="${copy.navLabel}" hidden>
      ${mobileLinks}
    </nav>
  `;
}

/**
 * Construit le HTML du footer unifié.
 */
function buildFooterMarkup(lang) {
    const copy = (UI_COPY[lang] ?? UI_COPY.fr).footer;
    const links = (UI_COPY[lang] ?? UI_COPY.fr).links;
    const routes = getNavRoutes();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    return `
    <footer class="site-footer" role="contentinfo">
      <div class="site-footer__inner">
        <div>
          <h2 class="site-footer__heading">${copy.aboutTitle}</h2>
          <p style="margin:0; font-size:0.9rem; color:var(--slate-400); max-width:34ch;">
            ${copy.aboutDesc}
          </p>
        </div>

        <div>
          <h2 class="site-footer__heading">${copy.exploreTitle}</h2>
          <ul class="site-footer__list">
            <li><a class="site-footer__link" href="${routes.home}">${links.home}</a></li>
            <li><a class="site-footer__link" href="${routes.globe}">${links.globe}</a></li>
            <li><a class="site-footer__link" href="${routes.museum}">${links.museum}</a></li>
            <li><a class="site-footer__link" href="${routes.comparator}">${copy.comparator}</a></li>
          </ul>
        </div>

        <div>
          <h2 class="site-footer__heading">${copy.standardsTitle}</h2>
          <ul class="site-footer__list">
            <li><a class="site-footer__link" href="${routes.project}">${copy.methodology}</a></li>
            <li><a class="site-footer__link" href="${routes.corpusJson}" download="corpus-odyssee.json">${copy.corpusJson}</a></li>
          </ul>
        </div>
      </div>

      <div class="site-footer__bottom">
        <span>${copy.copyright}</span>
        <span id="network-status-pill" class="offline-pill ${isOffline ? 'is-offline' : ''}" role="status" aria-live="polite">
          <span class="offline-pill__dot" aria-hidden="true"></span>
          <span class="offline-pill__label">${isOffline ? copy.offline : copy.online}</span>
        </span>
      </div>
    </footer>
  `;
}

/**
 * Initialise et injecte le layout partagé (skip-link, header, burger, footer).
 * Les conteneurs #site-header-mount et #site-footer-mount sont utilisés s'ils existent,
 * sinon le header est inséré au début du <body> et le footer à la fin.
 *
 * @param {{
 *   activePage?: 'home' | 'globe' | 'museum' | 'project',
 *   fixedHeader?: boolean,
 *   hideFooter?: boolean,
 *   mainId?: string
 * }} [options]
 */
export function initLayout({
    activePage = 'home',
    fixedHeader = false,
    hideFooter = false,
    mainId = 'main-content',
} = {}) {
    let currentLang = getCurrentLang();
    document.documentElement.lang = currentLang;

    // 1. Lien d'évitement clavier
    let skipLink = document.querySelector('.skip-link');
    if (!skipLink) {
        skipLink = document.createElement('a');
        skipLink.className = 'skip-link';
        skipLink.href = `#${mainId}`;
        document.body.prepend(skipLink);
    }

    // 2. Points de montage Header & Footer
    let headerMount = document.getElementById('site-header-mount');
    if (!headerMount) {
        headerMount = document.createElement('div');
        headerMount.id = 'site-header-mount';
        skipLink.insertAdjacentElement('afterend', headerMount);
    }

    let footerMount = document.getElementById('site-footer-mount');
    if (!hideFooter && !footerMount) {
        footerMount = document.createElement('div');
        footerMount.id = 'site-footer-mount';
        document.body.append(footerMount);
    }

    const updateNetworkIndicator = () => {
        const pill = document.getElementById('network-status-pill');
        if (!pill) return;
        const copy = (UI_COPY[currentLang] ?? UI_COPY.fr).footer;
        const offline = navigator.onLine === false;
        pill.classList.toggle('is-offline', offline);
        const labelEl = pill.querySelector('.offline-pill__label');
        if (labelEl) {
            labelEl.textContent = offline ? copy.offline : copy.online;
        }
    };

    let closeMobileMenu = () => { };

    const render = () => {
        const copy = UI_COPY[currentLang] ?? UI_COPY.fr;
        skipLink.textContent = copy.skipToContent;

        headerMount.innerHTML = buildHeaderMarkup(activePage, currentLang, fixedHeader);
        if (!hideFooter && footerMount) {
            footerMount.innerHTML = buildFooterMarkup(currentLang);
        }

        // Contrôles du sélecteur de langue
        headerMount.querySelectorAll('[data-lang-choice]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const chosen = btn.getAttribute('data-lang-choice');
                if (chosen && chosen !== currentLang) {
                    setCurrentLang(/** @type {'fr' | 'en'} */(chosen));
                }
            });
        });

        // Contrôles du menu mobile burger
        const toggleBtn = document.getElementById('mobile-menu-toggle');
        const drawer = document.getElementById('mobile-nav-drawer');

        const setMenuOpen = (isOpen) => {
            if (!toggleBtn || !drawer) return;
            drawer.hidden = !isOpen;
            toggleBtn.setAttribute('aria-expanded', String(isOpen));
            toggleBtn.setAttribute('aria-label', isOpen ? copy.mobileMenuClose : copy.mobileMenuOpen);
        };

        closeMobileMenu = () => setMenuOpen(false);

        if (toggleBtn && drawer) {
            toggleBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                const isCurrentlyOpen = toggleBtn.getAttribute('aria-expanded') === 'true';
                setMenuOpen(!isCurrentlyOpen);
            });

            drawer.querySelectorAll('a').forEach((link) => {
                link.addEventListener('click', () => setMenuOpen(false));
            });
        }

        updateNetworkIndicator();
    };

    render();

    // Synchronisation si la langue change depuis un autre module
    window.addEventListener('odyssee:langchange', (event) => {
        const nextLang = event.detail?.lang;
        if (nextLang && nextLang !== currentLang) {
            currentLang = nextLang;
            render();
        }
    });

    // Fermeture propre du menu mobile au clavier (Escape), au clic hors tiroir ou en passant sur desktop
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeMobileMenu();
        }
    });

    document.addEventListener('click', (event) => {
        const drawer = document.getElementById('mobile-nav-drawer');
        const toggleBtn = document.getElementById('mobile-menu-toggle');
        if (!drawer || drawer.hidden) return;
        if (!drawer.contains(event.target) && !toggleBtn?.contains(event.target)) {
            closeMobileMenu();
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth >= 1024) {
            closeMobileMenu();
        }
    });

    window.addEventListener('online', updateNetworkIndicator);
    window.addEventListener('offline', updateNetworkIndicator);
}
