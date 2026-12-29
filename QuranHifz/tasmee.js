/**
 * The tasmee3 (memorize.html): a passage is recited from memory, and the
 * printed page uncovers it word by word.
 *
 *   setup   the passage is picked on the page itself, with a tap on its first
 *           ayah and a tap on its last
 *   live    its words are covered. A word opens when it has been said (ear.js
 *           listens), or by hand: its first part, then all of it. After a
 *           mistake the word waits to be said again
 *   done    how it went, with the words to go back to
 *
 * Without a microphone the reciter opens the words alone, and taps those that
 * were wrong.
 *
 * The address names the passage: ?surah=18&ayah=10&to=16. With ?page=294 it is
 * the one that was chosen last when that is on the page, else the page itself.
 */
(function () {
    'use strict';

    const Core = window.QuranMemorizeCore;
    const book = window.QuranBook;
    const shell = window.QuranShell;
    const player = window.QuranPlayer;
    const { desk, icon, escape, store } = shell;
    const { digits, sura, aya } = book;

    const STORE_KEY = 'quran-memorize';

    const MISTAKE_MS = 900;    // a word that is flagged for less was only half heard
    const STUCK_MS = 9000;     // that long at one word, with sound coming in
    const LAST_WORD_MS = 700;  // the last word is seen before the result comes up
    const NOTE_MS = 5000;

    /* In four ayahs the print joins two words of the text. The place of the
     * joined word: from there on the print counts one less. */
    const JOINED = { '2:181': 3, '8:6': 4, '13:37': 8, '37:130': 3 };

    const at = id => document.getElementById(id);
    const root = document.documentElement;
    const sheets = { setup: at('setup'), live: at('live'), done: at('done') };

    /* ----------------------------------------------------------------------
     * What is kept on the device
     * ------------------------------------------------------------------- */

    const kept = Object.assign({ settings: {} }, store.json(STORE_KEY, null));

    const settings = (stored => ({
        hideMode: stored.viewVersion === 2 && ['hidden', 'none'].includes(stored.hideMode) ? stored.hideMode : 'blur',
        feedback: stored.feedbackVersion === 2 && stored.feedback === 'direct' ? 'direct' : 'hint',
        autoScroll: stored.autoScroll !== false,
        engine: stored.engine === 'int8' ? 'int8' : 'phoneme',
        phonemeModel: stored.phonemeModel === 'v31-fp32' ? 'v31-fp32' : 'v31-int8'
    }))(kept.settings || {});

    const toRange = (a, b) => ({ surah: sura(a), from: aya(a), to: aya(b) });

    /* { surah, from, to } -> its two ends, or null */
    function toEnds(range) {
        const a = range && range.surah + ':' + range.from;
        const b = range && range.surah + ':' + range.to;
        return range && book.has(a) && book.has(b) && range.from <= range.to ? [a, b] : null;
    }

    function save() {
        kept.settings = Object.assign({}, kept.settings, settings, { feedbackVersion: 2, viewVersion: 2 });
        kept.range = toRange(state.a, state.b);
        store.set(STORE_KEY, JSON.stringify(kept));
    }

    /* ----------------------------------------------------------------------
     * State
     * ------------------------------------------------------------------- */

    const state = {
        stage: 'setup',     // 'setup' | 'live' | 'done'
        a: '1:1',           // the first and the last ayah of the passage
        b: '1:7',
        pick: 'a',          // the end that the next tap on the page sets
        mic: true,          // ear.js listens
        ear: { name: 'off' },
        note: ''            // the small line under what the reciter should do
    };

    /* What is being recited:
     *   keys      its ayahs in order (after a first round only some of them)
     *   items     its words (memorize-core.js); tracker knows which is next
     *   index     "18:10:3", the third word of the ayah -> its item
     *   places    item -> "18:10:3", its place in the print
     *   spots     the other way round: place -> items (two for a joined word)
     *   marks     item -> what happened to the word: settled, first (its first
     *             part shows), hint, err, shown, notes, since (when it was
     *             flagged as a mistake)
     */
    let passage = null;

    const view = new window.QuranPages.View({
        host: at('pages'),
        card: { bare: true, label: key => 'الآية ' + digits(aya(key)) },
        tap,
        drawn: card => {
            card.spots = new Map();
            for (const row of card.rows) {
                for (const node of row.words) if (node.word.t !== 'end') card.spots.set(node.word.k + ':' + node.word.p, node);
            }
            dress(card);
        },
        moved: turned => {
            if (!turned || !started) return;
            if (state.stage === 'setup') drawChips();
            shell.moved();
        },
        room: () => 388 + 18,
        covered: () => (desk.matches ? 0 : sheets[state.stage].offsetHeight)
    });

    let started = false;

    /* ----------------------------------------------------------------------
     * Setup: the passage
     * ------------------------------------------------------------------- */

    const within = key => book.compare(key, state.a) >= 0 && book.compare(key, state.b) <= 0;

    function between(a, b) {
        const keys = [];
        for (let key = a; key; key = book.next(key)) {
            keys.push(key);
            if (key === b) break;
        }
        return keys;
    }

    const surahEnd = id => id + ':' + book.chapter(id).versesCount;

    /* The last ayah of a page that belongs to the same surah. */
    function pageEnd(key) {
        const last = book.lastOn(book.pageOf(key));
        return sura(last) === sura(key) ? last : surahEnd(sura(key));
    }

    const span = (a, b) => (a === b ? 'الآية ' + digits(aya(a)) : 'الآيات ' + digits(aya(a)) + '–' + digits(aya(b)));
    const wordCount = number => book.count(number, 'كلمة واحدة', 'كلمتان', 'كلمات', 'كلمة');

    /* How many words an ayah has, once its text is there. */
    let text = null;
    const lengths = new Map();

    function wordsOf(key) {
        if (!lengths.has(key)) {
            const items = Core.buildItems([{ s: sura(key), a: aya(key), text: text.ayah(key) }]);
            lengths.set(key, items.filter(item => !item.meta).length);
        }
        return lengths.get(key);
    }

    function setRange(a, b, pick) {
        state.a = a;
        state.b = b;
        state.pick = pick;
        if (player.state.key) player.stop();
        save();
        /* Not at every step of an arrow that is held: Safari allows a page a
         * hundred such changes in half a minute, and throws at the next. */
        clearTimeout(setRange.timer);
        setRange.timer = setTimeout(() => {
            const { surah, from, to } = kept.range;
            history.replaceState(null, '', location.pathname + '?surah=' + surah + '&ayah=' + from + '&to=' + to);
        }, 300);
        paint();
        dressAll();
        drawSetup();
        shell.moved();
    }

    /* A tap on the page. The two ends may be tapped in any order; in another
     * surah the choice starts again. */
    function choose(key) {
        if (state.pick === 'a' || sura(key) !== sura(state.a)) setRange(key, key, 'b');
        else if (book.compare(key, state.a) < 0) setRange(key, state.b, 'a');
        else setRange(state.a, key, 'a');
    }

    /* Moves one end; the other gives way when they would cross. */
    function setEnd(side, key, pick) {
        const a = side === 'a' || book.compare(state.a, key) > 0 ? key : state.a;
        const b = side === 'b' || book.compare(state.b, key) < 0 ? key : state.b;
        setRange(a, b, pick);
        clearTimeout(setEnd.timer);
        setEnd.timer = setTimeout(() => view.reveal(key, true), 140);
    }

    const beside = (key, by) => {
        const next = by > 0 ? book.next(key) : book.previous(key);
        return next && sura(next) === sura(key) ? next : null;
    };

    function nudge(step) {
        const side = step[0];
        const key = beside(state[side], step[1] === '+' ? 1 : -1);
        if (key) setEnd(side, key, state.pick);
    }

    /* Where to scroll to, so a line is the second one that can be read. The
     * banner of a surah comes along with the line below it. */
    function headOf(row) {
        const banner = row.previousElementSibling;
        const opens = banner && banner.classList.contains('banner');
        return window.scrollY + (opens ? banner : row).getBoundingClientRect().top - at('top').offsetHeight
            - (opens ? 6 : view.size.line);
    }

    /* Brings the passage up from under the sheet: its first line comes to the
     * top, unless all of it can be seen already. */
    async function show(smooth) {
        const [first, last] = [await view.placeOf(state.a), await view.placeOf(state.b)];
        if (!first || !last) return;
        const top = window.scrollY + at('top').offsetHeight;
        const bottom = window.scrollY + window.innerHeight - view.options.covered();
        if (first.top >= top - 2 && last.bottom <= bottom + 2) return;
        if (desk.matches) view.reveal(state.a, smooth);
        else view.scroll(headOf(nodeAt(state.a + ':1').parentNode), smooth);
    }

    /* The whole passage, one ayah on or back. */
    function shift(by) {
        const a = beside(state.a, by);
        const b = beside(state.b, by);
        if (a && b) {
            setRange(a, b, 'a');
            view.reveal(by > 0 ? b : a, true);
        }
    }

    function drawSetup() {
        const { a, b, pick } = state;
        const keys = between(a, b);
        at('ask').textContent = pick === 'a' ? 'اضغط أول آية على الصفحة' : 'والآن اضغط آخر آية';
        at('chosen').textContent = book.name(sura(a)) + ' · ' + book.ayahCount(keys.length)
            + (text ? ' · ' + wordCount(keys.reduce((sum, key) => sum + wordsOf(key), 0)) : '');
        for (const side of ['a', 'b']) {
            at('number-' + side).textContent = digits(aya(state[side]));
            at('end-' + side).classList.toggle('is-picked', pick === side);
            at('end-' + side).firstElementChild.disabled = !beside(state[side], -1);
            at('end-' + side).lastElementChild.disabled = !beside(state[side], 1);
        }
        drawChips();
        press('hides', settings.hideMode);
        press('mistakes', settings.feedback);
        press('follows', settings.autoScroll ? 'yes' : 'no');
        drawPrivacy();
    }

    function press(id, value) {
        for (const button of at(id).children) button.setAttribute('aria-pressed', String(button.dataset.value === value));
    }

    /* The passages that are one tap away. */
    function drawChips() {
        const page = view.pair(view.page).includes(book.pageOf(state.a)) ? book.pageOf(state.a) : view.page;
        const keys = book.ayahsOn(page);
        const surah = keys.some(key => sura(key) === sura(state.a)) ? sura(state.a) : sura(keys[0]);
        const mine = keys.filter(key => sura(key) === surah);
        const chips = [
            ['الصفحة كلها', mine[0], mine[mine.length - 1]],
            ['السورة كلها', surah + ':1', surahEnd(surah)]
        ];
        if (chips[0][1] === chips[1][1] && chips[0][2] === chips[1][2]) chips.shift();
        const last = toEnds(kept.last);
        if (last && !(last[0] === state.a && last[1] === state.b)) {
            const where = sura(last[0]) === sura(state.a) ? '' : book.name(sura(last[0])) + ' ';
            chips.push(['آخر جلسة: ' + where + span(...last).replace(/^\S+ /, ''), ...last]);
        } else if (state.a !== state.b) {
            chips.push(['الآية ' + digits(aya(state.a)) + ' وحدها', state.a, state.a]);
        }
        at('chips').innerHTML = chips.map(([label, a, b]) =>
            '<button class="chip" type="button" data-a="' + a + '" data-b="' + b + '" aria-pressed="'
            + (a === state.a && b === state.b) + '">' + escape(label) + '</button>').join('');
    }

    function drawPrivacy() {
        const able = ear.possible();
        at('start-quiet').hidden = !able;
        at('start').lastChild.data = able ? 'ابدأ التسميع' : 'ابدأ بلا ميكروفون';
        at('privacy').textContent = !able ? 'هذا المتصفح لا يتيح الاستماع، فتكشف الكلمات باللمس.'
            : ear.stored ? 'صوتك لا يغادر جهازك.'
                : 'صوتك لا يغادر جهازك. أول مرة: ' + (ear.megabytes ? 'تنزيل ' + digits(ear.megabytes) + ' م.ب' : 'تنزيل محرك الاستماع');
    }

    at('chips').addEventListener('click', event => {
        const chip = event.target.closest('button');
        if (!chip) return;
        const { a, b } = chip.dataset;
        setRange(a, b, 'a');
        show(true);
    });

    /* The arrows of the numbers go on while they are held. */
    let holding = null;
    let held = false;
    const letGo = () => clearTimeout(holding);

    at('setup').addEventListener('pointerdown', event => {
        const button = event.target.closest('[data-step]');
        held = false;
        letGo();
        if (!button || event.button > 0) return;
        const again = () => {
            held = true;
            nudge(button.dataset.step);
            holding = setTimeout(again, 110);
        };
        holding = setTimeout(again, 420);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) at('setup').addEventListener(type, letGo);

    at('setup').addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        const { step, pick, value } = button.dataset;
        if (step) {
            if (!held) nudge(step);
            held = false;
        } else if (pick) {
            openGrid(pick);
        } else if (value) {
            set(button.parentNode.id, value);
        }
    });

    at('start').addEventListener('click', () => begin(ear.possible()));
    at('start-quiet').addEventListener('click', () => begin(false));
    at('options-open').addEventListener('click', openOptions);

    /* All ayahs of the surah, for a jump further than a few taps. */
    let grid = null;

    function openGrid(side) {
        state.pick = side;
        drawSetup();
        if (!grid) {
            grid = shell.dialog('modal--sheet drill-grid', 'اختيار الآية',
                '<div class="modal__head"><h2></h2><button class="icon-btn" type="button" data-close aria-label="إغلاق">'
                + icon('x') + '</button></div><div class="ayah-grid"></div>');
            grid.querySelector('.ayah-grid').addEventListener('click', event => {
                const button = event.target.closest('button');
                if (!button) return;
                grid.close();
                setEnd(state.pick, button.dataset.key, state.pick === 'a' ? 'b' : 'a');
            });
        }
        const surah = sura(state.a);
        grid.querySelector('h2').textContent = (side === 'a' ? 'من الآية' : 'إلى الآية') + '، سورة ' + book.name(surah);
        grid.querySelector('.ayah-grid').innerHTML = between(surah + ':1', surahEnd(surah)).map(key =>
            '<button type="button" data-key="' + key + '" aria-label="الآية ' + digits(aya(key)) + '" class="'
            + (key === state[side] ? 'is-here' : within(key) ? 'is-near' : '') + '">' + digits(aya(key)) + '</button>').join('');
        shell.show(grid);
        const here = grid.querySelector('.is-here');
        grid.scrollTop = Math.max(0, here.offsetTop - grid.clientHeight / 2);
        here.focus({ preventScroll: true });
    }

    /* ----------------------------------------------------------------------
     * Options
     * ------------------------------------------------------------------- */

    let options = null;

    function openOptions() {
        if (!options) buildOptions();
        drawOptions();
        shell.show(options);
    }

    /* The first three are in the panel itself where there is room for them. */
    function buildOptions() {
        const seg = (id, label, items) => '<div class="seg" id="' + id + '" role="group" aria-label="' + label + '">'
            + items.map(([value, name]) => '<button type="button" data-value="' + value + '">' + name + '</button>').join('') + '</div>';
        const pick = (id, label, items) => '<div class="set__block"><span id="' + id + '-name">' + label + '</span>'
            + '<div class="picks" id="' + id + '" role="group" aria-labelledby="' + id + '-name">'
            + items.map(([value, name, about]) => '<button type="button" data-value="' + value + '"><b>' + name + '</b><small>' + about
                + '</small></button>').join('') + '</div></div>';
        options = shell.dialog('modal--sheet drill-options', 'خيارات التسميع',
            '<div class="modal__head"><h2>خيارات التسميع</h2><button class="icon-btn" type="button" data-close aria-label="إغلاق">'
            + icon('x') + '</button></div><div class="set">'
            + '<div class="set__row set__row--words"><span class="set__label">الكلمات</span>'
            + seg('set-hides', 'شكل الكلمات قبل نطقها', [['blur', 'ضباب'], ['hidden', 'مخفية'], ['none', 'ظاهرة']]) + '</div>'
            + '<div class="set__row set__row--mistakes"><span class="set__label">عند الخطأ</span>'
            + seg('set-mistakes', 'عند الخطأ', [['hint', 'أظهر أولها'], ['direct', 'نبّهني فقط']]) + '</div>'
            + '<button class="set__row set__row--follows" type="button" role="switch" id="set-follows">'
            + '<span class="set__label">الصفحة تتبع تلاوتك</span><span class="switch"></span></button>'
            + pick('set-engine', 'كيف أستمع إليك', [
                ['phoneme', 'حرفًا حرفًا', 'تنكشف الكلمة وأنت تنطقها، مع تنبيه إلى الحركات والمدود'],
                ['int8', 'كلمة كلمة', 'تنكشف الكلمات بعد كل وقفة، بلا تنبيه إلى النطق']])
            + pick('set-model', 'دقة الاستماع', [
                ['v31-int8', 'عادية', 'تنزيل ' + digits(72) + ' م.ب، وهي الأسرع'],
                ['v31-fp32', 'أعلى', 'تنزيل ' + digits(263) + ' م.ب، وتحتاج جهازًا قويًا']])
            + '<p class="drill-options__note">يعمل الاستماع على جهازك وحده. التنبيه الآلي قد يخطئ، ولا يغني عن معلّم متقن.'
            + ' النموذج الصوتي من Quran-Lab برخصة غير ربحية (NPL-1.2).</p></div>');
        options.addEventListener('click', event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.id === 'set-follows') set('follows', settings.autoScroll ? 'no' : 'yes');
            else if (button.dataset.value) set(button.parentNode.id.replace('set-', ''), button.dataset.value);
        });
    }

    function drawOptions() {
        press('set-hides', settings.hideMode);
        press('set-mistakes', settings.feedback);
        at('set-follows').setAttribute('aria-checked', String(settings.autoScroll));
        press('set-engine', settings.engine);
        press('set-model', settings.phonemeModel);
        at('set-model').parentNode.hidden = settings.engine !== 'phoneme';
    }

    function set(name, value) {
        if (name === 'hides') settings.hideMode = value;
        else if (name === 'mistakes') settings.feedback = value;
        else if (name === 'follows') settings.autoScroll = value === 'yes';
        else if (name === 'engine') settings.engine = value;
        else if (name === 'model') settings.phonemeModel = value;
        save();
        if (name === 'engine' || name === 'model') ear.choose(settings.engine, settings.phonemeModel).then(drawPrivacy);
        drawSetup();
        if (options) drawOptions();
    }

    /* ----------------------------------------------------------------------
     * How the words look
     * ------------------------------------------------------------------- */

    const HIDDEN = { blur: 'fog', hidden: 'bar', none: 'ahead' };

    const verdict = mark => (mark.shown ? 'shown' : mark.err ? 'err' : mark.hint ? 'hint' : 'ok');
    const GRAVEST = ['shown', 'err', 'hint'];

    /* '' is a word as the print has it. */
    function lookOf(word) {
        if (state.stage === 'setup') return within(word.k) ? '' : 'out';
        const spot = passage.spots.get(word.k + ':' + word.p);
        if (!spot || word.t === 'end') return passage.has.has(word.k) ? '' : 'out';
        const marks = spot.map(i => passage.marks[i]);
        if (marks.every(mark => mark.settled)) {
            const verdicts = marks.map(verdict);
            return GRAVEST.find(name => verdicts.includes(name)) || '';
        }
        if (state.stage === 'done') return '';
        return settings.hideMode !== 'none' && marks.some(mark => mark.first) ? 'first' : HIDDEN[settings.hideMode];
    }

    function dressWord(node, now) {
        const look = lookOf(node.word);
        if ((node.dataset.look || '') !== look) {
            if (look) node.dataset.look = look; else delete node.dataset.look;
        }
        node.classList.toggle('is-now', node.word.t !== 'end' && node.word.k + ':' + node.word.p === now);
    }

    /* The place of the word that is next. */
    const nowAt = () => (state.stage === 'live' ? passage.places[passage.tracker.cursor] || null : null);

    function dress(card) {
        const now = nowAt();
        for (const row of card.rows) for (const node of row.words) dressWord(node, now);
        for (const banner of card.querySelectorAll('.banner')) {
            const opens = banner.nextElementSibling.words[0].word.k;
            banner.classList.toggle('is-out', !(state.stage === 'setup' ? within(opens) : passage.has.has(opens)));
        }
    }

    function dressAll() {
        for (const card of view.drawn.values()) dress(card);
    }

    function nodeAt(place) {
        const card = place && view.drawn.get(book.pageOf(place.slice(0, place.lastIndexOf(':'))));
        return card ? card.spots.get(place) : null;
    }

    function refresh(i) {
        const node = nodeAt(passage.places[i]);
        if (node) dressWord(node, nowAt());
    }

    /* The bands: the passage while it is picked, the ayah that is recited. */
    function paint() {
        const playing = player.state.key;
        view.paint(key => {
            if (key === playing) return 'band';
            if (state.stage !== 'setup' || !within(key)) return '';
            return !playing && (key === state.a || key === state.b) ? 'band' : 'band band--soft';
        });
    }

    /* ----------------------------------------------------------------------
     * The three stages
     * ------------------------------------------------------------------- */

    let unwatch = null;

    function setStage(name) {
        state.stage = name;
        root.dataset.stage = name;
        for (const id of Object.keys(sheets)) sheets[id].hidden = id !== name;
        at('lead').hidden = name === 'setup';
        if (unwatch) unwatch();
        unwatch = name === 'live' ? shell.whileOpen(finish) : name === 'done' ? shell.whileOpen(quit) : null;
        keepAwake(name === 'live');
        makeRoom();
        unpoint();
        paint();
        dressAll();
    }

    /* Room below the last page, so its last lines come clear of the sheet. */
    function makeRoom() {
        document.body.style.paddingBottom = desk.matches ? '' : sheets[state.stage].offsetHeight + 'px';
    }

    const sizes = new ResizeObserver(makeRoom);
    for (const id of Object.keys(sheets)) sizes.observe(sheets[id]);

    /* The screen stays on while a passage is recited. */
    let lamp = null;
    let awake = false;

    async function keepAwake(on) {
        awake = on;
        if (!on) {
            if (lamp) lamp.release();
            lamp = null;
            return;
        }
        if (lamp || !navigator.wakeLock) return;
        try {
            const got = await navigator.wakeLock.request('screen');
            got.addEventListener('release', () => { if (lamp === got) lamp = null; });
            if (awake && !lamp) lamp = got; else got.release();
        } catch (error) {
            /* a low battery: the screen follows the device's own rule */
        }
    }

    /* ----------------------------------------------------------------------
     * Reciting
     * ------------------------------------------------------------------- */

    async function begin(mic, chosen) {
        player.stop();
        try {
            text = text || await book.uthmani();
        } catch (error) {
            shell.toast('تعذّر تحميل نص الآيات. تأكد من الاتصال ثم أعد المحاولة.');
            return;
        }
        const keys = chosen || between(state.a, state.b);
        const items = Core.buildItems(keys.map(key => ({ s: sura(key), a: aya(key), text: text.ayah(key) })));
        passage = {
            keys, items,
            has: new Set(keys),
            tracker: Core.createTracker(items),
            index: new Map(), places: [], spots: new Map(),
            marks: items.map(() => ({})),
            words: 0, said: 0, over: false
        };
        items.forEach((item, i) => {
            if (item.meta) return;
            const key = item.s + ':' + item.a;
            const place = key + ':' + (JOINED[key] < item.wbw ? item.wbw - 1 : item.wbw);
            passage.words += 1;
            passage.index.set(key + ':' + item.wbw, i);
            passage.places[i] = place;
            passage.spots.set(place, (passage.spots.get(place) || []).concat(i));
        });
        if (!chosen) {
            kept.last = toRange(state.a, state.b);
            save();
        }
        state.mic = mic;
        state.ear = { name: 'off' };
        state.note = '';
        setStage('live');
        drawLead();
        at('main').focus({ preventScroll: true });
        goOn();
    }

    /* Starts, and goes on after the result. */
    function goOn() {
        passage.moved = performance.now();
        caret = nowAt();
        drawLive();
        follow(true);
        if (state.mic) ear.start();
    }

    /* What memorize-core.js decided about the words. */
    function apply(ops) {
        const { tracker, marks } = passage;
        for (const op of ops) {
            switch (op.op) {
                case 'ok':
                case 'fixed':
                case 'soft':
                case 'manual':
                    settle(op.i);
                    break;
                case 'sub':
                case 'miss':
                    mistake(op.i);
                    break;
                case 'lowconf':   // something else was said
                case 'hold':      // the words after this one were said
                    mistake(tracker.cursor);
                    break;
                case 'ending':
                    note(op.i, ['سُمعت «' + op.heard + '»، فراجع آخرها']);
                    break;
                case 'pronounce':
                    note(op.i, ['سُمعت بحركات أخرى']);
                    break;
                case 'reset':     // the reciter went back
                    for (let i = op.from; i < marks.length; i += 1) {
                        if (marks[i].settled) passage.said -= 1;
                        marks[i] = {};
                        refresh(i);
                    }
                    break;
                case 'cursor':
                case 'relocate':
                    move();
                    break;
                case 'complete':
                    over();
                    break;
            }
        }
        drawLead();
        drawLive();
    }

    function settle(i) {
        const mark = passage.marks[i];
        if (!mark.settled) passage.said += 1;
        mark.settled = true;
        if (mark.since && performance.now() - mark.since >= MISTAKE_MS) mark.err = true;
        mark.since = 0;
        refresh(i);
    }

    function mistake(i) {
        const mark = passage.marks[i];
        if (!mark || mark.settled || passage.items[i].meta) return;
        if (!mark.since) mark.since = performance.now();
        if (settings.feedback === 'hint') mark.first = true;
        refresh(i);
        drawLive();
    }

    function note(i, notes) {
        passage.marks[i].notes = notes;
    }

    /* The caret is at another word. */
    let caret = null;

    function move() {
        const node = nodeAt(caret);
        caret = nowAt();
        if (node) dressWord(node, caret);
        const next = nodeAt(caret);
        if (next) dressWord(next, caret);
        passage.moved = performance.now();
        state.note = '';
        /* The page goes along by whole lines, never within one. */
        if (settings.autoScroll && (!node || !next || node.parentNode !== next.parentNode)) follow();
    }

    /* Keeps the line of the word that is next in sight. It moves up to the
     * top when it comes near the edge, or when that is asked for. */
    async function follow(up) {
        const place = nowAt();
        if (!place) return;
        const page = book.pageOf(place.slice(0, place.lastIndexOf(':')));
        const smooth = Math.abs(page - view.page) <= 1;
        if (!view.drawn.has(page)) {
            view.goToPage(page, smooth);
            await view.open(page);
            if (place !== nowAt()) return;
        }
        const node = nodeAt(place);
        if (!node) return;
        if (desk.matches && view.size.fits) {
            if (!view.pair(view.page).includes(page)) view.goToPage(page, smooth);
            return;
        }
        const area = node.parentNode.getBoundingClientRect();
        const line = view.size.line;
        const top = at('top').offsetHeight;
        const bottom = window.innerHeight - (desk.matches ? 0 : sheets.live.offsetHeight);
        if (!up && area.top >= top - 2 && area.bottom <= bottom - line) return;
        view.scroll(headOf(node.parentNode), smooth);
    }

    function over() {
        passage.over = true;
        ear.stop();
        if (!state.mic) return;    // the last words can still be marked as wrong
        const mine = passage;
        setTimeout(() => {
            if (passage === mine && state.stage === 'live') finish();
        }, LAST_WORD_MS);
    }

    /* -------------------------------------------------------------- by hand */

    /* Only the first part of the word that is next. */
    function hint(list) {
        for (const i of list) {
            passage.marks[i].first = true;
            passage.marks[i].hint = true;
            refresh(i);
        }
        drawLive();
    }

    /* Opens words without hearing them. With a microphone that is a word the
     * reciter did not know; without one it is how they check themselves. */
    function uncover(list) {
        const { tracker, marks } = passage;
        for (const i of list) {
            if (state.mic) marks[i].shown = true;
            apply(tracker.manualReveal(i));
        }
        apply(tracker.settleWords([]).ops);
    }

    /* The items under the caret: two where the print joins two words. */
    const current = () => (passage.spots.get(nowAt()) || []).filter(i => !passage.marks[i].settled);

    /* What is left of the ayah under the caret. */
    function restOfAyah() {
        const { items, marks, tracker } = passage;
        const { s, a } = items[tracker.cursor];
        return items.map((item, i) => i).filter(i => i >= tracker.cursor && !items[i].meta
            && !marks[i].settled && items[i].s === s && items[i].a === a);
    }

    function tap(word) {
        if (state.stage === 'setup') {
            choose(word.k);
            return;
        }
        if (word.t === 'end' || state.stage === 'done') {
            if (word.t !== 'end') sound(word.k, word.p);
            return;
        }
        const spot = passage.spots.get(word.k + ':' + word.p);
        if (!spot) return;
        const { marks } = passage;
        const covered = spot.filter(i => !marks[i].settled);
        if (covered.length && settings.hideMode !== 'none') {
            if (marks[covered[0]].first) uncover(covered); else hint(covered);
        } else if (state.mic || covered.length) {
            sound(word.k, word.p);
        } else {
            /* Without a microphone only the reciter knows what was wrong. */
            const wrong = !marks[spot[0]].err;
            for (const i of spot) {
                marks[i].err = wrong;
                refresh(i);
            }
        }
    }

    /* The sound of a word. The microphone would take it for the reciter. */
    let sounding = 0;

    async function sound(key, place) {
        const mine = ++sounding;
        const listening = ear.on;
        if (listening) ear.stop();
        await player.word(key, place);
        if (listening && mine === sounding && state.stage === 'live' && !passage.over && state.ear.name === 'off') ear.start();
    }

    /* -------------------------------------------------------------- the ear */

    let noteTimer = null;

    function tell(remark) {
        if (state.stage !== 'live') return;
        state.note = remark;
        clearTimeout(noteTimer);
        noteTimer = setTimeout(() => {
            state.note = '';
            drawLive();
        }, Math.max(NOTE_MS, remark.length * 90));
        drawLive();
    }

    const ear = window.QuranEar.create({
        passage: () => (state.stage === 'live' && !passage.over ? passage : null),
        apply, mistake, note, tell,
        stage(name, info) {
            state.ear = Object.assign({ name }, info);
            /* No microphone to be had: the words can still be opened by hand. */
            if (info.denied) state.mic = false;
            if (state.stage === 'live') drawLive();
        },
        level: value => at('meter').style.setProperty('--level', value.toFixed(2)),
        heard() {
            const mark = passage.marks[passage.tracker.cursor];
            if (!mark || mark.since || mark.asked || performance.now() - passage.moved < STUCK_MS) return;
            mark.asked = true;
            tell('لم أتبيّن الكلمة. أعدها بوضوح، أو اكشف أولها.');
        }
    });

    /* A recitation from the loudspeaker is not the reciter's. */
    player.watch(async (now, what) => {
        if (now.on && ear.on) ear.stop();
        if (what !== 'track' || !started) return;
        paint();
        if (now.key) view.reveal(now.key, true);
        else shell.moved();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (ear.on) ear.stop();
        } else if (awake) {
            keepAwake(true);
        }
    });

    /* ------------------------------------------------------------ controls */

    const DOING = ['asking', 'loading', 'listening'];

    function onMain() {
        if (state.mic) {
            if (DOING.includes(state.ear.name)) ear.stop();
            else {
                player.stop();
                ear.start();
            }
        } else if (passage.over) {
            finish();
        } else {
            uncover(current());
        }
    }

    at('main').addEventListener('click', onMain);
    at('uncover').addEventListener('click', () => {
        if (passage.over) return;
        uncover(state.mic ? current() : restOfAyah());
    });
    at('hint').addEventListener('click', () => hint(current()));
    at('lead-end').addEventListener('click', () => finish());
    at('live-end').addEventListener('click', () => finish());
    at('lead-close').addEventListener('click', () => quit());

    function drawLead() {
        const { keys, words, said } = passage;
        const together = keys.length === between(keys[0], keys[keys.length - 1]).length;
        at('lead-name').textContent = book.name(sura(keys[0])) + '، '
            + (together ? span(keys[0], keys[keys.length - 1]) : book.ayahCount(keys.length));
        at('lead-count').textContent = digits(said) + ' من ' + digits(words);
        at('lead-bar').style.width = (100 * said / words).toFixed(1) + '%';
    }

    function drawLive() {
        const { marks, tracker, said } = passage;
        const over = passage.over;
        const { name, share } = state.ear;
        const doing = state.mic && DOING.includes(name);
        const listening = doing && name === 'listening';
        const mark = marks[tracker.cursor] || {};
        const wrong = listening && !over && Boolean(mark.since);

        let say = 'أسمعك، ابدأ التلاوة';
        let more = state.note;
        if (over) {
            say = 'أتممتها';
            if (!state.mic) more = 'اضغط الكلمات التي أخطأت فيها، ثم اعرض النتيجة.';
        } else if (!state.mic) {
            say = 'اضغط الكلمة: أولها ثم كلها';
            more = state.ear.text || (said ? 'أخطأت في كلمة؟ اضغطها لتبقى للمراجعة.' : 'اتل من حفظك، ثم اكشف ما تلوت.');
        } else if (name === 'asking') {
            say = 'اسمح باستخدام الميكروفون';
        } else if (name === 'loading') {
            say = share < 1 ? 'يُنزَّل محرك الاستماع ' + digits(Math.floor(share * 100)) + '٪' : 'يُجهَّز محرك الاستماع';
            if (share !== undefined) more = 'مرة واحدة فقط. وحتى ينتهي، اضغط الكلمة لتكشفها.';
        } else if (name === 'failed') {
            say = 'توقف الاستماع';
            more = state.ear.text;
        } else if (wrong) {
            say = settings.feedback === 'hint' && settings.hideMode !== 'none' ? 'أعد هذه الكلمة، أولها ظاهر لك' : 'أعد هذه الكلمة';
        } else if (!listening) {
            say = 'متوقف مؤقتًا';
        } else if (said) {
            say = 'أسمعك، تابع';
        }
        /* A percentage is not worth reading out every time it moves. */
        at('say').setAttribute('aria-live', share < 1 ? 'off' : 'polite');
        write('say', say);
        write('say-more', more);

        root.classList.toggle('is-wrong', wrong);
        at('meter').hidden = !listening || wrong;

        const [face, label] = !state.mic ? (over ? ['check', 'النتيجة'] : ['eye', 'الكلمة التالية'])
            : doing ? ['pause', 'إيقاف مؤقت']
                : ['mic', name === 'failed' ? 'أعد المحاولة' : 'استئناف'];
        wear('main-disc', face, 34, 2.2);
        write('main-label', label);
        at('main').classList.toggle('is-listening', listening);
        const [glyph, about] = !state.mic ? ['rest', 'بقية الآية']
            : settings.hideMode === 'none' ? ['left', 'تجاوز الكلمة'] : ['eye', 'اكشف الكلمة'];
        wear('uncover-face', glyph, 27);
        write('uncover-label', about);
        at('uncover').disabled = over;
        at('hint').disabled = over || Boolean(mark.first) || settings.hideMode === 'none';
    }

    /* Leaves a text alone that has not changed, so it is not read out again. */
    function write(id, value) {
        if (at(id).textContent !== value) at(id).textContent = value;
    }

    function wear(id, face, size, stroke) {
        if (at(id).dataset.face === face) return;
        at(id).innerHTML = icon(face, size, stroke);
        at(id).dataset.face = face;
    }

    /* ----------------------------------------------------------------------
     * How it went
     * ------------------------------------------------------------------- */

    function finish() {
        if (state.stage !== 'live') return;
        ear.stop();
        if (!passage.said) {
            quit();
            return;
        }
        drawLead();
        drawResult();
        setStage('done');
        sheets.done.focus({ preventScroll: true });
        view.reveal(passage.keys[0], true);
    }

    /* Back to the choice of a passage. */
    function leave() {
        ear.stop();
        root.classList.remove('is-wrong');
        setStage('setup');
    }

    function quit() {
        leave();
        drawSetup();
        shell.moved();
        show(true);
    }

    const REASONS = { err: 'أعدتها بعد خطأ', shown: 'كشفتها', hint: 'بتلميح', ok: 'راجع نطقها' };

    /* The words to go back to: one row for each printed word. */
    function toReview() {
        const rows = [];
        for (const [place, spot] of passage.spots) {
            const marks = spot.map(i => passage.marks[i]).filter(mark => mark.settled);
            if (!marks.length) continue;
            const verdicts = marks.map(verdict);
            const how = GRAVEST.find(name => verdicts.includes(name)) || 'ok';
            const notes = marks.flatMap(mark => mark.notes || []);
            if (how !== 'ok' || notes.length) rows.push({ place, how, notes });
        }
        return rows;
    }

    function drawResult() {
        const { marks, tracker, keys, items, said } = passage;
        const settled = marks.filter(mark => mark.settled);
        const count = name => settled.filter(mark => verdict(mark) === name).length;
        const ok = count('ok');
        const hinted = count('hint');
        const wrong = count('err') + count('shown');
        const rows = toReview();
        const failed = [...new Set(rows.filter(row => row.how !== 'ok').map(row => row.place.slice(0, row.place.lastIndexOf(':'))))];
        const whole = tracker.done;
        const reached = items.reduce((last, item, i) => (marks[i].settled ? i : last), 0);

        const head = !whole ? 'وصلت إلى الآية ' + digits(items[reached].a)
            : !failed.length ? 'أتممتها كلها من حفظك'
                : 'أتممت ' + at('lead-name').textContent.split('، ')[1];
        const share = (name, number) => (number ? '<i class="is-' + name + '" style="flex:' + number + '"></i>' : '');
        const tally = (name, number, label) => (number ? '<span><b class="is-' + name + '">' + digits(number) + '</b> ' + label + '</span>' : '');

        const from = book.next(state.b);
        const next = from && [from, pageEnd(from)];
        const button = (name, className, label, face) => '<button class="' + className + '" type="button" data-do="' + name + '">'
            + (face ? icon(face, 21, 2) : '') + label + '</button>';
        const onward = next ? 'التالي: ' + (sura(from) === sura(state.b) ? '' : book.name(sura(from)) + '، ') + span(...next) : '';

        sheets.done.innerHTML = '<div class="result__head"><h2>' + escape(head) + '</h2><span>' + wordCount(said) + '</span></div>'
            + '<div class="result__bar" aria-hidden="true">' + share('ok', ok) + share('hint', hinted) + share('err', wrong) + '</div>'
            + '<div class="result__tally">' + tally('ok', ok, state.mic ? 'من حفظك' : 'بلا تلميح')
            + tally('hint', hinted, 'بتلميح') + tally('err', wrong, 'للمراجعة') + '</div>'
            + '<div class="result__list" id="result-list">' + (rows.length ? '' : '<p>لا كلمات للمراجعة. ما شاء الله.</p>') + '</div>'
            + '<div class="result__acts">'
            + (!whole ? button('more', 'main-btn', 'أكمل من حيث وقفت', state.mic ? 'mic' : 'eye')
                : failed.length ? button('again', 'main-btn', 'أعد الآيات التي تعثرت فيها', 'redo')
                    : next ? button('next', 'main-btn', onward, 'left') : '')
            + '<div>' + (!whole ? button('over', 'fill-btn', 'ابدأ من جديد') : failed.length && next ? button('next', 'fill-btn', onward) : '')
            + button('quit', 'fill-btn', 'إنهاء') + '</div></div>';
        sheets.done.onclick = event => {
            const pressed = event.target.closest('button');
            if (!pressed) return;
            const { do: what, place, sound: of } = pressed.dataset;
            if (what === 'more') {
                setStage('live');
                goOn();
            } else if (what === 'again') {
                begin(state.mic, failed);
            } else if (what === 'over') {
                begin(state.mic, keys);
            } else if (what === 'next') {
                leave();
                setRange(...next, 'a');
                show(true);
            } else if (what === 'quit') {
                quit();
            } else if (place) {
                point(place);
            } else if (of) {
                const [s, a, p] = of.split(':');
                sound(s + ':' + a, p);
            }
        };
        if (rows.length) fillReview(rows);
    }

    async function fillReview(rows) {
        const host = at('result-list');
        const mine = passage;
        const list = await Promise.all(rows.map(async row => {
            const cut = row.place.lastIndexOf(':');
            const key = row.place.slice(0, cut);
            const { font, words } = await book.words(key);
            const word = words.find(item => item.p === Number(row.place.slice(cut + 1)));
            const where = 'الآية ' + digits(aya(key));
            return '<div class="slip slip--' + row.how + '"><button class="slip__open" type="button" data-place="' + row.place + '">'
                + '<span class="slip__word" role="img" aria-label="' + escape(word.x) + '" style="font-family:\'' + font + '\'">' + word.g + '</span>'
                + '<span class="slip__why"><b>' + (state.mic || row.how !== 'err' ? REASONS[row.how] : 'أخطأت فيها') + '</b><small>'
                + escape([where].concat(row.notes).join('، ')) + '</small></span></button>'
                + '<button class="icon-btn" type="button" data-sound="' + row.place + '" aria-label="سماع الكلمة">' + icon('sound') + '</button></div>';
        })).catch(error => {
            console.warn(error);
            return ['<p>تعذّر تحميل الكلمات. تأكد من الاتصال.</p>'];
        });
        if (passage !== mine || !host.isConnected) return;
        host.innerHTML = list.join('')
            + (rows.some(row => row.notes.length) ? '<p class="result__caution">ملاحظات النطق آلية وقد تخطئ، ولا تغني عن معلّم متقن.</p>' : '');
    }

    function unpoint() {
        for (const word of document.querySelectorAll('.word.is-open')) word.classList.remove('is-open');
    }

    /* Shows a word of the list on its page. */
    async function point(place) {
        unpoint();
        const key = place.slice(0, place.lastIndexOf(':'));
        await view.open(book.pageOf(key));
        const node = nodeAt(place);
        node.classList.add('is-open');
        const area = node.parentNode.getBoundingClientRect();
        view.reveal(key, true, { top: area.top + window.scrollY, bottom: area.bottom + window.scrollY });
    }

    /* ----------------------------------------------------------------------
     * The bar, the keyboard, and the start
     * ------------------------------------------------------------------- */

    function here() {
        const pages = view.pair(view.page);
        const seen = key => pages.includes(book.pageOf(key));
        const live = state.stage === 'live' && nowAt();
        const key = [live && live.slice(0, live.lastIndexOf(':')), state.a, state.b].find(item => item && seen(item));
        return {
            key: key || view.ayahAtTop(),
            page: key ? book.pageOf(key) : view.page,
            pages: pages.length > 1 ? pages : null,
            exact: Boolean(key)
        };
    }

    /* From the go-to screen: an ayah opens a passage to the end of its page,
     * a page is one itself. */
    function go(key) {
        if (state.stage !== 'setup') leave();
        setRange(key, pageEnd(key), 'b');
        view.goToPage(book.pageOf(key), true).then(() => show(true), () => { });
    }

    /* The play button recites the passage; in the middle of reciting, the
     * ayah the reciter is at. */
    function listen() {
        const live = nowAt();
        const a = live ? live.slice(0, live.lastIndexOf(':')) : state.a;
        const b = live ? a : state.b;
        player.play(a, { until: b, basmala: aya(a) === 1 && book.hasBasmala(sura(a)) });
    }

    document.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.target.closest('button, a, input, dialog')) return;
        if (event.key === 'ArrowLeft') view.turn(1);
        else if (event.key === 'ArrowRight') view.turn(-1);
        else if (event.key === ' ' && state.stage === 'live') onMain();
        else return;
        event.preventDefault();
    });

    desk.addEventListener('change', () => {
        makeRoom();
        if (state.stage === 'live') follow(true);
    });

    /* The passage the page opens with, and the end that a tap sets first. */
    function opening() {
        const query = new URLSearchParams(location.search);
        const number = name => Number(book.latin(query.get(name) || ''));
        const stored = toEnds(kept.range);
        const asked = number('surah') + ':' + (number('ayah') || 1);
        const page = number('page');

        if (page >= 1 && page <= book.PAGES) {
            const keys = book.ayahsOn(page);
            if (stored && keys.some(key => book.compare(key, stored[0]) >= 0 && book.compare(key, stored[1]) <= 0)) return [...stored, 'a'];
            const surah = keys.some(key => sura(key) === number('surah')) ? number('surah') : sura(keys[0]);
            const mine = keys.filter(key => sura(key) === surah);
            return [mine[0], mine[mine.length - 1], 'a'];
        }
        if (book.has(asked)) {
            const to = number('surah') + ':' + number('to');
            return book.has(to) && book.compare(to, asked) >= 0 ? [asked, to, 'a'] : [asked, pageEnd(asked), 'b'];
        }
        if (stored) return [...stored, 'a'];
        const place = window.QuranResume.read() || {};
        const left = place.surah + ':' + place.ayah;
        return book.has(left) ? [left, pageEnd(left), 'b'] : ['1:1', '1:7', 'a'];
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

        const [a, b, pick] = opening();
        Object.assign(state, { a, b, pick });
        view.page = book.pageOf(a);
        view.fit();
        view.snap(false);
        view.scroll(view.topOf(view.page));
        started = true;
        shell.start({
            view: 'tasmee', here, go, step: shift, listen,
            goPage: page => {
                if (state.stage !== 'setup') leave();
                const mine = book.ayahsOn(page).filter((key, index, keys) => sura(key) === sura(keys[0]));
                setRange(mine[0], mine[mine.length - 1], 'a');
                view.goToPage(page, true);
            },
            again: () => (state.stage === 'live' ? follow(true) : show(true))
        });
        setStage('setup');
        setRange(a, b, pick);

        ear.choose(settings.engine, settings.phonemeModel).then(() => {
            drawPrivacy();
            /* A recogniser that is on the device is made ready ahead of the
             * first word. */
            setTimeout(() => ear.warm(), 1200);
        });
        book.uthmani().then(loaded => {
            text = loaded;
            drawSetup();
        }, () => { });
        view.open(view.page).then(() => show(), () => { });
    }

    /* For the console and the checks: what a recogniser would have heard. */
    window.QuranMemorize = {
        _feed: words => ear.write(words),
        _phon: units => ear.align(units),
        _phonAudio: samples => {
            for (let from = 0; from < samples.length; from += 4096) ear.listen(samples.slice(from, from + 4096));
        },
        _phonEnd: () => ear.hush(),
        _phonLoad: () => ear.load(),
        _phonState: () => ear.state(),
        _items: () => (passage ? passage.items : []),
        _state: () => ({
            stage: state.stage, range: toRange(state.a, state.b), mic: state.mic, ear: state.ear, settings,
            cursor: passage ? passage.tracker.cursor : 0, done: Boolean(passage && passage.tracker.done),
            marks: passage ? passage.marks : []
        })
    };

    start();
})();
