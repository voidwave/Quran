/**
 * The mushaf (index2.html): the printed pages, and the ayah in hand.
 *
 * Tapping an ayah opens it: its tafsir, its translations and its words, with
 * listening, tasmee3, a bookmark and copying one tap away. Holding a word
 * opens the ayah on that word. On a phone this is a sheet over the lower part
 * of the page, which stays readable and tappable above it; on a wide window it
 * is a panel beside the pages that is always there.
 *
 * The page opens at ?surah=&ayah=, at #p294 (a page), at #s18 (a surah), or
 * where the reader left it (resume.js).
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const shell = window.QuranShell;
    const player = window.QuranPlayer;
    const library = window.QuranLibrary;
    const resume = window.QuranResume;
    const { desk, icon, escape, marks, store } = shell;
    const digits = book.digits;

    const WORD_AUDIO = 'https://verses.quran.com/';   // word by word recitation
    const TIP_KEY = 'quran-tip';
    const SAVE_MS = 400;     // how long the scrolling rests before the place is stored
    const WARM_MS = 1800;    // when the texts of the sheet are fetched ahead of the first tap

    const at = id => document.getElementById(id);
    const panel = at('panel');
    const body = at('panel-body');
    const root = document.documentElement;

    const state = {
        key: null,         // the ayah that was picked, "18:10"
        open: false,       // the sheet is up (on a phone)
        word: null,        // the word that was picked, by its place in the ayah
        tab: 'tafsir',     // 'tafsir' | 'translation' | 'words'
        big: false,        // the sheet at its full height
        drawing: 0
    };

    const view = new window.QuranPages.View({
        host: at('pages'),
        card: { play: true, label: (key, text) => 'الآية ' + digits(book.aya(key)) + ': ' + text },
        tap: word => pick(word.k, { sheet: true }),
        hold: word => {
            state.tab = 'words';
            pick(word.k, { sheet: true, word: word.p });
        },
        drawn: () => {
            markWord();
            markBanners();
        },
        moved,
        room: () => 388 + 18,
        covered: () => (desk.matches ? 0
            : state.open ? panel.offsetHeight
                : player.state.key ? 152 : 88)
    });

    /* ----------------------------------------------------------------------
     * Where the reader is
     * ------------------------------------------------------------------- */

    const inPages = key => view.pair(view.page).includes(book.pageOf(key));

    /* The ayah the panel shows: the one picked, else (on a wide window, where
     * the panel never closes) the first of the page. */
    const shownKey = () => state.key || book.firstOn(view.page);

    function here() {
        const playing = player.state.key;
        const key = state.key && inPages(state.key) ? state.key : playing && inPages(playing) ? playing : null;
        const pages = view.pair(view.page);
        return {
            key: key || view.ayahAtTop(),
            page: key ? book.pageOf(key) : view.page,
            pages: pages.length > 1 ? pages : null,
            exact: Boolean(key)
        };
    }

    let saving = null;

    function moved(turned) {
        if (turned) {
            /* An ayah of a page that is no longer in view is let go, unless
             * it is being read in the sheet or recited. */
            if (state.key && !state.open && state.key !== player.state.key && !inPages(state.key)) {
                state.key = null;
                state.word = null;
                paint();
            }
            const place = '#p' + view.page;
            if (location.hash !== place || location.search) history.replaceState(null, '', location.pathname + place);
            shell.moved();
            if (desk.matches && !state.key) {
                paint();
                drawPanel();
            }
        }
        clearTimeout(saving);
        saving = setTimeout(save, SAVE_MS);
    }

    function save() {
        const { key } = here();
        const [surah, ayah] = book.split(key);
        resume.remember('index2', { page: view.page, surah, ayah });
        shell.moved();
    }

    /* ----------------------------------------------------------------------
     * Picking an ayah
     * ------------------------------------------------------------------- */

    function paint() {
        const playing = player.state.key;
        const marked = new Set(marks.list().map(mark => mark.k));
        /* Beside the pages the panel always shows an ayah: until one is
         * picked, a soft band says which. */
        const shown = desk.matches && !state.key ? shownKey() : null;
        view.paint(key => (key === state.key ? 'band'
            : key === playing ? (state.key ? 'band band--soft' : 'band')
                : key === shown ? 'band band--soft' : ''), marked);
        markWord();
        markBanners();
    }

    function pick(key, options) {
        const how = options || {};
        state.key = key;
        state.word = how.word || null;
        paint();
        if (how.sheet && !desk.matches) openSheet();
        drawPanel();
        shell.moved();
        view.reveal(key, !how.now);
        clearTimeout(saving);
        saving = setTimeout(save, SAVE_MS);
    }

    /* Goes to an ayah from the go-to screen: it is marked on its page, and
     * the sheet stays closed so the page is seen whole. */
    async function go(key) {
        closeSheet(true);
        await view.goToPage(book.pageOf(key), true);
        pick(key, {});
    }

    function goPage(page) {
        closeSheet(true);
        letGo();
        view.goToPage(page, true);
    }

    function letGo() {
        state.key = null;
        state.word = null;
        paint();
        if (desk.matches) drawPanel();
    }

    function step(direction) {
        const key = direction > 0 ? book.next(shownKey()) : book.previous(shownKey());
        if (key) pick(key, { sheet: state.open });
    }

    /* ----------------------------------------------------------------------
     * The sheet of a phone
     * ------------------------------------------------------------------- */

    let watcher = null;   // Android's back gesture closes the sheet, where the browser tells

    const sheetHeight = big => {
        const window_ = window.innerHeight;
        return big ? Math.min(760, window_ - at('top').offsetHeight - 10)
            : Math.min(392, Math.round(window_ * 0.58));
    };

    function openSheet() {
        dropTip();
        panel.style.setProperty('--panel', sheetHeight(state.big) + 'px');
        if (state.open) return;
        state.open = true;
        panel.hidden = false;
        root.classList.add('has-panel');
        view.snap(false);
        /* Room below the last page, so its last lines come clear of the sheet. */
        document.body.style.paddingBottom = sheetHeight(false) + 'px';
        if ('CloseWatcher' in window) {
            try {
                watcher = new window.CloseWatcher();
                watcher.onclose = () => closeSheet();
            } catch (error) {
                watcher = null;
            }
        }
    }

    function closeSheet(leaving) {
        if (!state.open) return;
        state.open = false;
        state.big = false;
        panel.hidden = true;
        root.classList.remove('has-panel');
        if (watcher) {
            watcher.onclose = null;
            watcher.destroy();
            watcher = null;
        }
        document.body.style.paddingBottom = '';
        if (leaving) {
            settle();
            return;
        }
        const key = state.key;
        letGo();
        /* The page comes back whole when it fits the screen. */
        if (key && !player.state.key && view.size.fits) view.scroll(view.topOf(view.page), true);
        settle();
    }

    /* The pages settle one by one again, once the scrolling has ended. */
    let settling = null;
    function settle() {
        clearTimeout(settling);
        settling = setTimeout(() => view.snap(!state.open && !player.state.key), 500);
    }

    /* The handle: drag it to size the sheet or push it away, tap it for the
     * full height. */
    const grip = at('panel-grip');
    let drag = null;

    grip.addEventListener('pointerdown', event => {
        drag = { y: event.clientY, height: panel.offsetHeight, moved: false };
        grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener('pointermove', event => {
        if (!drag) return;
        const by = drag.y - event.clientY;
        if (Math.abs(by) > 5) drag.moved = true;
        if (!drag.moved) return;
        panel.classList.add('is-dragged');
        panel.style.setProperty('--panel', Math.max(110, Math.min(sheetHeight(true) + 12, drag.height + by)) + 'px');
    });
    const release = () => {
        if (!drag) return;
        const height = panel.offsetHeight;
        const wasMoved = drag.moved;
        drag = null;
        panel.classList.remove('is-dragged');
        if (wasMoved && height < sheetHeight(false) - 90) {
            closeSheet();
            return;
        }
        state.big = wasMoved ? height > (sheetHeight(false) + sheetHeight(true)) / 2 : !state.big;
        grip.setAttribute('aria-label', state.big ? 'تصغير اللوحة' : 'توسيع اللوحة');
        panel.style.setProperty('--panel', sheetHeight(state.big) + 'px');
    };
    grip.addEventListener('pointerup', release);
    grip.addEventListener('pointercancel', release);
    grip.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        drag = { moved: false };
        release();
    });

    /* ----------------------------------------------------------------------
     * What the panel shows
     * ------------------------------------------------------------------- */

    function drawPanel() {
        if (!state.open && !desk.matches) return;
        const key = shownKey();
        const [surah, ayah] = book.split(key);
        at('panel-title').innerHTML = 'الآية ' + digits(ayah) + ' <span>' + escape(book.name(surah)) + '</span>';
        at('panel-previous').disabled = !book.previous(key);
        at('panel-next').disabled = !book.next(key);
        at('act-recite').href = book.url('QuranHifz/memorize.html?surah=' + surah + '&ayah=' + ayah);

        const marked = marks.has(key);
        at('act-mark').setAttribute('aria-pressed', String(marked));
        at('act-mark').lastElementChild.textContent = marked ? 'محفوظة' : 'علامة';
        drawPlaying();

        /* On a wide window there is room for the tafsir and the translations
         * under each other. */
        const tabs = desk.matches ? [['tafsir', 'التفسير والترجمة'], ['words', 'الكلمات']]
            : [['tafsir', 'التفسير'], ['translation', 'الترجمة'], ['words', 'الكلمات']];
        const tab = desk.matches && state.tab === 'translation' ? 'tafsir' : state.tab;
        at('panel-tabs').innerHTML = tabs.map(([id, label]) =>
            '<button type="button" data-tab="' + id + '" aria-pressed="' + (id === tab) + '">' + label + '</button>').join('');
        drawBody(key, tab);
    }

    function drawPlaying() {
        const on = player.state.on && player.state.key === shownKey();
        at('act-play').classList.toggle('is-playing', on);
        at('act-play').lastElementChild.textContent = on ? 'إيقاف' : 'استماع';
    }

    async function drawBody(key, tab) {
        const mine = ++state.drawing;
        /* What was there stays until the new text is ready, which it usually
         * is at once; only a file that has to come first shows as waiting. */
        const waiting = setTimeout(() => {
            if (mine === state.drawing) body.innerHTML = '<p class="waiting">جارٍ التحميل…</p>';
        }, 120);
        let html = '';
        try {
            html = tab === 'words' ? await wordCards(key) : await texts(key, tab);
        } catch (error) {
            console.warn(error);
            html = '<p class="waiting">تعذّر التحميل. تأكد من الاتصال ثم أعد المحاولة.</p>';
        }
        clearTimeout(waiting);
        if (mine !== state.drawing) return;
        const same = body.dataset.key === key && body.dataset.tab === tab;
        body.innerHTML = html;
        body.dataset.key = key;
        body.dataset.tab = tab;
        if (!same) body.scrollTop = 0;
        const card = body.querySelector('.word-card.is-open');
        if (card) body.scrollTop = Math.max(0, card.offsetTop - body.offsetTop - 20);
    }

    async function texts(key, tab) {
        await library.ready;
        const kind = desk.matches ? null : tab;
        const none = tab === 'translation' ? 'لا ترجمة مختارة بعد.' : 'لا تفسير مختار بعد.';
        const list = await library.blocks(key, kind);
        const [surah, ayah] = book.split(key);
        return (list || '<p class="waiting">' + none + '</p>')
            + '<div class="panel__foot"><a class="link-btn" href="index.html?surah=' + surah + '&ayah=' + ayah + '">افتحها في صفحة التفسير'
            + icon('go', 18, 2) + '</a><button class="link-btn" type="button" data-sources>اختر المصادر</button></div>';
    }

    async function wordCards(key) {
        const { font, words } = await book.words(key);
        return '<div class="word-grid">' + words.map(word =>
            '<button class="word-card' + (state.word === word.p ? ' is-open' : '') + '" type="button" data-word="' + word.p + '" aria-label="'
            + escape(word.x) + ', ' + escape(word.tr || '') + '">'
            + '<span class="word-card__glyph" style="font-family:\'' + font + '\'">' + word.g + '</span>'
            + '<span class="word-card__tr">' + escape(word.tr || '') + '</span>'
            + '<span class="word-card__tl">' + escape(word.tl || '') + '</span></button>').join('') + '</div>';
    }

    /* The word that is picked, on the page and in the list. */
    function markWord() {
        for (const node of document.querySelectorAll('.word.is-open')) node.classList.remove('is-open');
        if (state.key && state.word) {
            const drawn = view.drawn.get(book.pageOf(state.key));
            const node = drawn && window.QuranPages.nodesOf(drawn, state.key).find(item => item.word.p === state.word);
            if (node) node.classList.add('is-open');
        }
        for (const card of body.querySelectorAll('.word-card')) {
            card.classList.toggle('is-open', Number(card.dataset.word) === state.word);
        }
    }

    /* The sound of one word. The files are named after the place of the word
     * in its ayah: 17:105, word 5 is wbw/017_105_005.mp3. */
    let wordAudio = null;

    function playWord(key, place) {
        const name = book.split(key).concat(place).map(number => String(number).padStart(3, '0')).join('_');
        if (player.state.on) player.pause();
        if (!wordAudio) wordAudio = new Audio();
        wordAudio.src = WORD_AUDIO + 'wbw/' + name + '.mp3';
        wordAudio.play().catch(error => {
            if (error.name !== 'AbortError') shell.toast('تعذّر تشغيل تلاوة الكلمة.');
        });
    }

    body.addEventListener('click', event => {
        const card = event.target.closest('.word-card');
        if (card) {
            const key = shownKey();
            state.key = key;
            state.word = Number(card.dataset.word);
            paint();
            playWord(key, state.word);
        } else if (event.target.closest('[data-sources]')) {
            library.open();
        } else if (event.target.closest('a')) {
            player.handOver(true);
        }
    });

    at('panel-tabs').addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        state.tab = button.dataset.tab;
        state.word = null;
        markWord();
        drawPanel();
        at('panel-tabs').querySelector('[aria-pressed="true"]').focus();
    });

    at('panel-previous').addEventListener('click', () => step(-1));
    at('panel-next').addEventListener('click', () => step(1));
    at('panel-close').addEventListener('click', () => closeSheet());

    at('act-play').addEventListener('click', () => {
        const key = shownKey();
        state.key = key;
        player.toggle(key);
        paint();
    });
    at('act-recite').addEventListener('click', () => player.handOver(false));
    at('act-mark').addEventListener('click', () => marks.toggle(shownKey()));
    at('act-copy').addEventListener('click', async () => {
        const key = shownKey();
        const data = await book.page(book.pageOf(key));
        shell.copyAyah(key, data.verses.find(verse => verse.k === key).text);
    });

    marks.watch(() => {
        paint();
        drawPanel();
    });
    library.watch(() => {
        if (state.tab !== 'words') drawPanel();
    });

    /* ----------------------------------------------------------------------
     * Reciting
     * ------------------------------------------------------------------- */

    let last = null;   // the ayah that was recited before this one

    player.watch(async (now, what) => {
        if (what === 'track') {
            const key = now.key;
            const before = last;
            last = key;
            view.snap(!state.open && !key);
            if (key) dropTip();
            /* The panel goes along when it was on the recited ayah. */
            if (key && (state.key === before || state.key === key)) {
                state.key = state.open || desk.matches ? key : null;
                state.word = null;
            }
            paint();
            drawPanel();
            shell.moved();
            if (!key) return;
            /* The page follows, unless the reader has moved on to another. */
            if (!before || before === key || await view.inView(before)) view.reveal(key, true);
            return;
        }
        drawPlaying();
        markBanners();
    });

    /* The button in the banner of a surah recites it from its beginning. */
    at('pages').addEventListener('click', event => {
        const button = event.target.closest('.banner__play');
        if (!button) return;
        const surah = Number(button.dataset.surah);
        if (player.state.key && book.sura(player.state.key) === surah) player.toggle(player.state.key);
        else {
            state.key = null;
            player.playSurah(surah);
        }
    });

    function markBanners() {
        const surah = player.state.key ? book.sura(player.state.key) : 0;
        for (const button of document.querySelectorAll('.banner__play')) {
            button.classList.toggle('is-playing', player.state.on && Number(button.dataset.surah) === surah);
        }
    }

    /* Shows the recited ayah again; false when it is in sight already. */
    function find(key) {
        const drawn = view.drawn.get(book.pageOf(key));
        const nodes = drawn ? window.QuranPages.nodesOf(drawn, key) : [];
        if (nodes.length) {
            const area = nodes[0].getBoundingClientRect();
            if (area.top >= at('top').offsetHeight - 4 && area.bottom <= window.innerHeight - 90) return false;
        }
        view.reveal(key, true);
        return true;
    }

    /* ----------------------------------------------------------------------
     * The tip, the keyboard, and the start
     * ------------------------------------------------------------------- */

    function dropTip() {
        if (at('tip').hidden) return;
        at('tip').hidden = true;
        store.set(TIP_KEY, '1');
    }

    at('tip-close').addEventListener('click', dropTip);

    document.addEventListener('keydown', event => {
        if (event.target.closest('input, textarea, select, dialog')) return;
        if (event.key === 'Escape') closeSheet();
        /* In a mushaf the next page is the one on the left. */
        else if (event.key === 'ArrowLeft') view.turn(1);
        else if (event.key === 'ArrowRight') view.turn(-1);
        else return;
        event.preventDefault();
    });

    window.addEventListener('hashchange', () => {
        const place = fromHash();
        if (place) view.goToPage(place);
    });

    /* From one layout to the other: the panel is the same element. */
    desk.addEventListener('change', layout);

    function layout() {
        if (desk.matches) {
            state.open = false;
            root.classList.remove('has-panel');
            document.body.style.paddingBottom = '';
            panel.hidden = false;
        } else {
            panel.hidden = !state.open;
        }
        view.snap(!state.open && !player.state.key);
        paint();
        drawPanel();
        shell.moved();
    }

    window.addEventListener('resize', () => {
        if (state.open) panel.style.setProperty('--panel', sheetHeight(state.big) + 'px');
    });

    function fromHash() {
        const page = Number((/^#p(\d+)$/.exec(location.hash) || [])[1]);
        const surah = book.chapter(Number((/^#s(\d+)$/.exec(location.hash) || [])[1]));
        return page >= 1 && page <= book.PAGES ? page : surah ? surah.firstPage : 0;
    }

    async function start() {
        /* The place comes from the address and the memory, not from the
         * browser's own idea of the scroll position. */
        if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
        try {
            await book.ready;
        } catch (error) {
            console.warn(error);
            at('pages').innerHTML = '<p class="note">تعذّر تحميل المصحف. تأكد من الاتصال بالإنترنت ثم أعد تحميل الصفحة.</p>';
            return;
        }

        const query = new URLSearchParams(location.search);
        const asked = Number(query.get('surah')) + ':' + Number(query.get('ayah') || 1);
        const stored = resume.read() || {};
        const storedKey = book.has(stored.surah + ':' + stored.ayah) ? stored.surah + ':' + stored.ayah : null;

        let page = 1;
        let line = null;      // the ayah to put on the topmost line of a small screen
        let picked = null;
        if (book.has(asked)) {
            picked = asked;
            page = book.pageOf(asked);
        } else if (fromHash()) {
            page = fromHash();
            if (storedKey && stored.page === page) line = storedKey;
        } else if (storedKey) {
            page = stored.page && stored.view === 'index2' ? stored.page : book.pageOf(storedKey);
            line = storedKey;
        }

        view.page = page;
        view.fit();
        view.scroll(view.topOf(page));
        if (picked) state.key = picked;
        shell.start({ view: 'mushaf', here, go, goPage, step, find, listen, again: () => closeSheet() });
        layout();

        try {
            await view.open(page);
        } catch (error) {
            return;
        }
        if (picked) view.reveal(picked);
        else if (line && !view.size.fits && !desk.matches && line !== book.firstOn(page)) {
            const place = await view.placeOf(line);
            if (place) view.scroll(place.top - at('top').offsetHeight - 6);
        }
        shell.moved();

        const recited = await player.pickUp();
        if (!recited && !store.get(TIP_KEY) && !desk.matches) at('tip').hidden = false;

        /* The tafsir is fetched before it is asked for, so the first tap
         * answers at once; not where the reader saves data. */
        const saver = navigator.connection && navigator.connection.saveData;
        if (!saver) {
            setTimeout(() => library.ready.then(() => {
                for (const id of library.shown()) library.load(id).catch(() => { });
            }), WARM_MS);
        }
    }

    /* The play button with nothing chosen: from the ayah in hand, else from
     * the first of the page. */
    function listen() {
        player.play(state.key && inPages(state.key) ? state.key : here().key);
    }

    start();
})();
