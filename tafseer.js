/**
 * The tafseer (index.html): one surah as a list to read, every ayah with the
 * tafsirs and translations the reader has ticked.
 *
 * The buttons above the list switch the usual sources, «المزيد» opens all of
 * them. Tapping an ayah opens what can be done with it: listen, see it in the
 * mushaf, recite it, bookmark it, copy it; on a wide window these buttons are
 * always there. On a phone the handle at the edge runs through a long surah;
 * a wide window shows the printed page beside the list, and each follows the
 * other.
 *
 * The page opens at ?surah=&ayah=, or where the reader left it (resume.js).
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const shell = window.QuranShell;
    const player = window.QuranPlayer;
    const library = window.QuranLibrary;
    const pages = window.QuranPages;
    const resume = window.QuranResume;
    const { desk, calm, icon, escape, marks } = shell;
    const digits = book.digits;

    const SAVE_MS = 400;        // how long the scrolling rests before the place is stored
    const LEAF_MS = 160;        // and before the printed page turns
    const PATIENCE_MS = 260;    // how long the list waits for the texts of the sources
    const NEAR = 2.5;           // screens the list glides over; beyond it jumps
    const RAIL_FROM = 8;        // a surah with fewer ayahs needs no handle
    const LONG_TEXT = 700;      // letters; a longer tafsir takes the whole width

    const at = id => document.getElementById(id);
    const list = at('ayahs');
    const filter = at('filter');
    const chips = at('chips');
    const rail = at('rail');
    const leaf = at('leaf');

    const state = {
        surah: 0,          // the surah in the list
        top: '1:1',        // the ayah at the top of the list
        key: null,         // the ayah that was picked
        nodes: [],         // the articles, ayah 1 first
        run: 0
    };

    const nodeOf = key => (key && book.sura(key) === state.surah ? state.nodes[book.aya(key) - 1] : null) || null;

    /* ----------------------------------------------------------------------
     * The texts of the sources
     * ------------------------------------------------------------------- */

    const texts = new Map();   // source id -> its Text, or null when it cannot be had

    /* Fetches what is ticked and not there yet; the list shows each text as
     * it arrives. */
    function fetchTexts() {
        return Promise.all(library.shown().filter(id => !texts.get(id)).map(id =>
            library.load(id).then(text => {
                texts.set(id, text);
                drawTexts();
            }, error => {
                console.warn('Could not load ' + id, error);
                texts.set(id, null);
                drawTexts();
                shell.toast('تعذّر تحميل «' + library.entry(id).name + '». تأكد من الاتصال ثم أعد المحاولة.');
            })));
    }

    /* The tafsirs first, then the translations, each in the order it was
     * ticked. On a wide window they stand side by side, unless one is so long
     * that it would run down a narrow column alone. */
    const order = () => library.shown('tafsir').concat(library.shown('translation'));

    function blocks(key) {
        let long = false;
        const html = order().map(id => {
            if (!texts.has(id)) return library.block(id, null);
            const text = texts.get(id) && texts.get(id).ayah(key);
            if (!text) return '';
            long = long || text.length > LONG_TEXT;
            return library.block(id, text);
        }).join('');
        return '<div class="ayah__texts' + (long ? ' ayah__texts--long' : '') + '">' + html + '</div>';
    }

    function drawTexts() {
        for (const node of state.nodes) node.lastElementChild.outerHTML = blocks(node.dataset.k);
    }

    /* ----------------------------------------------------------------------
     * The list
     * ------------------------------------------------------------------- */

    function act(name, key) {
        const place = '?surah=' + book.sura(key) + '&ayah=' + book.aya(key);
        const kinds = {
            play: () => '<button class="act" type="button" data-do="play">' + shell.playIcons(20) + '<span>استماع</span></button>',
            mushaf: () => '<a class="act" data-do="mushaf" href="index2.html' + place + '">' + icon('book', 20) + '<span>المصحف</span></a>',
            recite: () => '<a class="act" data-do="recite" href="QuranHifz/memorize.html' + place + '">' + icon('mic', 20) + '<span>تسميع</span></a>',
            mark: () => '<button class="act" type="button" data-do="mark" aria-pressed="' + marks.has(key) + '">' + icon('mark', 20)
                + '<span>' + (marks.has(key) ? 'محفوظة' : 'علامة') + '</span></button>',
            copy: () => '<button class="act" type="button" data-do="copy">' + icon('copy', 20) + '<span>نسخ</span></button>'
        };
        return kinds[name]();
    }

    function article(key, text, marked) {
        const number = digits(book.aya(key));
        const buttons = desk.matches
            ? '<div class="ayah__acts">' + ['play', 'recite', 'mark', 'copy'].map(name => act(name, key)).join('') + '</div>'
            : '<button class="ayah__play" type="button" data-do="play" aria-label="استماع للآية ' + number + '">' + shell.playIcons(22) + '</button>';
        return '<article class="ayah' + (marked.has(key) ? ' is-marked' : '') + '" data-k="' + key + '" aria-label="الآية ' + number + '">'
            + '<div class="ayah__bar"><span class="ayah__no" aria-hidden="true">' + number + '</span>' + buttons + '</div>'
            + '<p class="ayah__text" role="button" tabindex="0" aria-expanded="false">' + escape(text) + '</p>'
            + blocks(key) + '</article>';
    }

    /* The surah opens with its name and its basmala; the button recites it
     * from there. */
    function opening(id) {
        return '<header class="opening"><div class="banner__box" role="heading" aria-level="1" aria-label="سورة ' + escape(book.name(id)) + '">'
            + '<span class="surah-name" aria-hidden="true">' + String(id).padStart(3, '0') + '</span>'
            + (book.hasBasmala(id) ? '<span class="banner__basmala" aria-hidden="true">' + book.basmala(id) + '</span>' : '') + '</div>'
            + '<button class="banner__play" type="button" data-do="surah" aria-label="تلاوة سورة ' + escape(book.name(id)) + ' من أولها">'
            + shell.playIcons(22, 2) + '</button></header>';
    }

    /* The way on at the end: the next surah, and the one before. */
    function onward(id) {
        const link = (other, label, extra) => (book.chapter(other)
            ? '<a class="onward__link' + extra + '" data-do="open" data-key="' + other + ':1" href="index.html?surah=' + other + '&ayah=1">'
                + '<small>' + label + '</small><b>' + escape(book.name(other)) + '</b></a>' : '');
        return '<nav class="onward" aria-label="السور المجاورة">' + link(id + 1, 'السورة التالية', ' onward__link--next')
            + link(id - 1, 'السورة السابقة', '') + '</nav>'
            + '<p class="onward__credit">خطوط صفحات المصحف لمجمع الملك فهد بن عبد العزيز</p>';
    }

    let quran = null;

    function draw() {
        const marked = new Set(marks.list().map(mark => mark.k));
        list.innerHTML = opening(state.surah)
            + quran.sura(state.surah).map((text, index) => article(state.surah + ':' + (index + 1), text, marked)).join('')
            + onward(state.surah);
        state.nodes = [...list.querySelectorAll('.ayah')];
        paint();
    }

    /* Which ayah is open and which is recited. */
    function paint() {
        for (const node of list.querySelectorAll('.ayah.is-open')) {
            if (node.dataset.k === state.key) continue;
            node.classList.remove('is-open');
            node.querySelector('.ayah__text').setAttribute('aria-expanded', 'false');
            const row = node.querySelector('.ayah__row');
            if (row) row.remove();
        }
        const open = nodeOf(state.key);
        if (open && !open.classList.contains('is-open')) {
            open.classList.add('is-open');
            const text = open.querySelector('.ayah__text');
            text.setAttribute('aria-expanded', 'true');
            if (!desk.matches) {
                text.insertAdjacentHTML('afterend', '<div class="ayah__row">'
                    + ['play', 'mushaf', 'recite', 'mark', 'copy'].map(name => act(name, state.key)).join('') + '</div>');
            }
        }
        paintPlaying();
        paintLeaf();
    }

    function paintPlaying() {
        const { key, on, basmala } = player.state;
        const recited = nodeOf(key);
        for (const node of list.querySelectorAll('.ayah.is-recited')) if (node !== recited) node.classList.remove('is-recited');
        if (recited) recited.classList.add('is-recited');
        for (const button of list.querySelectorAll('[data-do="play"].is-playing')) {
            if (!on || !recited || !recited.contains(button)) playFace(button, false);
        }
        if (recited && on) for (const button of recited.querySelectorAll('[data-do="play"]')) playFace(button, true);
        const head = list.querySelector('[data-do="surah"]');
        if (head) head.classList.toggle('is-playing', Boolean(on && key && basmala && book.sura(key) === state.surah));
    }

    function playFace(button, playing) {
        button.classList.toggle('is-playing', playing);
        const label = button.querySelector('span');
        if (label) label.textContent = playing ? 'إيقاف' : 'استماع';
    }

    /* ----------------------------------------------------------------------
     * Where the reader is
     * ------------------------------------------------------------------- */

    /* The lower edge of the two bars: the list is read from there down. */
    const edge = () => Math.round(filter.getBoundingClientRect().bottom);

    /* What covers the foot of the window: the dock, and the player's strip. */
    const covered = () => (desk.matches ? 0 : player.state.key ? 152 : 88);

    /* The place that is kept when anything above it changes its height: the
     * texts of a source that arrive, another size, fonts, a turned phone. */
    let anchor = { key: '1:1', gap: 0 };
    let height = 0;       // of the list, when the anchor was set
    let gliding = null;   // the ayah a smooth scroll is on its way to

    function hold() {
        height = list.offsetHeight;
        const node = gliding ? null : nodeOf(anchor.key);   // a glide is put right when it lands
        if (!node) return;
        const off = node.getBoundingClientRect().top - edge() - anchor.gap;
        if (Math.abs(off) > 1) window.scrollBy({ top: off, behavior: 'instant' });
    }

    function drop(key, gap) {
        anchor = { key, gap };
        height = list.offsetHeight;
    }

    /* The last article that begins above a height of the window. */
    function nodeAt(y) {
        let low = 0;
        let high = state.nodes.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (state.nodes[middle].getBoundingClientRect().top <= y) low = middle; else high = middle - 1;
        }
        return state.nodes[low];
    }

    function track() {
        if (!state.nodes.length) return;
        if (list.offsetHeight !== height) hold();
        const line = edge();
        const node = nodeAt(line + 40);
        if (!gliding) drop(node.dataset.k, node.getBoundingClientRect().top - line);
        if (node.dataset.k !== state.top) {
            state.top = node.dataset.k;
            shell.moved();
            paintLeaf();
        }
        drawRail();
        clearTimeout(track.leaf);
        track.leaf = setTimeout(turnLeaf, LEAF_MS);
        clearTimeout(track.save);
        track.save = setTimeout(save, SAVE_MS);
    }

    function save() {
        const [surah, ayah] = book.split(here().key);
        resume.remember('index', { surah, ayah });
        const place = '?surah=' + surah + '&ayah=' + ayah;
        /* The state says that the address was written while reading: a reload
         * comes back to the ayah without opening it. */
        if (location.search !== place) history.replaceState({ read: true }, '', location.pathname + place);
    }

    new ResizeObserver(() => {
        hold();
        drawRail();
    }).observe(list);

    let waiting = false;
    window.addEventListener('scroll', () => {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(() => {
            waiting = false;
            track();
        });
    }, { passive: true });

    /* An ayah that is open and in sight is the place, else the one at the
     * top. */
    function here() {
        let key = state.top;
        const open = nodeOf(state.key);
        if (open) {
            const box = open.getBoundingClientRect();
            if (box.bottom > edge() + 20 && box.top < window.innerHeight - covered()) key = state.key;
        }
        return { key, page: book.pageOf(key), exact: true };
    }

    /* Puts an ayah at the top of the list; the first one with the name of its
     * surah above it. */
    function scrollTo(key, smooth) {
        const node = nodeOf(key);
        if (!node) return;
        const first = book.aya(key) === 1;
        const top = first ? 0 : node.getBoundingClientRect().top + window.scrollY - edge();
        const near = Math.abs(top - window.scrollY) < window.innerHeight * NEAR;
        const glide = Boolean(smooth && near && !calm.matches);
        gliding = glide && !first ? key : null;
        clearTimeout(scrollTo.timer);
        if (gliding) scrollTo.timer = setTimeout(landed, 1400);
        else drop(key, first ? node.getBoundingClientRect().top + window.scrollY - edge() : 0);
        window.scrollTo({ top, behavior: glide ? 'smooth' : 'instant' });
        if (!glide) track();
    }

    /* The end of a glide. Ayahs on the way may have grown to their real height
     * meanwhile, so the last step is exact. */
    function landed() {
        if (!gliding) return;
        const key = gliding;
        release();
        drop(key, 0);
        hold();
        track();
    }

    function release() {
        gliding = null;
        clearTimeout(scrollTo.timer);
    }

    window.addEventListener('scrollend', landed);
    for (const type of ['touchstart', 'wheel']) window.addEventListener(type, release, { passive: true });

    /* Whether an ayah can be read from its first line. */
    function inView(key) {
        const node = nodeOf(key);
        if (!node) return false;
        const box = node.getBoundingClientRect();
        return box.top >= edge() - 60 && box.top < window.innerHeight - covered() - 60
            || box.top < edge() && box.bottom > edge() + 60;
    }

    /* ----------------------------------------------------------------------
     * Going
     * ------------------------------------------------------------------- */

    /* Shows an ayah, and the surah it is in when that is another one. */
    async function show(key, how) {
        const { pick, smooth } = how || {};
        const mine = ++state.run;
        const surah = book.sura(key);
        if (surah !== state.surah) {
            const slow = setTimeout(() => {
                if (!state.nodes.length) list.innerHTML = '<p class="note">جارٍ التحميل…</p>';
            }, 200);
            try {
                quran = await book.uthmani();
                await library.ready;
            } catch (error) {
                console.warn(error);
                clearTimeout(slow);
                if (mine !== state.run) return;
                state.nodes = [];
                state.surah = 0;
                list.innerHTML = '<p class="note">تعذّر تحميل نص القرآن. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.</p>'
                    + '<button class="fill-btn note__again" type="button" data-do="open" data-key="' + key + '">أعد المحاولة</button>';
                return;
            }
            /* The list appears with the texts of its sources when they come
             * at once, as they do from the second time on. */
            await Promise.race([fetchTexts(), new Promise(resolve => { setTimeout(resolve, PATIENCE_MS); })]);
            clearTimeout(slow);
            if (mine !== state.run) return;
            state.surah = surah;
            state.key = pick ? key : null;
            state.top = key;
            draw();
            scrollTo(key, false);
        } else {
            if (pick) {
                state.key = key;
                paint();
            }
            scrollTo(key, smooth);
        }
        shell.moved();
        turnLeaf();
    }

    const go = key => show(key, { pick: true, smooth: true });

    function goPage(page) {
        const key = book.firstOn(page);
        show(key, { smooth: true, pick: desk.matches });
    }

    function step(direction) {
        const from = here().key;
        const key = direction > 0 ? book.next(from) : book.previous(from);
        if (key) go(key);
    }

    /* Opens an ayah in its place, or closes it. */
    function toggle(key) {
        state.key = state.key === key ? null : key;
        paint();
        shell.moved();
        const row = nodeOf(key).querySelector('.ayah__row');
        if (row) {   // the buttons come clear of the dock
            const over = row.getBoundingClientRect().bottom + 12 - (window.innerHeight - covered());
            if (over > 0) window.scrollBy({ top: over, behavior: calm.matches ? 'instant' : 'smooth' });
        }
    }

    list.addEventListener('click', event => {
        const button = event.target.closest('[data-do]');
        const node = event.target.closest('.ayah');
        const key = node && node.dataset.k;
        if (!button) {
            if (event.target.closest('.ayah__text') && window.getSelection().isCollapsed) toggle(key);
            return;
        }
        const plain = !(event.ctrlKey || event.metaKey || event.shiftKey);
        switch (button.dataset.do) {
            case 'play': player.toggle(key); break;
            case 'mark': marks.toggle(key); break;
            case 'copy': shell.copyAyah(key, quran.ayah(key)); break;
            case 'mushaf': if (plain) player.handOver(true); break;
            case 'recite': if (plain) player.handOver(false); break;
            case 'surah':
                if (player.state.key && player.state.basmala && book.sura(player.state.key) === state.surah) player.toggle(player.state.key);
                else player.playSurah(state.surah);
                break;
            case 'open':
                if (!plain) return;
                event.preventDefault();
                show(button.dataset.key);
                break;
            default:
        }
    });

    list.addEventListener('keydown', event => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.ayah__text')) {
            event.preventDefault();
            toggle(event.target.closest('.ayah').dataset.k);
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && state.key && !event.target.closest('dialog, input')) {
            state.key = null;
            paint();
        }
    });

    marks.watch(() => {
        const marked = new Set(marks.list().map(mark => mark.k));
        for (const node of state.nodes) {
            const on = marked.has(node.dataset.k);
            if (node.classList.contains('is-marked') === on) continue;
            node.classList.toggle('is-marked', on);
            const button = node.querySelector('[data-do="mark"]');
            if (!button) continue;
            button.setAttribute('aria-pressed', String(on));
            button.lastElementChild.textContent = on ? 'محفوظة' : 'علامة';
        }
        paintLeaf();
    });

    /* ----------------------------------------------------------------------
     * The sources above the list
     * ------------------------------------------------------------------- */

    function drawChips() {
        const focus = document.activeElement && document.activeElement.dataset.id;
        const offset = chips.scrollLeft;
        chips.innerHTML = library.chips().map(chip =>
            '<button class="chip' + (chip.latin ? ' chip--latin' : '') + (chip.on && !texts.has(chip.id) ? ' is-loading' : '')
            + '" type="button" data-id="' + escape(chip.id) + '" aria-pressed="' + chip.on + '">' + icon('check', 15, 2.6)
            + escape(chip.label) + '</button>').join('');
        chips.scrollLeft = offset;
        if (focus) for (const chip of chips.children) if (chip.dataset.id === focus) chip.focus({ preventScroll: true });
    }

    chips.addEventListener('click', event => {
        const chip = event.target.closest('.chip');
        if (chip) library.toggle(chip.dataset.id);
    });

    library.watch(() => {
        const wanted = new Set(library.shown());
        for (const id of [...texts.keys()]) if (!wanted.has(id) || !texts.get(id)) texts.delete(id);
        drawChips();
        drawTexts();
        fetchTexts().then(drawChips);
    });

    at('more').addEventListener('click', () => library.open());
    at('smaller').addEventListener('click', () => shell.setSize(shell.size - 0.1));
    at('larger').addEventListener('click', () => shell.setSize(shell.size + 0.1));

    /* ----------------------------------------------------------------------
     * The handle at the edge (phones)
     * ------------------------------------------------------------------- */

    let pull = null;   // { by: where in the handle the finger is }

    function railSpan() {
        const from = edge() + 12;
        return { from, to: Math.max(from + 60, window.innerHeight - covered() - 66) };
    }

    function drawRail() {
        const count = state.surah ? book.chapter(state.surah).versesCount : 0;
        rail.hidden = desk.matches || count < RAIL_FROM;
        if (rail.hidden) return;
        const ayah = book.aya(state.top);
        const { from, to } = railSpan();
        const y = Math.round(from + (to - from) * (ayah - 1) / (count - 1));
        rail.style.transform = 'translateY(' + y + 'px)';
        rail.y = y;
        at('rail-no').textContent = digits(ayah);
        rail.setAttribute('aria-valuemax', count);
        rail.setAttribute('aria-valuenow', ayah);
        rail.setAttribute('aria-valuetext', 'الآية ' + digits(ayah));
        const tip = at('rail-tip');
        tip.hidden = !pull;
        if (pull) {
            tip.style.transform = 'translateY(' + Math.max(edge(), Math.min(y - 8, window.innerHeight - 100)) + 'px)';
            tip.firstElementChild.textContent = 'الآية ' + digits(ayah);
            tip.lastElementChild.textContent = quran.ayah(state.top);
        }
    }

    rail.addEventListener('pointerdown', event => {
        pull = { by: event.clientY - rail.y };
        rail.setPointerCapture(event.pointerId);
        release();
        drawRail();
    });
    rail.addEventListener('pointermove', event => {
        if (!pull) return;
        const count = book.chapter(state.surah).versesCount;
        const { from, to } = railSpan();
        const share = (event.clientY - pull.by - from) / (to - from);
        const key = state.surah + ':' + (Math.round(Math.max(0, Math.min(1, share)) * (count - 1)) + 1);
        if (key !== state.top) scrollTo(key, false);
        /* The last ayahs may be too short to reach the top of the window:
         * the handle says what the finger chose. */
        if (state.top !== key) {
            state.top = key;
            shell.moved();
        }
        drawRail();
    });
    for (const type of ['pointerup', 'pointercancel']) {
        rail.addEventListener(type, () => {
            pull = null;
            drawRail();
        });
    }
    rail.addEventListener('keydown', event => {
        const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key];
        if (!by) return;
        event.preventDefault();
        const count = book.chapter(state.surah).versesCount;
        scrollTo(state.surah + ':' + Math.max(1, Math.min(count, book.aya(state.top) + by)), false);
    });

    /* ----------------------------------------------------------------------
     * The printed page beside the list (wide windows)
     * ------------------------------------------------------------------- */

    const sheet = { page: 0, drawn: null, run: 0 };

    /* As large as the window's height allows, with room for the list. */
    function fitLeaf() {
        if (!desk.matches) return;
        const width = document.documentElement.clientWidth - 48 - 18 - 420;
        pages.setSize(at('reader'), pages.sizeFor(width, window.innerHeight - at('top').offsetHeight - 32, 15));
        paintLeaf();
    }

    function turnLeaf() {
        if (desk.matches) turnTo(book.pageOf(here().key));
    }

    async function turnTo(page) {
        if (page === sheet.page) {
            paintLeaf();
            return;
        }
        sheet.page = page;
        const mine = ++sheet.run;
        let drawn = null;
        try {
            drawn = await pages.card(page, { play: true, label: (key, text) => 'الآية ' + digits(book.aya(key)) + ': ' + text });
        } catch (error) {
            console.warn('Page ' + page + ' could not be drawn', error);
            if (mine === sheet.run) sheet.page = 0;
            return;
        }
        if (mine !== sheet.run) return;
        const slot = pages.element('section', page <= 2 ? 'slot slot--short' : 'slot');
        slot.dataset.no = digits(page);
        slot.appendChild(drawn);
        for (const [by, className, label, name] of [[-1, 'turn--back', 'الصفحة السابقة', 'right'], [1, 'turn--on', 'الصفحة التالية', 'left']]) {
            if (page + by < 1 || page + by > book.PAGES) continue;
            const button = pages.element('button', 'turn ' + className);
            button.type = 'button';
            button.dataset.by = by;
            button.setAttribute('aria-label', label);
            button.innerHTML = icon(name, 20, 2);
            slot.appendChild(button);
        }
        leaf.replaceChildren(slot);
        sheet.drawn = drawn;
        paintLeaf();
    }

    function paintLeaf() {
        if (!sheet.drawn || !desk.matches) return;
        const now = here().key;
        const playing = player.state.key;
        pages.paint(sheet.drawn, key => (key === now ? 'band' : key === playing ? 'band band--soft' : ''));
        pages.ribbons(sheet.drawn, new Set(marks.list().map(mark => mark.k)));
        const surah = playing ? book.sura(playing) : 0;
        for (const button of leaf.querySelectorAll('.banner__play')) {
            button.classList.toggle('is-playing', player.state.on && Number(button.dataset.surah) === surah);
        }
    }

    pages.listen(leaf, word => go(word.k), null);
    leaf.addEventListener('click', event => {
        const turn = event.target.closest('.turn');
        const play = event.target.closest('.banner__play');
        if (turn) goPage(sheet.page + Number(turn.dataset.by));
        else if (play) {
            const surah = Number(play.dataset.surah);
            if (player.state.key && book.sura(player.state.key) === surah) player.toggle(player.state.key);
            else player.playSurah(surah);
        }
    });

    window.addEventListener('resize', () => {
        fitLeaf();
        drawRail();
    });
    desk.addEventListener('change', () => {
        if (!state.surah) return;
        const { key } = here();
        fitLeaf();
        draw();
        scrollTo(key, false);
        turnLeaf();
    });

    /* ----------------------------------------------------------------------
     * Reciting
     * ------------------------------------------------------------------- */

    let last = null;   // the ayah that was recited before this one

    player.watch((now, what) => {
        if (what === 'state') {
            paintPlaying();
            paintLeaf();
            return;
        }
        if (what !== 'track') return;
        const key = now.key;
        const before = last;
        last = key;
        const follows = key && (!before || before === key || inView(before));
        /* The buttons go along when they were open on the recited ayah. */
        if (key && state.key && state.key === before) state.key = nodeOf(key) ? key : null;
        paint();
        drawRail();
        shell.moved();
        if (!follows) return;
        if (book.sura(key) !== state.surah) show(key);
        else if (!wholly(key)) scrollTo(key, true);
    });

    /* An ayah that is seen from its first to its last line stays where it is. */
    function wholly(key) {
        const box = nodeOf(key).getBoundingClientRect();
        return box.top >= edge() - 2 && box.bottom <= window.innerHeight - covered() + 2;
    }

    /* Shows the recited ayah again; false when it is in sight already. */
    function find(key) {
        if (inView(key)) return false;
        show(key, { smooth: true });
        return true;
    }

    /* ----------------------------------------------------------------------
     * The start
     * ------------------------------------------------------------------- */

    async function start() {
        if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
        try {
            await book.ready;
        } catch (error) {
            console.warn(error);
            list.innerHTML = '<p class="note">تعذّر تحميل المصحف. تأكد من الاتصال بالإنترنت ثم أعد تحميل الصفحة.</p>';
            return;
        }

        const query = new URLSearchParams(location.search);
        const asked = Number(query.get('surah')) + ':' + Number(query.get('ayah') || 1);
        const stored = resume.read() || {};
        const kept = stored.surah + ':' + (stored.ayah || 1);
        const key = book.has(asked) ? asked : book.has(kept) ? kept : stored.page ? book.firstOn(stored.page) : '1:1';
        /* An ayah that was asked for is opened, one that is only the place
         * the reader left is not. */
        const opened = book.has(asked) && query.has('ayah') && !(history.state && history.state.read) && book.aya(asked) > 1;

        state.top = key;
        fitLeaf();
        shell.start({ view: 'tafseer', here, go, goPage, step, find, listen, again: () => scrollTo(state.surah + ':1', true) });
        library.ready.then(drawChips);
        await show(key, { pick: opened });
        drawChips();
        player.pickUp();
    }

    /* The play button with nothing chosen: from the ayah in hand. */
    const listen = () => player.play(here().key);

    start();
})();
