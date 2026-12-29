/**
 * Shared PWA glue for the three pages of the app:
 *
 *   - registers sw.js, which makes the app installable and keeps it working
 *     offline (see sw.js for what is cached and when);
 *   - keeps the browser's offer to install the app for the "تثبيت التطبيق"
 *     row of the settings (Chromium, Android and desktop). On iOS the app is
 *     installed from the share menu of the browser, and the row says how.
 */
(function () {
    'use strict';

    /* -----------------------------------------------------------------------
       Service worker
    ----------------------------------------------------------------------- */

    /* The worker sits next to this script: resolve it from the script's own
       location (not from the page) so pages in subfolders — e.g.
       QuranHifz/memorize.html — register the same worker at the app root. */
    var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || 'pwa.js';
    var SW_URL = new URL('sw.js', SCRIPT_SRC).href;

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register(SW_URL, { updateViaCache: 'none' })
                .catch(function (error) {
                    console.warn('Service worker registration failed:', error);
                });
        });
    }

    /* -----------------------------------------------------------------------
       Install
    ----------------------------------------------------------------------- */

    var offer = null;   // the browser's own offer, kept until it is used

    function installed() {
        return window.matchMedia('(display-mode: standalone)').matches
            || window.navigator.standalone === true;
    }

    /* An iPhone or iPad (which calls itself a Mac) installs from its share
     * menu and makes no offer of its own. */
    function byHand() {
        return /iPhone|iPad|iPod/.test(navigator.userAgent)
            || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    }

    function tell() {
        window.dispatchEvent(new Event('quran-install'));
    }

    window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();   // asked for in the settings, when the reader wants it
        offer = event;
        tell();
    });

    window.addEventListener('appinstalled', function () {
        offer = null;
        tell();
    });

    /* For the settings (shell.js): possible() says whether to show the row,
     * and ask() opens the browser's offer, or resolves to false where the
     * reader has to do it by hand. */
    window.QuranInstall = {
        possible: function () {
            return !installed() && (Boolean(offer) || byHand());
        },
        ask: function () {
            if (!offer) return Promise.resolve(false);
            var prompt = offer;
            offer = null;   // it can only be used once
            prompt.prompt();
            return prompt.userChoice.then(function () {
                tell();
                return true;
            });
        }
    };
})();
