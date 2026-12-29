/**
 * The Quran as the pages of the app need it (shared by the three pages).
 *
 *   places    surahs, pages and juz, and the way from an ayah to its printed
 *             page and back (QuranText/MushafPages/index.json, verse-pages.json)
 *   texts     any text file of the app, one surah at a time. The files are
 *             fetched whole but only the surah that is asked for is parsed, so
 *             a tafsir of 2.7 MB opens in the time its one surah takes
 *   search    a surah, a page, an ayah or words, from one field
 *
 * An ayah is named "18:10" everywhere (its key). All of it only reads: the
 * files are shown exactly as they are stored.
 */
(function () {
    'use strict';

    /* Every path starts at this script, so a page in a subfolder
     * (QuranHifz/memorize.html) reads the same files. */
    const ROOT = new URL('.', document.currentScript.src).href;
    const url = path => new URL(path, ROOT).href;

    const PAGE_DIR = 'QuranText/MushafPages/';
    const UTHMANI = 'QuranText/Quran/quran-uthmani.xml';
    const CLEAN = 'QuranText/Quran/quran-simple-clean.xml';

    const PAGES = 604;

    /* The printed page every juz starts on. */
    const JUZ = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282,
        302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];

    const ARABIC = '٠١٢٣٤٥٦٧٨٩';
    const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

    /* 18 -> ١٨ */
    const digits = value => String(value).replace(/[0-9]/g, digit => ARABIC[digit]);

    /* What an Arabic or a Persian keyboard types -> 18 */
    const latin = value => String(value).replace(/[٠-٩۰-۹]/g, digit =>
        ARABIC.includes(digit) ? ARABIC.indexOf(digit) : PERSIAN.indexOf(digit));

    async function getJson(path) {
        const response = await fetch(url(path));
        if (!response.ok) throw new Error('HTTP ' + response.status + ' ' + path);
        return response.json();
    }

    /* ----------------------------------------------------------------------
     * Places
     * ------------------------------------------------------------------- */

    let chapters = [];       // [{ id, nameArabic, nameSimple, versesCount, firstPage }]
    let pageSlots = [];      // page number -> how many printed lines it holds
    let lastOf = [];         // page number -> [surah, ayah] of its last ayah

    const ready = Promise.all([
        getJson(PAGE_DIR + 'index.json'),
        getJson(PAGE_DIR + 'verse-pages.json')
    ]).then(([manifest, verses]) => {
        chapters = manifest.chapters;
        for (const page of manifest.pages) pageSlots[page.page] = page.slots;
        for (const [page, key] of verses.pages) lastOf[page] = split(key);
    });
    /* The pages report a failure themselves; this only keeps it from being
     * logged a second time as unhandled. */
    ready.catch(() => { });

    const split = key => key.split(':').map(Number);
    const sura = key => Number(key.slice(0, key.indexOf(':')));
    const aya = key => Number(key.slice(key.indexOf(':') + 1));
    const chapter = id => chapters[id - 1] || null;
    const name = id => (chapter(id) ? chapter(id).nameArabic : '');
    const has = key => {
        const [s, a] = split(key);
        return Boolean(chapter(s)) && a >= 1 && a <= chapter(s).versesCount;
    };

    const before = (a, b) => a[0] - b[0] || a[1] - b[1];
    const compare = (a, b) => before(split(a), split(b));

    /* The printed page of an ayah: the first page whose last ayah is at or
     * after it. */
    function pageOf(key) {
        const at = split(key);
        let low = 1;
        let high = PAGES;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (before(lastOf[middle], at) >= 0) high = middle; else low = middle + 1;
        }
        return low;
    }

    function next(key) {
        const [s, a] = split(key);
        if (a < chapter(s).versesCount) return s + ':' + (a + 1);
        return s < chapters.length ? (s + 1) + ':1' : null;
    }

    function previous(key) {
        const [s, a] = split(key);
        if (a > 1) return s + ':' + (a - 1);
        return s > 1 ? (s - 1) + ':' + chapter(s - 1).versesCount : null;
    }

    const lastOn = page => lastOf[page].join(':');
    const firstOn = page => (page > 1 ? next(lastOn(page - 1)) : '1:1');

    /* The ayahs printed on a page, in order. */
    function ayahsOn(page) {
        const keys = [];
        const end = lastOn(page);
        for (let key = firstOn(page); key; key = next(key)) {
            keys.push(key);
            if (key === end) break;
        }
        return keys;
    }

    const juzOf = page => JUZ.filter(start => start <= page).length;
    const slotsOf = page => pageSlots[page] || 15;

    /* A surah opens with its basmala; in surah 1 it is the first ayah itself
     * and surah 9 has none. */
    const hasBasmala = id => id !== 1 && id !== 9;

    /* Exactly as quran-uthmani.xml has it (tools/check-app.mjs compares the
     * two). Where the surah before ends in the letter ba it has a shadda. */
    const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
    const BASMALA_JOINED = 'بِّسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
    const basmala = id => (id === 95 || id === 97 ? BASMALA_JOINED : BASMALA);

    /* "٣ آيات": the noun follows the number. */
    function count(number, one, two, few, many) {
        if (number === 1) return one;
        if (number === 2) return two;
        const rest = number % 100;
        return digits(number) + ' ' + (rest >= 3 && rest <= 10 ? few : many);
    }

    const ayahCount = number => count(number, 'آية واحدة', 'آيتان', 'آيات', 'آية');

    const randomFrom = list => list[Math.floor(Math.random() * list.length)];

    /* Every ayah is as likely as any other. */
    function randomAyah() {
        let left = Math.floor(Math.random() * chapters.reduce((sum, item) => sum + item.versesCount, 0));
        for (const item of chapters) {
            if (left < item.versesCount) return item.id + ':' + (left + 1);
            left -= item.versesCount;
        }
        return '1:1';
    }

    const randomSurah = () => randomFrom(chapters).id + ':1';

    /* ----------------------------------------------------------------------
     * Texts
     * ------------------------------------------------------------------- */

    /* One text file. The ayahs of a surah are read out of it when they are
     * first asked for, by the browser's own XML parser. */
    class Text {
        constructor(xml) {
            this.xml = xml;
            this.starts = [];
            const pattern = /<sura\s+index="(\d+)"/g;
            for (let match = pattern.exec(xml); match; match = pattern.exec(xml)) {
                this.starts[Number(match[1])] = match.index;
            }
            if (this.starts.length < 115) throw new Error('not a complete text file');
            this.suras = new Map();
        }

        /* The ayahs of a surah, in order: [text of ayah 1, text of ayah 2, …] */
        sura(id) {
            if (!this.suras.has(id)) {
                const end = this.xml.indexOf('</sura>', this.starts[id]) + 7;
                const part = new DOMParser().parseFromString(
                    this.xml.slice(this.starts[id], end), 'application/xml');
                if (part.querySelector('parsererror')) throw new Error('unreadable surah ' + id);
                this.suras.set(id, [...part.documentElement.children].map(
                    ayah => ayah.getAttribute('text') || ''));
            }
            return this.suras.get(id);
        }

        ayah(key) {
            const [s, a] = split(key);
            return this.sura(s)[a - 1] || '';
        }
    }

    const texts = new Map();   // path -> promise of its Text

    function text(path) {
        if (!texts.has(path)) {
            const work = fetch(url(path)).then(response => {
                if (!response.ok) throw new Error('HTTP ' + response.status + ' ' + path);
                return response.text();
            }).then(xml => new Text(xml));
            texts.set(path, work);
            work.catch(() => texts.delete(path));   // a later try may succeed
        }
        return texts.get(path);
    }

    const forget = path => texts.delete(path);
    const uthmani = () => text(UTHMANI);
    const clean = () => text(CLEAN);

    /* The words, glyphs and meanings of one printed page. */
    const pageFiles = new Map();
    const PAGES_KEPT = 24;

    function page(number) {
        if (pageFiles.has(number)) {
            const kept = pageFiles.get(number);
            pageFiles.delete(number);
            pageFiles.set(number, kept);
            return kept;
        }
        const work = getJson(PAGE_DIR + 'p' + number + '.json');
        pageFiles.set(number, work);
        work.catch(() => pageFiles.delete(number));
        while (pageFiles.size > PAGES_KEPT) pageFiles.delete(pageFiles.keys().next().value);
        return work;
    }

    /* The glyph font of a page; resolves to false when it cannot be had. */
    const fonts = new Map();

    function font(family, path) {
        if (!fonts.has(family)) {
            const face = new FontFace(family, 'url("' + url(path) + '")', { display: 'block' });
            const work = face.load().then(() => {
                document.fonts.add(face);
                return true;
            }, error => {
                console.warn('Font failed to load:', path, error);
                fonts.delete(family);
                return false;
            });
            fonts.set(family, work);
        }
        return fonts.get(family);
    }

    /* The words of one ayah, as the printed page has them. */
    async function words(key) {
        const data = await page(pageOf(key));
        const list = [];
        for (const line of data.lines) {
            for (const word of line.words) {
                if (word.k === key && word.t !== 'end') list.push(word);
            }
        }
        await font(data.font, data.fontFile);
        return { font: data.font, words: list };
    }

    /* ----------------------------------------------------------------------
     * Search
     * ------------------------------------------------------------------- */

    /* Letters that are written in more than one way are searched as one, so
     * «الاعلي» finds «الأعلى» and «المومنون» finds «المؤمنون». This only
     * prepares what is compared; what is shown never changes. */
    const fold = value => value.toLowerCase()
        .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/[ىئی]/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ة/g, 'ه')
        .replace(/ک/g, 'ك')
        .replace(/\s+/g, ' ');

    let folded = null;   // [{ key, plain }] of the whole Quran, built once

    /* Every ayah that holds the words, in the order of the Quran. */
    async function searchWords(query) {
        const wanted = fold(query).trim();
        const source = await clean();
        if (!folded) {
            folded = [];
            for (const item of chapters) {
                source.sura(item.id).forEach((ayah, index) => {
                    folded.push({ key: item.id + ':' + (index + 1), plain: fold(ayah) });
                });
            }
        }
        return folded.filter(ayah => ayah.plain.includes(wanted)).map(ayah => ayah.key);
    }

    const LETTER = /[\u0621-\u064A\u0671]/;
    /* These are written apart in the search text and joined in the Uthmani
     * text: "يا أيها" is one word there. */
    const JOINED = /^و?(يا|ها)$/;

    /* Which words of the Uthmani text the query was found in, as positions in
     * the string: [[start, end], …]. Empty when the two texts do not line up
     * word by word (two ayahs in the Quran), and the ayah is then shown
     * without a mark. */
    async function foundIn(key, query) {
        const wanted = fold(query).trim();
        const plainWords = (await clean()).ayah(key).split(/\s+/).filter(word => LETTER.test(word));
        const shown = (await uthmani()).ayah(key);
        const shownWords = [...shown.matchAll(/\S+/g)].filter(match => LETTER.test(match[0]));

        /* The plain words that touch the query. */
        let line = '';
        const spans = plainWords.map(word => {
            const start = line.length;
            line += fold(word) + ' ';
            return [start, line.length - 1];
        });
        const hit = new Set();
        for (let at = line.indexOf(wanted); at > -1 && wanted; at = line.indexOf(wanted, at + 1)) {
            spans.forEach(([start, end], index) => {
                if (start < at + wanted.length && end > at) hit.add(index);
            });
        }

        /* The Uthmani word that every plain word belongs to. */
        let extra = plainWords.length - shownWords.length;
        const marked = new Set();
        let shownIndex = 0;
        for (let index = 0; index < plainWords.length; index += 1) {
            if (hit.has(index)) marked.add(shownIndex);
            if (extra > 0 && JOINED.test(plainWords[index])) extra -= 1;   // the next one shares it
            else shownIndex += 1;
        }
        if (extra !== 0 || shownIndex !== shownWords.length) return { text: shown, marks: [] };

        const marks = [];
        for (const index of marked) {
            const match = shownWords[index];
            const last = marks[marks.length - 1];
            const end = match.index + match[0].length;
            /* Words that follow each other are marked as one piece. */
            if (last && last.index === index - 1) {
                last.end = end;
                last.index = index;
            } else {
                marks.push({ start: match.index, end, index });
            }
        }
        return { text: shown, marks: marks.map(mark => [mark.start, mark.end]) };
    }

    /* What a number or a name in the field can mean: a surah, a page or an
     * ayah. `here` is the ayah the reader is on. */
    function places(raw, here) {
        const query = latin(raw.trim());
        const out = [];
        const numbers = query.match(/\d+/g) || [];
        const letters = fold(query.replace(/[\d:،,./\-]/g, ' ')).trim();

        /* "18:10", "18 10" */
        if (!letters && numbers.length === 2) {
            const key = Number(numbers[0]) + ':' + Number(numbers[1]);
            if (has(key)) out.push({ kind: 'ayah', key });
        }
        /* "294" */
        if (!letters && numbers.length === 1) {
            const number = Number(numbers[0]);
            if (number >= 1 && number <= PAGES) out.push({ kind: 'page', page: number });
            if (here && has(sura(here) + ':' + number)) out.push({ kind: 'ayah', key: sura(here) + ':' + number, near: true });
            if (chapter(number)) out.push({ kind: 'surah', key: number + ':1' });
        }
        /* "صفحة 294", "جزء 15" and "الكهف 10" */
        if (letters && numbers.length === 1) {
            const number = Number(numbers[0]);
            if (/^(ال)?صفح(ه|ات)?$|^ص$|^page$/.test(letters)) {
                if (number >= 1 && number <= PAGES) out.push({ kind: 'page', page: number });
            } else if (/^(ال)?جز(ء)?$|^juz$/.test(letters)) {
                if (JUZ[number - 1]) out.push({ kind: 'juz', juz: number, page: JUZ[number - 1] });
            } else {
                for (const item of named(letters.replace(/ (ايه|ايات|الايه)$/, ''))) {
                    if (number >= 1 && number <= item.versesCount) out.push({ kind: 'ayah', key: item.id + ':' + number });
                }
            }
        }
        if (letters && !numbers.length) {
            for (const item of named(letters)) out.push({ kind: 'surah', key: item.id + ':1' });
        }
        return out;
    }

    /* The surahs a name can mean, the closest first. */
    function named(letters) {
        const wanted = letters.replace(/^(سوره|سورة) /, '').trim();
        if (!wanted) return [];
        const bare = value => value.replace(/^ال/, '');
        const hits = [];
        for (const item of chapters) {
            const arabic = fold(item.nameArabic);
            const english = item.nameSimple.toLowerCase().replace(/[^a-z]/g, '');
            const typed = wanted.replace(/[^a-z]/g, '');
            let rank = 9;
            if (arabic === wanted || bare(arabic) === bare(wanted)) rank = 0;
            else if (bare(arabic).startsWith(bare(wanted))) rank = 1;
            else if (arabic.includes(wanted)) rank = 2;
            else if (typed.length > 1 && english.includes(typed)) rank = 3;
            if (rank < 9) hits.push({ item, rank });
        }
        return hits.sort((a, b) => a.rank - b.rank || a.item.id - b.item.id).map(hit => hit.item);
    }

    window.QuranBook = {
        url, getJson, digits, latin, ready, PAGES, JUZ,
        get chapters() { return chapters; },
        split, sura, aya, chapter, name, has, compare,
        pageOf, next, previous, firstOn, lastOn, ayahsOn, juzOf, slotsOf, hasBasmala, basmala,
        count, ayahCount, randomAyah, randomSurah,
        text, forget, uthmani, clean, page, font, words,
        fold, places, searchWords, foundIn
    };
})();
