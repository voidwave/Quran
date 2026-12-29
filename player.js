/**
 * The recitation: one player for the three pages.
 *
 * It plays the ayah files of the chosen reciter (audio.js knows where they are
 * and keeps them for offline use), goes on from ayah to ayah and from surah to
 * surah, opens a surah with its basmala, and drives the controls every page
 * has: the round button of the dock, the strip above it on phones and the
 * group in the bar on wide windows.
 *
 * Moving to another page of the app does not end a recitation: the ayah and
 * the second it was at are handed over, and the next page picks them up.
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const files = window.QuranAudio;

    const RECITER_KEY = 'quran-reciter';
    const CONTINUOUS_KEY = 'quran-continuous';
    const HANDOVER_KEY = 'quran-playing';
    const HANDOVER_MS = 15000;

    const WORD_AUDIO = 'https://verses.quran.com/wbw/';   // word by word recitation

    /* Used when the list on the audio server cannot be read. */
    const KNOWN_RECITERS = [
        { id: 'Abdulrahman-AlSudais', name: 'عبدالرحمن السديس' },
        { id: 'Maher-Almuagily', name: 'ماهر المعيقلي' },
        { id: 'Saud-AlShuraym', name: 'سعود الشريم' },
        { id: 'Yasir-AlDosary', name: 'ياسر الدوسري' }
    ];

    const state = {
        key: null,          // the ayah being recited, "18:10"
        basmala: false,     // the file that plays is the basmala before it
        on: false,          // it is sounding, or about to
        until: null         // the last ayah of a chosen range; null = go on
    };

    let audio = null;
    let token = 0;          // a file that arrives after a newer pick is dropped
    let ahead = null;       // { path, source } of the file that comes next
    let reciters = [];
    let reciterId = '';
    let wanted = false;     // the reader asked for sound (not paused by hand)
    let switching = false;  // the pause that is coming is only a change of file
    const watchers = [];

    const read = key => {
        try {
            return localStorage.getItem(key);
        } catch (error) {
            return null;
        }
    };

    const write = (key, value) => {
        try {
            localStorage.setItem(key, value);
        } catch (error) {
            /* private mode: the choice holds until the page closes */
        }
    };

    let continuous = read(CONTINUOUS_KEY) !== '0';

    const say = text => window.QuranShell && window.QuranShell.toast(text);

    /* ----------------------------------------------------------------------
     * The controls every page has
     * ------------------------------------------------------------------- */

    const at = id => document.getElementById(id);
    const ui = {
        dock: at('dock-play'),
        main: at('player-main'),
        ayah: at('player-ayah'),
        reciter: at('player-reciter'),
        bar: at('player-bar'),
        previous: at('player-previous'),
        next: at('player-next'),
        loop: at('player-loop'),
        stop: at('player-stop')
    };

    function draw() {
        const root = document.documentElement;
        root.classList.toggle('has-track', Boolean(state.key));
        const label = state.on ? 'إيقاف التلاوة مؤقتًا' : 'استماع';
        ui.dock.classList.toggle('is-playing', state.on);
        ui.dock.setAttribute('aria-label', label);
        ui.main.firstElementChild.classList.toggle('is-playing', state.on);
        ui.ayah.textContent = state.key
            ? book.name(book.sura(state.key)) + '، الآية ' + book.digits(book.aya(state.key))
            : 'استماع';
        const reciter = reciters.find(item => item.id === reciterId);
        ui.reciter.textContent = reciter ? reciter.name : '';
        ui.loop.setAttribute('aria-pressed', String(continuous));
        if (!state.key) ui.bar.style.width = '0';
    }

    function changed(what) {
        draw();
        for (const watcher of watchers) watcher(state, what);
    }

    /* ----------------------------------------------------------------------
     * Playing
     * ------------------------------------------------------------------- */

    function element() {
        if (audio) return audio;
        audio = new Audio();
        files.enableFade(audio);   // short fades hide the cut between two files
        audio.addEventListener('play', () => { state.on = true; changed('state'); });
        audio.addEventListener('pause', () => {
            if (switching || audio.ended) {
                switching = false;
                return;
            }
            /* By hand, or by the device: a call, headphones pulled out. */
            wanted = false;
            state.on = false;
            changed('state');
        });
        audio.addEventListener('ended', advance);
        audio.addEventListener('error', failed);
        audio.addEventListener('timeupdate', () => {
            const share = audio.duration ? audio.currentTime / audio.duration : 0;
            ui.bar.style.width = (state.basmala ? 0 : Math.min(100, share * 100)).toFixed(1) + '%';
        });
        return audio;
    }

    const pathOf = (key, basmala) => files.path(reciterId, book.sura(key), basmala ? 0 : book.aya(key));

    /* Whether anything follows by itself: a chosen passage is always recited
     * to its end. */
    const goesOn = () => continuous || state.basmala || Boolean(state.until);

    /* What follows a file: the ayah after its basmala, the next ayah, or the
     * basmala of the next surah. */
    function following(key, basmala) {
        if (basmala) return { key, basmala: false };
        if (key === state.until) return null;
        const next = book.next(key);
        if (!next) return null;
        return { key: next, basmala: book.aya(next) === 1 && book.hasBasmala(book.sura(next)) };
    }

    /* The next file is fetched while this one sounds, so the two join. */
    function prepare() {
        const next = goesOn() ? following(state.key, state.basmala) : null;
        const path = next && pathOf(next.key, next.basmala);
        if (!path || (ahead && ahead.path === path)) return;
        drop();
        ahead = { path, source: files.source(path) };
    }

    function drop() {
        if (!ahead) return;
        ahead.source.then(src => { if (src.startsWith('blob:')) URL.revokeObjectURL(src); }, () => { });
        ahead = null;
    }

    async function load(key, basmala, from) {
        const mine = ++token;
        const path = pathOf(key, basmala);
        const player = element();
        if (!player.paused) {
            switching = true;
            player.pause();
        }
        state.key = key;
        state.basmala = basmala;
        state.on = wanted;
        ui.bar.style.width = '0';
        changed('track');

        let source;
        if (ahead && ahead.path === path) {
            source = ahead.source;
            ahead = null;
        } else {
            drop();
            source = files.source(path);
        }
        const src = await source;
        if (mine !== token) {
            if (src.startsWith('blob:')) URL.revokeObjectURL(src);
            return;
        }
        files.setSource(player, src, path);
        if (from) player.currentTime = from;
        if (wanted) sound();
        prepare();
    }

    function sound() {
        wanted = true;
        const started = element().play();
        if (started) started.catch(error => {
            /* A page that was only just opened may not make a sound before it
             * is touched: the strip then waits, paused. Real failures come
             * through the error event. */
            if (error && error.name === 'NotAllowedError') {
                wanted = false;
                state.on = false;
                changed('state');
            }
        });
    }

    function play(key, options) {
        if (!reciterId) {
            recitersReady.then(() => play(key, options));
            return;
        }
        wanted = true;
        state.until = (options && options.until) || null;
        load(key, Boolean(options && options.basmala), (options && options.from) || 0);
    }

    /* The whole surah: its basmala first. */
    const playSurah = id => play(id + ':1', { basmala: book.hasBasmala(id) });

    function pause() {
        wanted = false;
        if (audio) audio.pause();
        state.on = false;
        changed('state');
    }

    function resume() {
        wanted = true;
        state.on = true;
        changed('state');
        /* Still on its way: load() starts it when it arrives. */
        if (audio && audio.src) sound();
    }

    /* The play button of an ayah: starts it, or pauses and goes on when it is
     * the one being recited. */
    function toggle(key, options) {
        if (key && key !== state.key) play(key, options);
        else if (state.on) pause();
        else if (state.key) resume();
    }

    function step(direction) {
        if (!state.key) return;
        const key = direction > 0 ? book.next(state.key) : book.previous(state.key);
        if (!key) return;
        /* Stepping out of a chosen range leaves it. */
        if (state.until && book.compare(key, state.until) > 0) state.until = null;
        load(key, false, 0);
    }

    function advance() {
        const next = goesOn() ? following(state.key, state.basmala) : null;
        if (next) {
            load(next.key, next.basmala, 0);
            return;
        }
        /* The next press on play recites the passage again. */
        if (state.until) {
            stop();
            return;
        }
        wanted = false;
        state.on = false;
        ui.bar.style.width = '0';
        if (continuous) say('انتهت التلاوة، بلغت آخر المصحف.');
        changed('state');
    }

    function stop() {
        token += 1;
        wanted = false;
        drop();
        if (audio) audio.pause();
        state.key = null;
        state.basmala = false;
        state.until = null;
        state.on = false;
        changed('track');
    }

    function failed() {
        const error = audio.error;
        if (!error || error.code === 1 || !state.key) return;   // 1 = another file was picked
        console.warn('Could not play ' + audio.dataset.audioPath, error);
        if (state.basmala) {   // a missing basmala does not end the recitation
            load(state.key, false, 0);
            return;
        }
        say(navigator.onLine === false
            ? 'لا اتصال بالشبكة، وهذه الآية غير محفوظة على الجهاز.'
            : 'تعذّر تشغيل ملف التلاوة. جرّب قارئًا آخر أو أعد المحاولة.');
        wanted = false;
        state.on = false;
        changed('state');
    }

    /* The sound of one word; resolves when it has ended. The files are named
     * after the place of the word in its ayah: 17:105, word 5 is
     * wbw/017_105_005.mp3. */
    let wordAudio = null;

    function word(key, place) {
        const name = book.split(key).concat(place).map(number => String(number).padStart(3, '0')).join('_');
        if (state.on) pause();
        if (!wordAudio) wordAudio = new Audio();
        wordAudio.src = WORD_AUDIO + name + '.mp3';
        return new Promise(resolve => {
            wordAudio.onended = resolve;
            wordAudio.play().catch(error => {
                if (error.name !== 'AbortError') say('تعذّر تشغيل تلاوة الكلمة.');
                resolve();
            });
        });
    }

    /* ----------------------------------------------------------------------
     * Choices
     * ------------------------------------------------------------------- */

    function setReciter(id) {
        if (id === reciterId) return;
        reciterId = id;
        write(RECITER_KEY, id);
        drop();
        /* The ayah in hand goes on in the new voice. */
        if (state.key) load(state.key, state.basmala, 0);
        changed('reciter');
    }

    function setContinuous(on) {
        continuous = on;
        write(CONTINUOUS_KEY, on ? '1' : '0');
        if (on && state.key) prepare(); else drop();
        changed('continuous');
    }

    const recitersReady = files.reciters().catch(() => KNOWN_RECITERS).then(list => {
        reciters = [].concat(list && list.length !== 0 ? list : KNOWN_RECITERS);
        const stored = read(RECITER_KEY);
        reciterId = reciters.some(item => item.id === stored) ? stored : reciters[0].id;
        changed('reciter');
        return reciters;
    });

    /* ----------------------------------------------------------------------
     * From one page of the app to the next
     * ------------------------------------------------------------------- */

    /* Called when a tab is followed; `keep` is false for tasmee3, where the
     * reader is the one who recites. */
    function handOver(keep) {
        try {
            if (!keep || !state.key) {
                sessionStorage.removeItem(HANDOVER_KEY);
                return;
            }
            sessionStorage.setItem(HANDOVER_KEY, JSON.stringify({
                key: state.key, basmala: state.basmala, on: state.on, until: state.until,
                from: audio && !audio.ended ? audio.currentTime : 0, t: Date.now()
            }));
        } catch (error) {
            /* no session storage: the recitation ends with the page */
        }
    }

    async function pickUp() {
        let left = null;
        try {
            left = JSON.parse(sessionStorage.getItem(HANDOVER_KEY));
            sessionStorage.removeItem(HANDOVER_KEY);
        } catch (error) {
            left = null;
        }
        if (!left || !left.key || Date.now() - left.t > HANDOVER_MS) return null;
        await recitersReady;
        wanted = Boolean(left.on);
        state.until = left.until || null;
        load(left.key, Boolean(left.basmala), left.from || 0);
        return left.key;
    }

    ui.loop.addEventListener('click', () => {
        setContinuous(!continuous);
        say(continuous ? 'تلاوة متواصلة' : 'تتوقف التلاوة بعد هذه الآية');
    });
    ui.stop.addEventListener('click', stop);

    window.QuranPlayer = {
        state, ui,
        get reciters() { return reciters; },
        get reciterId() { return reciterId; },
        get continuous() { return continuous; },
        recitersReady, setReciter, setContinuous,
        play, playSurah, toggle, pause, step, stop, word, handOver, pickUp,
        watch: watcher => watchers.push(watcher)
    };
})();
