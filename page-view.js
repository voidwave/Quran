/**
 * The printed Mushaf: all 604 pages, drawn the way the print sets them.
 *
 *   glyphs   every word is one glyph of its page's own font (p<page>.woff2),
 *            so a word is a single shape in its exact printed form
 *   lines    the words of a printed line are spread over the whole width, so
 *            the text breaks where the printed page breaks. All pages share
 *            one glyph size, like the print: a full line is EMS glyphs wide,
 *            so the width of the window gives the size directly
 *   text     the real words stay beside the glyphs: copying, searching in the
 *            page and screen readers get Arabic, never glyph codes
 *
 * QuranPages.View stacks the pages in one long column (two facing pages in a
 * row where the window is wide enough) and draws only those near the reader.
 * QuranPages.card draws one page anywhere else, as the tafseer does beside its
 * list. The mushaf and the tasmee3 decide what is marked, hidden or tapped.
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const shell = window.QuranShell;
    const { desk, calm, icon } = shell;
    const digits = book.digits;

    /* A full printed line, in glyph sizes. */
    const EMS = 17;

    /* Four lines of the page data hold a word more than the others and are set
     * a little smaller to fit: page -> line -> its width in glyph sizes. */
    const LONG_LINES = { 27: { 14: 17.42 }, 177: { 11: 17.06 }, 400: { 5: 17.5 }, 443: { 12: 18.17 } };

    /* The lines the print sets in the middle instead of spreading them: the
     * first two pages, and the short last lines of some surahs. */
    const CENTRED_PAGES = [1, 2];
    const CENTRED_LINES = {
        255: [2], 528: [9], 534: [6], 545: [6], 586: [1], 593: [2], 594: [5],
        600: [10], 602: [5, 15], 603: [10, 15], 604: [4, 9, 14, 15]
    };

    /* The pitch of the lines, in glyph sizes. The print has 1.743; the app
     * gives the lines more air. */
    const PITCH = 2.004;
    const PITCH_TIGHT = 1.9;    // as far as it closes to fit a page on a screen
    const PITCH_WIDE = 2.15;
    const LINES = 15;

    const PHONE = { side: 14, top: 8, smallest: 28 };
    const DESK = { side: 28, top: 26, foot: 46, gap: 16, smallest: 22, pair: 20.5 };

    const HOLD_MS = 420;
    const HOLD_SLOP = 10;

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    /* ----------------------------------------------------------------------
     * One page
     * ------------------------------------------------------------------- */

    /* options.label(key, text) names an ayah for screen readers, and
     * options.play adds the button that recites a surah to its banner. */
    function buildCard(data, fontReady, options) {
        const card = element('div', fontReady ? 'card' : 'card card--plain');
        card.style.setProperty('--glyphs', fontReady ? '"' + data.font + '"' : 'var(--uthmani)');
        card.setAttribute('translate', 'no');
        card.rows = [];

        const verses = new Map(data.verses.map(verse => [verse.k, verse.text]));
        const centred = CENTRED_PAGES.includes(data.page) ? null : CENTRED_LINES[data.page] || [];
        for (const line of data.lines) {
            const first = line.words[0];
            if (first.p === 1 && book.aya(first.k) === 1) card.appendChild(banner(book.sura(first.k), options));

            const row = element('div', 'line' + (!centred || centred.includes(line.line) ? ' line--center' : ''));
            const long = LONG_LINES[data.page] && LONG_LINES[data.page][line.line];
            if (long) row.style.fontSize = 'calc(var(--fs) * ' + (EMS / long * 0.995).toFixed(4) + ')';
            row.words = line.words.map(word => {
                const node = element('span', word.t === 'end' ? 'word word--end' : 'word', fontReady ? word.g : word.x);
                node.word = word;
                /* One stop per ayah for the keyboard and for screen readers,
                 * at its first word; the other words are for the eye. */
                if (word.p === 1 && word.t !== 'end') {
                    node.tabIndex = 0;
                    node.setAttribute('role', 'button');
                    node.setAttribute('aria-label', options.label(word.k, verses.get(word.k) || ''));
                } else {
                    node.setAttribute('aria-hidden', 'true');
                }
                row.appendChild(node);
                return node;
            });
            card.rows.push(row);
            card.appendChild(row);
        }

        /* For the browser's own search in the page. */
        if (!options.bare) {
            const text = element('div', 'sr', data.verses.map(verse => verse.text).join(' '));
            text.setAttribute('aria-hidden', 'true');
            card.appendChild(text);
        }
        card.data = data;
        return card;
    }

    /* A surah opens with its decorated name and, below it, the basmala. */
    function banner(id, options) {
        const node = element('div', 'banner');
        const box = element('div', 'banner__box');
        box.setAttribute('role', 'heading');
        box.setAttribute('aria-level', '2');
        box.setAttribute('aria-label', 'سورة ' + book.name(id));
        const name = element('span', 'surah-name', String(id).padStart(3, '0'));
        name.setAttribute('aria-hidden', 'true');
        box.appendChild(name);
        if (book.hasBasmala(id)) {
            const line = element('span', 'banner__basmala', book.basmala(id));
            line.setAttribute('aria-hidden', 'true');
            box.appendChild(line);
        }
        node.appendChild(box);
        if (options.play) {
            const play = element('button', 'banner__play');
            play.type = 'button';
            play.dataset.surah = id;
            play.setAttribute('aria-label', 'تلاوة سورة ' + book.name(id) + ' من أولها');
            play.innerHTML = shell.playIcons(20, 2.2);
            node.appendChild(play);
        }
        return node;
    }


    /* The file and the font of a page, then its drawing. */
    async function card(page, options) {
        const data = await book.page(page);
        const fontReady = await book.font(data.font, data.fontFile);
        if (!fontReady) shell.toast('تعذّر تحميل خط الصفحة، فتظهر بالخط العثماني العادي.');
        return buildCard(data, fontReady, options);
    }

    /* Puts a band behind every ayah for which `style(key)` names one. A band
     * runs from the first word of the ayah on a line to its last, and shares
     * the gap to its neighbours with them. */
    function paint(drawn, style) {
        for (const row of drawn.rows) {
            for (const old of row.querySelectorAll('.band')) old.remove();
            const words = row.words;
            let start = 0;
            while (start < words.length) {
                const key = words[start].word.k;
                let end = start;
                while (end + 1 < words.length && words[end + 1].word.k === key) end += 1;
                const className = style(key);
                if (className) {
                    const first = words[start];
                    const last = words[end];
                    let right = first.offsetLeft + first.offsetWidth;
                    let left = last.offsetLeft;
                    right += start > 0 ? (words[start - 1].offsetLeft - right) / 2 : 5;
                    left -= end + 1 < words.length ? (left - words[end + 1].offsetLeft - words[end + 1].offsetWidth) / 2 : 5;
                    const band = element('span', className);
                    band.style.left = left.toFixed(1) + 'px';
                    band.style.width = (right - left).toFixed(1) + 'px';
                    row.prepend(band);
                }
                start = end + 1;
            }
        }
    }

    /* A ribbon in the margin of the line a bookmarked ayah begins on. */
    function ribbons(drawn, marked) {
        for (const old of drawn.querySelectorAll('.ribbon')) old.remove();
        for (const row of drawn.rows) {
            const word = row.words.find(node => node.word.p === 1 && node.word.t !== 'end' && marked.has(node.word.k));
            if (!word) continue;
            row.insertAdjacentHTML('beforeend', '<svg class="ribbon" role="img" aria-label="علامة محفوظة" viewBox="0 0 10 15"'
                + ' fill="currentColor"><path d="M0 0h10v15l-5-4-5 4z"></path></svg>');
        }
    }

    /* The nodes of an ayah on a drawn page. */
    function nodesOf(drawn, key) {
        const nodes = [];
        for (const row of drawn.rows) for (const node of row.words) if (node.word.k === key) nodes.push(node);
        return nodes;
    }

    /* A tap on an ayah, a press and hold on a word. Selecting text with the
     * mouse, scrolling and dragging are none of the two. */
    function listen(host, onTap, onHold) {
        let timer = null;
        let held = false;
        let x = 0;
        let y = 0;
        const cancel = () => {
            clearTimeout(timer);
            timer = null;
        };
        host.addEventListener('pointerdown', event => {
            held = false;
            cancel();
            const node = event.target.closest('.word');
            if (event.button > 0 || !node || !onHold) return;
            x = event.clientX;
            y = event.clientY;
            timer = setTimeout(() => {
                timer = null;
                if (!node.isConnected || node.word.t === 'end') return;
                const selection = window.getSelection();
                /* A mouse that is selecting words is not holding one. */
                if (event.pointerType === 'mouse' && !selection.isCollapsed) return;
                selection.removeAllRanges();
                held = true;
                onHold(node.word, node);
            }, HOLD_MS);
        });
        host.addEventListener('pointermove', event => {
            if (timer && Math.hypot(event.clientX - x, event.clientY - y) > HOLD_SLOP) cancel();
        });
        for (const type of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(type, cancel);
        /* The phone's own menu for a long press would cover the word. */
        host.addEventListener('contextmenu', event => {
            if (event.target.closest('.word') && (event.pointerType === 'touch' || held)) event.preventDefault();
        });
        host.addEventListener('click', event => {
            if (held) {
                held = false;
                return;
            }
            const node = event.target.closest('.word');
            if (node && window.getSelection().isCollapsed) onTap(node.word, node);
        });
        host.addEventListener('keydown', event => {
            const node = event.target.closest('.word');
            if (node && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                onTap(node.word, node);
            }
        });
    }

    /* Copying a selection hands over the real words, never the glyph codes. */
    document.addEventListener('copy', event => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        const words = [...document.querySelectorAll('.word')]
            .filter(node => range.intersectsNode(node) && node.word.t !== 'end')
            .map(node => node.word.x);
        if (!words.length) return;
        event.clipboardData.setData('text/plain', words.join(' '));
        event.preventDefault();
        shell.toast(words.length > 8 ? 'نُسخت ' + book.count(words.length, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة')
            : 'نُسخ: ' + words.join(' '));
    });

    /* The decorated names stay invisible until their font is there; without
     * it they would be plain numbers. */
    document.fonts.load('20px surahnames', '018').then(faces => {
        if (faces.length) document.documentElement.classList.add('names-ready');
    }, () => { });

    /* The height of the window with the browser's own bars in view: the size
     * of a page must not change each time they slide away. */
    const probe = element('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const windowHeight = () => probe.offsetHeight || window.innerHeight;
    const windowWidth = () => document.documentElement.clientWidth;
    const barHeight = () => document.getElementById('top').offsetHeight;

    /* The size of a page that has to fit a room on a wide window: as large as
     * its width and height allow, but never smaller than can be read. */
    function sizeFor(width, height, smallest) {
        const byWidth = (width - DESK.side * 2) / EMS;
        const tall = (height - DESK.top - DESK.foot) / LINES;
        const glyph = Math.min(byWidth, Math.max(tall / PITCH_TIGHT, smallest));
        const line = Math.min(glyph * PITCH_WIDE, Math.max(tall, glyph * PITCH_TIGHT));
        return {
            glyph, line, top: DESK.top, foot: DESK.foot, row: glyph * EMS,
            sheet: Math.floor(glyph * EMS + DESK.side * 2), rib: 11
        };
    }

    /* Hands a size to the stylesheet. */
    function setSize(node, size) {
        const px = { '--fs': size.glyph, '--lh': size.line, '--row': size.row, '--rib': size.rib,
            '--pad-top': size.top, '--pad-foot': size.foot, '--sheet-w': size.sheet };
        for (const name of Object.keys(px)) node.style.setProperty(name, Number(px[name].toFixed(3)) + 'px');
    }

    /* ----------------------------------------------------------------------
     * All pages
     * ------------------------------------------------------------------- */

    /**
     * options:
     *   host            the element the pages are stacked in
     *   card            what buildCard takes
     *   tap, hold       (word, node) => …
     *   drawn(card)     a page was drawn: hide, mark, …
     *   moved()         another page, or another line, is at the top
     *   room()          the width kept free beside the pages on wide windows
     *   covered()       how much of the window's lower edge is covered now
     */
    class View {
        constructor(options) {
            this.options = options;
            this.host = options.host;
            this.drawn = new Map();      // page -> its card
            this.loading = new Map();    // page -> promise of its card
            this.offsets = [];
            this.heights = [];
            this.page = 1;
            this.size = {};
            this.lastY = 0;
            this.lastTime = 0;
            this.settle = null;

            const fragment = document.createDocumentFragment();
            for (let page = 1; page <= book.PAGES; page += 1) {
                const slot = element('section', page <= 2 ? 'slot slot--short' : 'slot');
                slot.id = 'page-' + page;
                slot.dataset.no = digits(page);
                slot.setAttribute('aria-label', 'صفحة ' + digits(page));
                fragment.appendChild(slot);
            }
            this.host.appendChild(fragment);
            this.slots = [...this.host.children];

            listen(this.host, options.tap, options.hold);
            this.host.addEventListener('click', event => {
                const turn = event.target.closest('.turn');
                if (turn) this.turn(turn.classList.contains('turn--on') ? 1 : -1);
            });

            let waiting = false;
            window.addEventListener('scroll', () => {
                if (waiting) return;
                waiting = true;
                requestAnimationFrame(() => {
                    waiting = false;
                    this.update();
                });
            }, { passive: true });
            window.addEventListener('resize', () => this.fit());
            desk.addEventListener('change', () => this.fit());
        }

        /* ------------------------------------------------------------ size */

        measure() {
            const width = windowWidth();
            const height = windowHeight();
            const bar = barHeight();
            if (desk.matches) {
                const room = width - 48 - this.options.room();
                const tall = height - bar - DESK.gap * 2;
                const cols = (room / 2 - DESK.side * 2) / EMS >= DESK.pair ? 2 : 1;
                const size = sizeFor(room / cols, tall, DESK.smallest);
                return Object.assign(size, {
                    cols, least: 0, fits: size.top + LINES * size.line + size.foot <= tall + DESK.gap + 1
                });
            }
            /* The dock floats over the foot of the page, so the last line
             * stops above it. */
            const dock = document.querySelector('.dock');
            if (dock.offsetHeight) this.foot = Math.max(84, height - dock.offsetTop + 8);
            const foot = this.foot || 84;
            const free = height - bar - PHONE.top - foot;
            const byWidth = (width - PHONE.side * 2) / EMS;
            const glyph = width < 600 ? byWidth
                : Math.min(byWidth, Math.max(free / LINES / PITCH, PHONE.smallest));
            let line = glyph * PITCH;
            if (line * LINES > free && free / LINES >= glyph * PITCH_TIGHT) line = free / LINES;
            const page = PHONE.top + LINES * line + foot;
            return {
                cols: 1, glyph, line, top: PHONE.top, foot, row: glyph * EMS,
                sheet: width, least: height - bar, rib: 9, fits: page <= height - bar + 1
            };
        }

        /* Sizes every page from the window; the reader stays on the line they
         * are at. */
        fit() {
            const size = this.measure();
            const same = Object.keys(size).every(name => size[name] === this.size[name]);
            if (same && this.offsets.length) return;
            const index = this.page - 1;
            const share = this.offsets.length
                ? (window.scrollY + barHeight() - this.offsets[index]) / this.heights[index] : 0;
            this.size = size;

            setSize(document.documentElement, size);
            document.documentElement.style.setProperty('--cols', size.cols);
            this.host.classList.toggle('pages--two', size.cols === 2);

            for (let page = 1; page <= book.PAGES; page += 1) {
                const height = size.top + Math.max(book.slotsOf(page), page <= 2 && desk.matches ? LINES : 0) * size.line + size.foot;
                this.slots[page - 1].style.height = Math.max(Math.ceil(height), size.least) + 'px';
            }
            this.offsets = this.slots.map(slot => slot.offsetTop + this.host.offsetTop);
            this.heights = this.slots.map(slot => slot.offsetHeight);
            this.snap();
            if (share || this.page > 1) {
                window.scrollTo({ top: this.offsets[index] + share * this.heights[index] - barHeight(), behavior: 'instant' });
            }
            for (const drawn of this.drawn.values()) this.repaint(drawn);
            this.update();
        }

        /* Pages that fit the screen settle on it one by one, except while
         * something covers part of it or leads the scrolling. */
        snap(on) {
            if (on !== undefined) this.snapping = on;
            document.documentElement.classList.toggle('snap', this.snapping !== false && this.size.fits);
        }

        /* -------------------------------------------------------- position */

        /* The page that holds a height of the document (the right one of two
         * facing pages). */
        pageAt(y) {
            let low = 0;
            let high = this.offsets.length - 1;
            while (low < high) {
                const middle = (low + high + 1) >> 1;
                if (this.offsets[middle] <= y) low = middle; else high = middle - 1;
            }
            return this.size.cols === 2 ? low - (low % 2) + 1 : low + 1;
        }

        topOf(page) {
            return Math.max(0, this.offsets[page - 1] - barHeight() - (desk.matches ? DESK.gap : 0));
        }

        /* The pages in view: one, or the two that face each other. */
        pair(page) {
            if (this.size.cols !== 2) return [page];
            const odd = page - (page % 2 ? 0 : 1);
            return [odd, odd + 1];
        }

        update() {
            const y = window.scrollY;
            const now = performance.now();
            const speed = Math.abs(y - this.lastY) / Math.max(1, now - this.lastTime);
            this.lastY = y;
            this.lastTime = now;

            const height = window.innerHeight;
            const page = this.pageAt(y + barHeight() + (height - barHeight()) * 0.3);
            if (!this.pair(page).includes(this.page)) {
                this.page = page;
                this.options.moved(true);
            } else {
                this.options.moved(false);
            }

            /* Pages the reader flies over are not worth a font download: they
             * are drawn once the scrolling slows down. */
            clearTimeout(this.settle);
            if (speed < 4) this.fill(); else this.settle = setTimeout(() => this.fill(), 90);
        }

        /* Draws the pages in view and one screen around them, the nearest
         * first, and drops those far away. */
        fill() {
            const height = window.innerHeight;
            const from = window.scrollY - height;
            const to = window.scrollY + height * 2.2;
            const middle = window.scrollY + height / 2;
            const near = [];
            for (let page = Math.max(1, this.pageAt(from)); page <= book.PAGES && this.offsets[page - 1] < to; page += 1) near.push(page);
            const away = page => Math.abs(this.offsets[page - 1] + this.heights[page - 1] / 2 - middle);
            near.sort((a, b) => away(a) - away(b));

            for (const [page, drawn] of this.drawn) {
                if (away(page) > height * 4 + this.heights[page - 1]) {
                    drawn.remove();
                    this.drawn.delete(page);
                }
            }
            for (const page of near) {
                if (this.drawn.has(page) || this.loading.has(page)) continue;
                /* Those in view do not wait for the ones that are not. */
                const seen = away(page) < height / 2 + this.heights[page - 1] / 2;
                if (!seen && this.loading.size >= 2) break;
                this.open(page).catch(() => { });
            }
        }

        /* Draws a page, wherever the reader is. */
        open(page) {
            if (this.drawn.has(page)) return Promise.resolve(this.drawn.get(page));
            if (this.loading.has(page)) return this.loading.get(page);
            const work = card(page, this.options.card).then(drawn => {
                this.loading.delete(page);
                const slot = this.slots[page - 1];
                slot.appendChild(drawn);
                this.turns(slot, page);
                this.drawn.set(page, drawn);
                this.options.drawn(drawn, page);
                this.repaint(drawn);
                requestAnimationFrame(() => this.fill());
                return drawn;
            }, error => {
                this.loading.delete(page);
                console.warn('Page ' + page + ' could not be drawn', error);
                if (this.pair(this.page).includes(page)) {
                    shell.toast('تعذّر تحميل الصفحة ' + digits(page) + '. تأكد من الاتصال ثم أعد المحاولة.');
                }
                throw error;
            });
            this.loading.set(page, work);
            return work;
        }

        /* The arrows at the foot of a page, for the mouse. */
        turns(slot, page) {
            if (slot.querySelector('.turn')) return;
            const button = (className, label, name) => {
                const node = element('button', 'turn ' + className);
                node.type = 'button';
                node.setAttribute('aria-label', label);
                node.innerHTML = icon(name, 20, 2);
                slot.appendChild(node);
            };
            if (page > 1) button('turn--back', 'الصفحة السابقة', 'right');
            if (page < book.PAGES) button('turn--on', 'الصفحة التالية', 'left');
        }

        /* ----------------------------------------------------------- marks */

        /* style(key) names the band of an ayah, marked is a Set of keys with
         * a ribbon. Both hold for the pages that are drawn later too. */
        paint(style, marked) {
            this.style = style;
            this.marked = marked;
            for (const drawn of this.drawn.values()) this.repaint(drawn);
        }

        repaint(drawn) {
            if (this.style) paint(drawn, this.style);
            if (this.marked) ribbons(drawn, this.marked);
        }

        /* ------------------------------------------------------------ going */

        scroll(top, smooth) {
            window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: smooth && !calm.matches ? 'smooth' : 'instant' });
        }

        goToPage(page, smooth) {
            const target = Math.min(book.PAGES, Math.max(1, page));
            /* A long way is not worth flying over. */
            const near = Math.abs(target - this.page) <= 3;
            this.scroll(this.topOf(target), smooth && near);
            if (!(smooth && near)) this.update();
            return this.open(target);
        }

        turn(direction) {
            this.goToPage(this.pair(this.page)[0] + direction * this.size.cols, true);
        }

        /* Where the lines of an ayah are in the document. */
        async placeOf(key) {
            const drawn = await this.open(book.pageOf(key));
            const nodes = nodesOf(drawn, key);
            if (!nodes.length) return null;
            const first = nodes[0].parentNode.getBoundingClientRect();
            const last = nodes[nodes.length - 1].parentNode.getBoundingClientRect();
            return { top: first.top + window.scrollY, bottom: last.bottom + window.scrollY };
        }

        /* Whether an ayah can be read right now, with nothing over it. */
        async inView(key) {
            if (!this.drawn.has(book.pageOf(key))) return false;
            const at = await this.placeOf(key);
            if (!at) return false;
            const top = window.scrollY + barHeight();
            const bottom = window.scrollY + window.innerHeight - this.options.covered();
            return at.top >= top - 2 && Math.min(at.bottom, at.top + this.size.line * 3) <= bottom + 2;
        }

        /* Brings an ayah to where nothing covers it, moving as little as
         * possible: not at all when it is already there, to the head of its
         * page when that shows it, and by whole lines otherwise. */
        async reveal(key, smooth, place) {
            const page = book.pageOf(key);
            if (!this.drawn.has(page) && !this.pair(page).includes(this.page)) {
                /* Not on screen: go to its page first, so it is drawn there. */
                this.scroll(this.topOf(page), smooth && Math.abs(page - this.page) <= 2);
            }
            const at = place || await this.placeOf(key);
            if (!at) return;
            const bar = barHeight();
            const free = window.innerHeight - bar - this.options.covered();
            const line = this.size.line;
            const top = window.scrollY + bar;
            if (at.top >= top - 2 && at.bottom <= top + free + 2) return;

            const head = this.topOf(page) + bar;
            let target = head;
            if (at.bottom - head > free - 4) target = head + Math.ceil((at.bottom - free + 8 - head) / line) * line;
            if (target > at.top - this.size.top) target = at.top - this.size.top;
            this.scroll(target - bar, smooth);
        }

        /* The ayah on the topmost line that can be read. */
        ayahAtTop() {
            const edge = barHeight() + 6;
            for (const page of this.pair(this.pageAt(window.scrollY + barHeight() + 8))) {
                const drawn = this.drawn.get(page);
                if (!drawn) continue;
                for (const row of drawn.rows) {
                    if (row.getBoundingClientRect().top >= edge - this.size.line * 0.4) return row.words[0].word.k;
                }
            }
            return book.firstOn(this.page);
        }
    }

    window.QuranPages = { View, card, paint, ribbons, nodesOf, listen, element, sizeFor, setSize };
})();
