/**
 * src/js/core/pwa-register.js
 * Enregistrement du Service Worker (sw.js) et suivi de l'état hors-ligne / en ligne.
 */

import { getBasePath } from './data-loader.js';

/**
 * Enregistre le Service Worker si le contexte sécurisé (HTTPS ou localhost) le permet.
 * @returns {Promise<ServiceWorkerRegistration | null>}
 */
export async function registerServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
        return null;
    }

    // Ignorer l'enregistrement sur file:// où les Service Workers sont interdits
    if (window.location.protocol === 'file:') {
        return null;
    }

    const swUrl = `${getBasePath()}sw.js`;

    try {
        const registration = await navigator.serviceWorker.register(swUrl, {
            scope: getBasePath(),
        });
        window.dispatchEvent(
            new CustomEvent('odyssee:swregistered', { detail: { registration } })
        );
        return registration;
    } catch (err) {
        console.warn('[pwa-register] Enregistrement du Service Worker ignoré/échoué :', err.message);
        return null;
    }
}

/**
 * Écoute les changements de connectivité (online / offline) et émet "odyssee:networkchange".
 * @param {(isOnline: boolean) => void} [onChange]
 * @returns {() => void} Fonction de nettoyage
 */
export function watchNetworkStatus(onChange) {
    const notify = () => {
        const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
        window.dispatchEvent(
            new CustomEvent('odyssee:networkchange', { detail: { isOnline } })
        );
        if (typeof onChange === 'function') {
            onChange(isOnline);
        }
    };

    window.addEventListener('online', notify);
    window.addEventListener('offline', notify);

    return () => {
        window.removeEventListener('online', notify);
        window.removeEventListener('offline', notify);
    };
}
