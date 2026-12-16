/**
 * src/js/museum/audio-player.js
 * Lecteur audioguide accessible + ambiance sonore marine optionnelle (Palier 2).
 * - Ambiance marine STRICTEMENT désactivée par défaut (activation explicite par l'utilisateur)
 * - Utilise le MP3 local dès qu'il est non vide (ex. assets/audio/oeuvre_01_fr.mp3)
 * - Si le MP3 n'est pas encore enregistré, propose un repli propre par synthèse vocale
 *   (Web Speech API) afin de rester immédiatement testable et accessible
 * - Si assets/audio/ocean_ambient.mp3 est vide/absent, génère un souffle océanique doux
 *   via Web Audio API uniquement au clic (arrêt et nettoyage stricts à la fermeture)
 */

import { getWorkContent, resolvePath } from '../core/data-loader.js';
import { getCurrentLang } from '../core/layout.js';

const COPY = {
    fr: {
        heading: 'Capsule Audioguide',
        mp3Ready: 'Enregistrement audio disponible (60–90 s)',
        ttsFallbackInfo: 'Capsule MP3 non encore enregistrée — lecture vocale accessible disponible :',
        play: 'Écouter',
        pause: 'Pause',
        stop: 'Arrêter',
        ambientLabel: 'Ambiance marine',
        ambientOff: 'Désactivée',
        ambientOn: 'Active',
        volumeLabel: 'Volume ambiance',
        noSpeechSupport: 'Capsule audio bientôt disponible (déposez un fichier MP3 dans assets/audio/).',
    },
    en: {
        heading: 'Audio Guide Capsule',
        mp3Ready: 'Recorded audio guide available (60–90 s)',
        ttsFallbackInfo: 'MP3 capsule not yet recorded — accessible voice reading available:',
        play: 'Listen',
        pause: 'Pause',
        stop: 'Stop',
        ambientLabel: 'Ocean ambience',
        ambientOff: 'Off',
        ambientOn: 'On',
        volumeLabel: 'Ambience volume',
        noSpeechSupport: 'Audio capsule coming soon (place an MP3 file inside assets/audio/).',
    },
};

let activeAudioCleanup = null;

/**
 * Vérifie via requête HEAD qu'un fichier audio existe et fait plus de 128 octets (non vide).
 * @param {string} url
 * @returns {Promise<boolean>}
 */
async function hasNonEmptyAudioFile(url) {
    if (!url) return false;
    try {
        const res = await fetch(url, { method: 'HEAD' });
        if (!res.ok) return false;
        const len = Number(res.headers.get('content-length') || 0);
        return len > 128;
    } catch {
        return false;
    }
}

/**
 * Synthétiseur discret de houle marine via Web Audio API (repli si ocean_ambient.mp3 est vide).
 * Ne démarre jamais sans action explicite de l'utilisateur.
 */
function createSyntheticOceanEngine() {
    let ctx = null;
    let masterGain = null;
    let running = false;

    return {
        start(volume = 0.25) {
            if (running) return;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;

            ctx = new AudioCtx();
            const bufferSize = ctx.sampleRate * 4;
            const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const output = noiseBuffer.getChannelData(0);

            // Bruit brun doux filtré évoquant la houle
            let lastOut = 0;
            for (let i = 0; i < bufferSize; i++) {
                const white = Math.random() * 2 - 1;
                output[i] = (lastOut + 0.02 * white) / 1.02;
                lastOut = output[i];
                output[i] *= 2.4;
            }

            const source = ctx.createBufferSource();
            source.buffer = noiseBuffer;
            source.loop = true;

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 340;

            // LFO très lent pour le ressac (~8 secondes par vague)
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.value = 0.12;
            lfoGain.gain.value = 140;
            lfo.connect(lfoGain);
            lfoGain.connect(filter.frequency);

            masterGain = ctx.createGain();
            masterGain.gain.value = volume * 0.35;

            source.connect(filter);
            filter.connect(masterGain);
            masterGain.connect(ctx.destination);

            source.start();
            lfo.start();
            running = true;
        },
        setVolume(volume) {
            if (masterGain && ctx) {
                masterGain.gain.setTargetAtTime(volume * 0.35, ctx.currentTime, 0.08);
            }
        },
        stop() {
            if (ctx) {
                ctx.close().catch(() => { });
                ctx = null;
                masterGain = null;
            }
            running = false;
        },
    };
}

/**
 * Arrête toute lecture en cours (MP3, synthèse vocale, ambiance marine).
 */
export function cleanupAudioPlayer() {
    if (typeof activeAudioCleanup === 'function') {
        activeAudioCleanup();
        activeAudioCleanup = null;
    }
}

/**
 * Monte le lecteur audioguide + contrôle d'ambiance sonore dans #audio-player-mount.
 *
 * @param {object} work
 */
export async function mountAudioPlayer(work) {
    cleanupAudioPlayer();

    const mount = document.getElementById('audio-player-mount');
    if (!mount || !work) return;

    const lang = getCurrentLang();
    const t = COPY[lang] ?? COPY.fr;
    const content = getWorkContent(work, lang);

    const rawAudioPath = work.media?.audio?.[lang] || work.media?.audio?.fr || null;
    const audioUrl = rawAudioPath ? resolvePath(rawAudioPath) : '';
    const ambientUrl = resolvePath('assets/audio/ocean_ambient.mp3');

    const [hasWorkMp3, hasAmbientMp3] = await Promise.all([
        hasNonEmptyAudioFile(audioUrl),
        hasNonEmptyAudioFile(ambientUrl),
    ]);

    // Vérifier que le composant n'a pas été démonté pendant les vérifications HEAD
    if (!document.body.contains(mount)) return;

    const hasSpeech = typeof window.speechSynthesis !== 'undefined';

    // État local de l'ambiance sonore (TOUJOURS désactivée par défaut)
    let ambientActive = false;
    let ambientVolume = 0.3;
    let ambientAudioEl = null;
    const syntheticOcean = createSyntheticOceanEngine();

    // État de lecture TTS (si pas de MP3)
    let ttsPlaying = false;
    let ttsPaused = false;

    mount.innerHTML = `
    <section class="glass-panel rounded-2xl p-5 space-y-4" aria-label="${t.heading}">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="w-8 h-8 rounded-full bg-blue-600/25 border border-blue-500/40 text-blue-300 flex items-center justify-center text-sm" aria-hidden="true">🎧</span>
          <div>
            <h2 class="font-display text-base font-bold text-slate-50 leading-tight">${t.heading}</h2>
            <p class="text-[11px] text-slate-400">${hasWorkMp3 ? t.mp3Ready : t.ttsFallbackInfo}</p>
          </div>
        </div>

        <!-- Contrôle d'ambiance marine optionnelle (désactivée par défaut) -->
        <div class="flex items-center gap-2">
          <button
            type="button"
            id="btn-ambient-toggle"
            aria-pressed="false"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-xs font-semibold text-slate-300 transition"
          >
            <span aria-hidden="true">🌊</span>
            <span>${t.ambientLabel} : <strong id="ambient-status-label" class="font-semibold">${t.ambientOff}</strong></span>
          </button>
          <label for="ambient-volume-slider" class="sr-only">${t.volumeLabel}</label>
          <input
            id="ambient-volume-slider"
            type="range"
            min="0.05"
            max="1"
            step="0.05"
            value="${ambientVolume}"
            disabled
            class="w-16 accent-blue-500 disabled:opacity-35 cursor-pointer"
            title="${t.volumeLabel}"
          >
        </div>
      </div>

      <div id="audioguide-body">
        ${hasWorkMp3
            ? `
              <audio
                id="work-audio-element"
                controls
                preload="metadata"
                class="w-full h-10 rounded-lg"
                src="${audioUrl}"
              ></audio>
            `
            : hasSpeech
                ? `
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    id="btn-tts-play"
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition"
                  >▶ ${t.play}</button>
                  <button
                    type="button"
                    id="btn-tts-stop"
                    disabled
                    class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold transition"
                  >■ ${t.stop}</button>
                  <span id="tts-status" class="text-xs text-slate-400"></span>
                </div>
              `
                : `<p class="text-xs text-slate-400 italic">${t.noSpeechSupport}</p>`
        }
      </div>
    </section>
  `;

    // 1. Gestion de l'ambiance marine (MP3 local si présent, sinon houle synthétisée Web Audio)
    const ambientToggle = document.getElementById('btn-ambient-toggle');
    const ambientStatus = document.getElementById('ambient-status-label');
    const volumeSlider = document.getElementById('ambient-volume-slider');

    const stopAmbient = () => {
        ambientActive = false;
        if (ambientAudioEl) {
            ambientAudioEl.pause();
            ambientAudioEl.currentTime = 0;
        }
        syntheticOcean.stop();
        if (ambientToggle) {
            ambientToggle.setAttribute('aria-pressed', 'false');
            ambientToggle.classList.remove('bg-blue-600/25', 'border-blue-400/60', 'text-blue-200');
        }
        if (ambientStatus) ambientStatus.textContent = t.ambientOff;
        if (volumeSlider) volumeSlider.disabled = true;
    };

    const startAmbient = async () => {
        ambientActive = true;
        if (hasAmbientMp3) {
            if (!ambientAudioEl) {
                ambientAudioEl = new Audio(ambientUrl);
                ambientAudioEl.loop = true;
            }
            ambientAudioEl.volume = ambientVolume;
            try {
                await ambientAudioEl.play();
            } catch {
                syntheticOcean.start(ambientVolume);
            }
        } else {
            syntheticOcean.start(ambientVolume);
        }

        if (ambientToggle) {
            ambientToggle.setAttribute('aria-pressed', 'true');
            ambientToggle.classList.add('bg-blue-600/25', 'border-blue-400/60', 'text-blue-200');
        }
        if (ambientStatus) ambientStatus.textContent = t.ambientOn;
        if (volumeSlider) volumeSlider.disabled = false;
    };

    ambientToggle?.addEventListener('click', () => {
        if (ambientActive) {
            stopAmbient();
        } else {
            startAmbient();
        }
    });

    volumeSlider?.addEventListener('input', (event) => {
        ambientVolume = Number(event.target.value);
        if (ambientAudioEl) ambientAudioEl.volume = ambientVolume;
        syntheticOcean.setVolume(ambientVolume);
    });

    // 2. Gestion du repli synthèse vocale (Web Speech API) si aucun MP3 n'est présent
    const playBtn = document.getElementById('btn-tts-play');
    const stopBtn = document.getElementById('btn-tts-stop');
    const statusEl = document.getElementById('tts-status');

    const stopTts = () => {
        if (hasSpeech) {
            window.speechSynthesis.cancel();
        }
        ttsPlaying = false;
        ttsPaused = false;
        if (playBtn) playBtn.textContent = `▶ ${t.play}`;
        if (stopBtn) stopBtn.disabled = true;
        if (statusEl) statusEl.textContent = '';
    };

    if (!hasWorkMp3 && hasSpeech && playBtn) {
        playBtn.addEventListener('click', () => {
            if (ttsPlaying && !ttsPaused) {
                window.speechSynthesis.pause();
                ttsPaused = true;
                playBtn.textContent = `▶ ${t.play}`;
                return;
            }

            if (ttsPlaying && ttsPaused) {
                window.speechSynthesis.resume();
                ttsPaused = false;
                playBtn.textContent = `❚❚ ${t.pause}`;
                return;
            }

            window.speechSynthesis.cancel();
            const spokenText = `${content.title}. ${content.location}. ${content.analysis}`;
            const utterance = new SpeechSynthesisUtterance(spokenText);
            utterance.lang = lang === 'en' ? 'en-US' : 'fr-FR';
            utterance.rate = 0.98;

            utterance.onend = stopTts;
            utterance.onerror = stopTts;

            ttsPlaying = true;
            ttsPaused = false;
            playBtn.textContent = `❚❚ ${t.pause}`;
            if (stopBtn) stopBtn.disabled = false;
            window.speechSynthesis.speak(utterance);
        });

        stopBtn?.addEventListener('click', stopTts);
    }

    const workAudioEl = document.getElementById('work-audio-element');

    activeAudioCleanup = () => {
        if (workAudioEl) {
            workAudioEl.pause();
        }
        stopTts();
        stopAmbient();
    };

    window.addEventListener('beforeunload', cleanupAudioPlayer, { once: true });
}
