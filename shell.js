/**
 * What the three pages of the app share around their content: the tabs, the
 * address pill with the "go to" screen behind it, the settings, the bookmarks,
 * the messages, and the icons. (The recitation is in player.js, the tafsirs
 * and translations in library.js.)
 *
 * A page hands itself over once with QuranShell.start({
 *     view      'mushaf' | 'tafseer' | 'tasmee'
 *     here()    where the reader is: { key: "18:10", page: 294, exact }
 *     go(key)   shows an ayah          goPage(page)   shows a printed page
 *     step(±1)  the ayah before or after (the player's arrows, when nothing
 *               is being recited)
 *     listen()  what the play button recites when nothing is chosen
 * }) and tells it with QuranShell.moved() that the place has changed.
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const player = window.QuranPlayer;
    const digits = book.digits;

    /* The wide layout; the same query as in app.css. */
    const desk = window.matchMedia('(min-width: 901px) and (min-height: 500px)');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    const THEME_KEY = 'quran-theme';
    const SIZE_KEY = 'quran-tafsir-size';
    const MARKS_KEY = 'quran-marks';
    const BEFORE_KEY = 'quran-before';

    const SIZE_MIN = 0.8;
    const SIZE_MAX = 1.6;

    /* The search starts at three letters, and draws its results a screen or
     * two at a time, so a very common word stays quick. */
    const SEARCH_LETTERS = 3;
    const SEARCH_WAIT_MS = 220;
    const HITS_AT_ONCE = 30;

    let page = null;   // what the page handed over

    /* ----------------------------------------------------------------------
     * Small helpers
     * ------------------------------------------------------------------- */

    const at = id => document.getElementById(id);

    const store = {
        get(key) {
            try {
                return localStorage.getItem(key);
            } catch (error) {
                return null;
            }
        },
        set(key, value) {
            try {
                localStorage.setItem(key, value);
            } catch (error) {
                /* private mode: the choice holds until the page closes */
            }
        },
        json(key, fallback) {
            try {
                const value = JSON.parse(this.get(key));
                return value === null ? fallback : value;
            } catch (error) {
                return fallback;
            }
        }
    };

    const escape = value => String(value === null || value === undefined ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    /* Every icon is one line on a 24px grid. */
    const ICONS = {
        book: 'M12 6.6C10.2 5.2 7.6 4.6 4 4.8v13.4c3.6-.2 6.2.4 8 1.8 1.8-1.4 4.4-2 8-1.8V4.8c-3.6-.2-6.2.4-8 1.8ZM12 6.6V20',
        mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
        play: 'M8.5 5.4v13.2L18.6 12z',
        pause: 'M9 6.5v11M15 6.5v11',
        search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
        tune: 'M4 7.5h9M18 7.5h2M4 16.5h2M11 16.5h9M15.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
        mark: 'M7 4h10v16l-5-3.8L7 20z',
        copy: 'M10.5 9h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 9 18.5v-8A1.5 1.5 0 0 1 10.5 9ZM15 9V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H9',
        x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
        right: 'M9.5 5.5 16 12l-6.5 6.5',
        left: 'M14.5 5.5 8 12l6.5 6.5',
        check: 'M5 12.5l4.5 4.5L19 7.5',
        plus: 'M12 5v14M5 12h14',
        minus: 'M5 12h14',
        eye: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12ZM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z',
        bulb: 'M9 17.5h6M10.2 21h3.6M9 17.5c0-1.4-.6-2.1-1.4-2.9a6.2 6.2 0 1 1 8.8 0c-.8.8-1.4 1.5-1.4 2.9',
        dice: 'M16.5 4 20 7l-3.5 3M20 7h-2.8c-4 0-5.4 10-9.4 10H4M16.5 14l3.5 3-3.5 3M20 17h-2.8c-1.3 0-2.3-1-3.2-2.5M4 7h3.8c1.2 0 2.2.9 3 2.2',
        dl: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14',
        app: 'M8.5 3.5h7A1.5 1.5 0 0 1 17 5v14a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19V5a1.5 1.5 0 0 1 1.5-1.5ZM10.8 17.7h2.4',
        sound: 'M4 9.7v4.6h3.4L12 18V6L7.4 9.7zM15.5 9.3a3.8 3.8 0 0 1 0 5.4M18 7a7 7 0 0 1 0 10',
        redo: 'M4.5 5v4.5H9M4.9 9.5A8 8 0 1 1 4 13',
        go: 'M19 12H5.5M11 6.2 5.2 12l5.8 5.8',
        rest: 'M18 5.8 11.8 12l6.2 6.2M7 5.8v12.4',
        lock: 'M7.5 11h9a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 18.5v-6A1.5 1.5 0 0 1 7.5 11ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3'
    };

    function icon(name, size, weight, extra) {
        return '<svg class="ic ' + (extra || '') + '" aria-hidden="true" width="' + (size || 22) + '" height="' + (size || 22)
            + '" viewBox="0 0 24 24" fill="' + (name === 'play' ? 'currentColor' : 'none')
            + '" stroke="currentColor" stroke-width="' + (weight || 1.8)
            + '" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICONS[name] + '"></path></svg>';
    }

    /* Both faces of a play button; the class is-playing picks one. */
    const playIcons = (size, weight) => icon('play', size, weight, 'ic--play') + icon('pause', size, weight, 'ic--pause');

    /* ----------------------------------------------------------------------
     * Messages
     * ------------------------------------------------------------------- */

    let toastBox = null;
    let toastTimer = null;

    function toast(text) {
        if (!toastBox) {
            toastBox = document.createElement('div');
            toastBox.className = 'toast';
            toastBox.setAttribute('role', 'status');
            if (toastBox.showPopover) toastBox.popover = 'manual';
            document.body.appendChild(toastBox);
        }
        toastBox.textContent = text;
        toastBox.hidden = false;
        /* As a popover it is drawn above a dialog that is open. */
        if (toastBox.showPopover) {
            if (toastBox.matches(':popover-open')) toastBox.hidePopover();
            toastBox.showPopover();
        }
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            if (toastBox.hidePopover) toastBox.hidePopover();
            toastBox.hidden = true;
        }, Math.min(9000, Math.max(2400, text.length * 70)));
    }

    /* ----------------------------------------------------------------------
     * Dialogs
     * ------------------------------------------------------------------- */

    function dialog(className, label, html) {
        const box = document.createElement('dialog');
        box.className = 'modal ' + className;
        box.setAttribute('aria-label', label);
        box.innerHTML = html;
        document.body.appendChild(box);

        /* A press on the dimmed page closes it; it must have started there
         * too, so a text selected past the edge does not. */
        let outside = false;
        box.addEventListener('pointerdown', event => { outside = event.target === box && !within(box, event); });
        box.addEventListener('click', event => {
            if (event.target === box && outside && !within(box, event)) box.close();
            else if (event.target.closest('[data-close]')) box.close();
        });
        /* The page behind stays where it is. */
        for (const type of ['touchmove', 'wheel']) {
            box.addEventListener(type, event => {
                if (event.target === box) event.preventDefault();
            }, { passive: false });
        }
        return box;
    }

    function within(box, event) {
        const area = box.getBoundingClientRect();
        return event.clientX >= area.left && event.clientX <= area.right
            && event.clientY >= area.top && event.clientY <= area.bottom;
    }

    function show(box) {
        if (box.open) return;
        if (box.showModal) box.showModal(); else box.setAttribute('open', '');
    }

    /* For something that is open over the page without being a dialog: calls
     * close() on Escape and on Android's back gesture. Returns the function
     * that ends the watching. */
    function whileOpen(close) {
        if ('CloseWatcher' in window) {
            const watcher = new window.CloseWatcher();
            watcher.onclose = close;
            return () => {
                watcher.onclose = null;
                watcher.destroy();
            };
        }
        const onKey = event => {
            if (event.key === 'Escape' && !document.querySelector('dialog[open]')) close();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }

    /* ----------------------------------------------------------------------
     * Theme and reading size
     * ------------------------------------------------------------------- */

    const theme = () => document.documentElement.getAttribute('data-theme');

    function setTheme(name) {
        document.documentElement.setAttribute('data-theme', name);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.content = name === 'dark' ? '#121918' : '#FBF6E9';
    }

    let size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Number(store.get(SIZE_KEY)) || 1));

    function setSize(value) {
        size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(value * 100) / 100));
        store.set(SIZE_KEY, size);
        document.documentElement.style.setProperty('--reading', size);
    }

    setTheme(theme());
    document.documentElement.style.setProperty('--reading', size);

    /* ----------------------------------------------------------------------
     * Bookmarks
     * ------------------------------------------------------------------- */

    const markWatchers = [];

    const marks = {
        /* [{ k: "18:10", t: when }], in the order of the Quran */
        list() {
            const stored = store.json(MARKS_KEY, []);
            return (Array.isArray(stored) ? stored : [])
                .filter(mark => mark && typeof mark.k === 'string' && book.has(mark.k))
                .sort((a, b) => book.compare(a.k, b.k));
        },
        has(key) {
            return this.list().some(mark => mark.k === key);
        },
        toggle(key) {
            const list = this.list();
            const on = !list.some(mark => mark.k === key);
            store.set(MARKS_KEY, JSON.stringify(on
                ? list.concat({ k: key, t: Date.now() })
                : list.filter(mark => mark.k !== key)));
            toast(on ? 'حُفظت العلامة' : 'أُزيلت العلامة');
            for (const watcher of markWatchers) watcher(key, on);
            return on;
        },
        watch: watcher => markWatchers.push(watcher)
    };

    /* Bookmarks set in another tab of the browser. */
    window.addEventListener('storage', event => {
        if (event.key === MARKS_KEY) for (const watcher of markWatchers) watcher(null, false);
    });

    /* ----------------------------------------------------------------------
     * Copy
     * ------------------------------------------------------------------- */

    async function copy(text, message) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (error) {
            /* No permission, or an older browser: the selection does it. */
            const area = document.createElement('textarea');
            area.value = text;
            area.style.cssText = 'position:fixed;opacity:0';
            (document.querySelector('dialog[open]') || document.body).appendChild(area);
            area.select();
            const done = document.execCommand('copy');
            area.remove();
            if (!done) {
                toast('تعذّر النسخ.');
                return;
            }
        }
        toast(message);
    }

    /* The ayah itself, then where it is from. */
    const copyAyah = (key, text) => copy(
        text.trim() + ' [' + book.name(book.sura(key)) + ': ' + digits(book.aya(key)) + ']',
        'نُسخت الآية ' + digits(book.aya(key)));

    /* ----------------------------------------------------------------------
     * Go to
     * ------------------------------------------------------------------- */

    const go = { box: null, tab: 'surahs', surah: 0, timer: null, run: 0 };

    const kinds = {
        ayah: place => ['سورة ' + book.name(book.sura(place.key)) + '، الآية ' + digits(book.aya(place.key)),
            place.near ? 'في السورة الحالية' : 'صفحة ' + digits(book.pageOf(place.key))],
        surah: place => ['سورة ' + book.name(book.sura(place.key)), surahLine(book.chapter(book.sura(place.key)))],
        page: place => ['صفحة ' + digits(place.page),
            'سورة ' + book.name(book.sura(book.firstOn(place.page))) + ' · الجزء ' + digits(book.juzOf(place.page))],
        juz: place => ['الجزء ' + digits(place.juz), 'صفحة ' + digits(place.page)]
    };

    const surahLine = item => book.ayahCount(item.versesCount) + ' · صفحة ' + digits(item.firstPage);

    function openGo(tab) {
        if (!go.box) buildGo();
        if (tab) go.tab = tab;
        go.field.value = '';
        go.surah = book.sura(page.here().key);
        drawGo();
        show(go.box);
        go.body.scrollTop = 0;
        if (go.tab === 'surahs') centre(go.body.querySelector('.surah.is-here'));
        /* On a wide window the field is ready to type in; on a phone the
         * keyboard waits until the field is touched. */
        if (desk.matches) go.field.focus(); else go.close.focus({ preventScroll: true });
        /* The two texts the search needs, so the first word is found at once. */
        book.clean().catch(() => { });
        book.uthmani().catch(() => { });
    }

    function centre(node) {
        if (node) go.body.scrollTop = Math.max(0, node.offsetTop - go.body.clientHeight / 3);
    }

    function buildGo() {
        go.box = dialog('go', 'انتقل إلى',
            '<div class="go__top"><label class="field">' + icon('search', 20, 2)
            + '<input type="search" id="go-field" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"'
            + ' aria-label="سورة أو صفحة أو آية أو كلمات" placeholder="سورة، صفحة، ١٨:١٠، أو كلمات"></label>'
            + '<button class="link-btn" type="button" data-close>إلغاء</button></div>'
            + '<div class="go__body" id="go-body"></div>');
        go.field = go.box.querySelector('input');
        go.close = go.box.querySelector('[data-close]');
        go.body = go.box.querySelector('.go__body');

        go.field.addEventListener('input', () => {
            clearTimeout(go.timer);
            go.timer = setTimeout(drawGo, SEARCH_WAIT_MS);
        });
        go.field.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                clearTimeout(go.timer);
                drawGo().then(() => {
                    const first = go.body.querySelector('.hit');
                    if (first && go.field.value.trim()) first.click();
                });
            } else if (event.key === 'Escape' && go.field.value) {
                /* The first Escape empties the field, the second closes. */
                event.preventDefault();
                go.field.value = '';
                drawGo();
            } else if (event.key === 'ArrowDown') {
                const first = go.body.querySelector('button');
                if (first) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });

        go.body.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button) return;
            const { key, page: number, tab, surah, drop, random } = button.dataset;
            if (tab) {
                go.tab = tab;
                drawGo();
                go.body.querySelector('[data-tab="' + tab + '"]').focus();
                if (tab === 'surahs') centre(go.body.querySelector('.surah.is-here'));
            } else if (surah) {
                go.surah = Number(surah);
                go.tab = 'ayahs';
                drawGo();
                go.body.scrollTop = 0;
            } else if (drop) {
                marks.toggle(drop);
                drawGo();
            } else if (random) {
                leave(random === 'ayah' ? book.randomAyah() : book.randomSurah());
            } else if (key) {
                leave(key);
            } else if (number) {
                leave(null, Number(number));
            }
        });
    }

    /* Goes to a place, and keeps the one that is left for "تابع من حيث وقفت". */
    function leave(key, number) {
        const from = page.here();
        const target = number || book.pageOf(key);
        if (from.page !== target) store.set(BEFORE_KEY, JSON.stringify({ k: from.key, t: Date.now() }));
        if (go.box && go.box.open) go.box.close();
        if (key) page.go(key); else page.goPage(number);
    }

    function drawGo() {
        const query = go.field.value.trim();
        const mine = ++go.run;
        return query ? drawResults(query, mine) : drawHome();
    }

    async function drawHome() {
        const here = page.here();
        const parts = ['<div class="go__home">'];

        const before = store.json(BEFORE_KEY, null);
        if (before && book.has(String(before.k)) && book.pageOf(before.k) !== here.page) {
            parts.push('<button class="go__back" type="button" data-key="' + before.k + '">' + icon('book', 24)
                + '<span><small>تابع من حيث وقفت</small><b>سورة ' + book.name(book.sura(before.k)) + '، الآية '
                + digits(book.aya(before.k)) + '</b></span>' + icon('left', 20, 2) + '</button>');
        }
        parts.push('<div class="go__dice">'
            + '<button class="fill-btn" type="button" data-random="ayah">' + icon('dice', 19) + 'آية عشوائية</button>'
            + '<button class="fill-btn" type="button" data-random="surah">' + icon('dice', 19) + 'سورة عشوائية</button></div>');

        const tab = (id, label) => '<button type="button" data-tab="' + id + '" aria-pressed="' + (go.tab === id) + '">' + label + '</button>';
        parts.push('<div class="seg" role="group" aria-label="طريقة الانتقال">'
            + tab('surahs', 'السور') + tab('ayahs', 'الآيات') + tab('juz', 'الأجزاء') + tab('marks', 'العلامات') + '</div>');

        if (go.tab === 'surahs') {
            const current = book.sura(here.key);
            parts.push('<div>' + book.chapters.map(item =>
                '<div class="surah' + (item.id === current ? ' is-here' : '') + '">'
                + '<button class="surah__open" type="button" data-key="' + item.id + ':1">'
                + '<span class="surah__no">' + digits(item.id) + '</span>'
                + '<span class="surah__name"><b>' + escape(item.nameArabic) + '</b><span>' + surahLine(item) + '</span></span></button>'
                + '<button class="surah__pick" type="button" data-surah="' + item.id + '" aria-label="اختر آية من سورة '
                + escape(item.nameArabic) + '">اختر آية</button></div>').join('') + '</div>');
        } else if (go.tab === 'ayahs') {
            const item = book.chapter(go.surah);
            const onPage = new Set(book.ayahsOn(here.page));
            let cells = '';
            for (let ayah = 1; ayah <= item.versesCount; ayah += 1) {
                const key = item.id + ':' + ayah;
                cells += '<button type="button" data-key="' + key + '" aria-label="الآية ' + digits(ayah) + '"'
                    + (key === here.key ? ' class="is-here"' : onPage.has(key) ? ' class="is-near"' : '') + '>' + digits(ayah) + '</button>';
            }
            parts.push('<div><p class="grid-title">سورة ' + escape(item.nameArabic) + '</p><div class="ayah-grid">' + cells + '</div></div>');
        } else if (go.tab === 'juz') {
            const current = book.juzOf(here.page);
            parts.push('<div class="juz-grid">' + book.JUZ.map((start, index) =>
                '<button type="button" data-page="' + start + '"' + (index + 1 === current ? ' class="is-here"' : '') + '><b>الجزء '
                + digits(index + 1) + '</b><span>صفحة ' + digits(start) + '</span></button>').join('') + '</div>');
        } else {
            const list = marks.list();
            parts.push(list.length
                ? '<div>' + list.map(mark => '<div class="saved"><button class="saved__open" type="button" data-key="' + mark.k + '"><b>'
                    + escape(book.name(book.sura(mark.k))) + '، الآية ' + digits(book.aya(mark.k)) + '</b><span data-text="' + mark.k + '">&nbsp;</span></button>'
                    + '<button class="icon-btn" type="button" data-drop="' + mark.k + '" aria-label="إزالة العلامة">' + icon('x', 20) + '</button></div>').join('') + '</div>'
                : '<p class="note">لا علامات بعد. اضغط أي آية ثم «علامة» لتجدها هنا.</p>');
        }
        parts.push('</div>');
        go.body.innerHTML = parts.join('');

        const wanting = go.body.querySelectorAll('[data-text]');
        if (wanting.length) {
            const text = await book.uthmani().catch(() => null);
            if (text) for (const node of wanting) node.textContent = text.ayah(node.dataset.text);
        }
    }

    async function drawResults(query, mine) {
        const here = page.here();
        const places = book.places(query, here.key);
        const html = places.map(place => {
            const [title, line] = kinds[place.kind](place);
            return '<button class="hit" type="button" ' + (place.key ? 'data-key="' + place.key : 'data-page="' + place.page)
                + '"><b>' + title + '</b><small>' + line + '</small></button>';
        });

        const letters = book.fold(query).replace(/[^\u0621-\u064Aa-z]/g, '');
        const words = /[\u0621-\u064A]/.test(letters);
        if (!words || letters.length < SEARCH_LETTERS || /\d/.test(book.latin(query))) {
            go.body.innerHTML = html.join('') || '<p class="note">' + (words
                ? 'اكتب ثلاثة أحرف على الأقل للبحث في الآيات.'
                : 'لا نتيجة. جرّب اسم سورة، أو رقم صفحة، أو ١٨:١٠.') + '</p>';
            go.body.scrollTop = 0;
            return;
        }

        /* The surahs that match are there at once, the ayahs follow. */
        go.body.innerHTML = html.join('') + '<p class="hits-count" id="hits-count">جارٍ البحث في الآيات…</p>';
        go.body.scrollTop = 0;
        let keys;
        try {
            keys = await book.searchWords(query);
            await book.uthmani();
        } catch (error) {
            if (mine === go.run) at('hits-count').textContent = 'تعذّر تحميل نص البحث. تأكد من الاتصال ثم أعد المحاولة.';
            return;
        }
        if (mine !== go.run) return;   // the reader typed on
        const head = go.body.querySelector('.hits-count');
        if (!keys.length) {
            head.outerHTML = html.length ? '' : '<p class="note">لا نتائج مطابقة في القرآن الكريم. جرّب كلمة أخرى.</p>';
            return;
        }
        head.textContent = 'في الآيات: ' + book.count(keys.length, 'نتيجة واحدة', 'نتيجتان', 'نتائج', 'نتيجة');

        let drawn = 0;
        const more = document.createElement('div');
        go.body.appendChild(more);
        const draw = async () => {
            const part = keys.slice(drawn, drawn + HITS_AT_ONCE);
            drawn += part.length;
            const rows = await Promise.all(part.map(async key => {
                const { text, marks: found } = await book.foundIn(key, query);
                let marked = '';
                let from = 0;
                for (const [start, end] of found) {
                    marked += escape(text.slice(from, start)) + '<mark>' + escape(text.slice(start, end)) + '</mark>';
                    from = end;
                }
                return '<button class="hit" type="button" data-key="' + key + '"><b>' + escape(book.name(book.sura(key))) + ' '
                    + digits(book.aya(key)) + '</b><span class="hit__text">' + marked + escape(text.slice(from)) + '</span></button>';
            }));
            if (mine !== go.run) return;
            more.insertAdjacentHTML('beforebegin', rows.join(''));
            if (drawn >= keys.length) watcher.disconnect();
            else if (more.getBoundingClientRect().top < go.body.getBoundingClientRect().bottom + 600) draw();
        };
        const watcher = new IntersectionObserver(entries => {
            if (mine !== go.run) watcher.disconnect();
            else if (entries.some(entry => entry.isIntersecting) && drawn < keys.length) draw();
        }, { root: go.body, rootMargin: '600px' });
        await draw();
        if (drawn < keys.length) watcher.observe(more);
    }

    /* ----------------------------------------------------------------------
     * Settings
     * ------------------------------------------------------------------- */

    let settings = null;

    function openSettings(part) {
        if (!settings) buildSettings();
        drawSettings();
        show(settings);
        if (part === 'reciters') settings.querySelector('.reciters button[aria-pressed="true"]').focus();
    }

    function buildSettings() {
        settings = dialog('modal--sheet', 'الإعدادات',
            '<div class="modal__head"><h2>الإعدادات</h2><button class="icon-btn" type="button" data-close aria-label="إغلاق">' + icon('x') + '</button></div>'
            + '<div class="set">'
            + '<div class="set__row"><span class="set__label">المظهر</span><div class="seg" role="group" aria-label="المظهر">'
            + '<button type="button" data-theme-to="light">فاتح</button><button type="button" data-theme-to="dark">ليلي</button></div></div>'
            + '<div class="set__row"><span class="set__label"><span>خط التفسير <i id="set-size"></i></span></span>'
            + '<button class="fill-btn" type="button" data-size="-0.1" aria-label="تصغير الخط">' + icon('minus', 18, 2) + '</button>'
            + '<button class="fill-btn" type="button" data-size="0.1" aria-label="تكبير الخط">' + icon('plus', 18, 2) + '</button></div>'
            + '<div class="set__block"><span id="set-reciters">القارئ</span><div class="reciters" role="group" aria-labelledby="set-reciters"></div></div>'
            + '<button class="set__row" type="button" role="switch" id="set-continuous"><span class="set__label">تلاوة متواصلة</span><span class="switch"></span></button>'
            + '<button class="set__row" type="button" id="set-offline" aria-expanded="false" hidden>' + icon('dl')
            + '<span class="set__label">تنزيل للعمل بلا إنترنت<small>المصحف والتفسير والتلاوات</small></span>' + icon('left', 18, 2) + '</button>'
            + '<div class="offline" id="offline-host" hidden></div>'
            + '<button class="set__row" type="button" id="set-install" hidden>' + icon('app')
            + '<span class="set__label">تثبيت التطبيق على الجهاز<small id="set-install-how" hidden></small></span>' + icon('left', 18, 2) + '</button>'
            + '</div>');

        settings.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.dataset.themeTo) {
                store.set(THEME_KEY, button.dataset.themeTo);
                setTheme(button.dataset.themeTo);
            } else if (button.dataset.size) {
                setSize(size + Number(button.dataset.size));
            } else if (button.dataset.reciter) {
                player.setReciter(button.dataset.reciter);
            } else if (button.id === 'set-continuous') {
                player.setContinuous(!player.continuous);
            } else if (button.id === 'set-offline') {
                const open = button.getAttribute('aria-expanded') !== 'true';
                button.setAttribute('aria-expanded', String(open));
                at('offline-host').hidden = !open;
                if (open) window.QuranOffline.mount(at('offline-host'));
            } else if (button.id === 'set-install') {
                install();
            }
            drawSettings();
        });
        player.recitersReady.then(drawSettings);
        window.addEventListener('quran-install', () => { if (settings.open) drawSettings(); });
    }

    function drawSettings() {
        for (const button of settings.querySelectorAll('[data-theme-to]')) {
            button.setAttribute('aria-pressed', String(button.dataset.themeTo === theme()));
        }
        at('set-size').textContent = digits(Math.round(size * 100)) + '٪';
        settings.querySelector('[data-size^="-"]').disabled = size <= SIZE_MIN;
        settings.querySelector('[data-size="0.1"]').disabled = size >= SIZE_MAX;
        const list = settings.querySelector('.reciters');
        if (list.childElementCount !== player.reciters.length) {
            list.innerHTML = player.reciters.map(item =>
                '<button type="button" data-reciter="' + escape(item.id) + '">' + escape(item.name) + '</button>').join('');
        }
        for (const button of list.children) {
            button.setAttribute('aria-pressed', String(button.dataset.reciter === player.reciterId));
        }
        at('set-continuous').setAttribute('aria-checked', String(player.continuous));
        at('set-offline').hidden = !(window.QuranOffline && window.QuranOffline.mount);
        at('set-install').hidden = !(window.QuranInstall && window.QuranInstall.possible());
    }

    /* The browser's own offer where there is one; an iPhone has none, so the
     * two taps are described. */
    async function install() {
        if (await window.QuranInstall.ask()) return;
        const how = at('set-install-how');
        how.textContent = 'اضغط زر المشاركة في المتصفح، ثم «إضافة إلى الشاشة الرئيسية».';
        how.hidden = false;
    }

    /* ----------------------------------------------------------------------
     * The bar and the tabs
     * ------------------------------------------------------------------- */

    /* The pill says where the reader is, and the other two tabs lead to the
     * same place. */
    function moved() {
        const here = page.here();
        const surah = book.sura(here.key);
        const ayah = book.aya(here.key);
        at('pill-name').textContent = book.name(surah);
        at('pill-sub').textContent = page.view === 'tafseer'
            ? 'الآية ' + digits(ayah) + ' من ' + digits(book.chapter(surah).versesCount) + ' · صفحة ' + digits(here.page)
            : (here.pages ? 'الصفحتان ' + digits(here.pages[0]) + ' و' + digits(here.pages[1]) : 'صفحة ' + digits(here.page))
                + ' · الجزء ' + digits(book.juzOf(here.page));

        const place = '?surah=' + surah + '&ayah=' + ayah;
        const links = {
            mushaf: 'index2.html' + (here.exact || page.view !== 'mushaf' ? place : '#p' + here.page),
            tafseer: 'index.html' + place,
            tasmee: 'QuranHifz/memorize.html' + (here.exact ? place : '?page=' + here.page + '&surah=' + surah)
        };
        for (const tab of document.querySelectorAll('.dock__tab')) tab.href = book.url(links[tab.dataset.tab]);
    }

    function start(handed) {
        page = handed;
        at('pill').addEventListener('click', () => openGo());
        at('settings-open').addEventListener('click', () => openSettings());

        for (const tab of document.querySelectorAll('.dock__tab')) {
            tab.addEventListener('click', event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;   // a new browser tab
                if (tab.dataset.tab === page.view) {
                    event.preventDefault();
                    if (page.again) page.again();
                    return;
                }
                moved();
                player.handOver(tab.dataset.tab !== 'tasmee');
            });
        }

        const listen = () => {
            if (player.state.key) player.toggle(player.state.key);
            else page.listen();
        };
        player.ui.dock.addEventListener('click', listen);
        player.ui.main.addEventListener('click', () => {
            if (desk.matches) listen();
            /* The strip leads back to the ayah when it is out of sight, and
             * otherwise to the reciters. */
            else if (!page.find || !page.find(player.state.key)) openSettings('reciters');
        });
        const step = direction => (player.state.key ? player.step(direction) : page.step && page.step(direction));
        player.ui.previous.addEventListener('click', () => step(-1));
        player.ui.next.addEventListener('click', () => step(1));
        moved();
    }

    window.QuranShell = {
        desk, calm, store, escape, icon, playIcons, toast, dialog, show, whileOpen,
        theme, setTheme, setSize, get size() { return size; },
        marks, copy, copyAyah, openGo, openSettings, leave, moved, start
    };
})();
