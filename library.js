/**
 * The tafsirs and translations: which ones the reader shows, their texts, and
 * the sheet where they are picked (shared by the mushaf and the tafseer).
 *
 * QuranText/catalog.json lists what is there. The choice is kept in
 * localStorage under quran-sources, as ids in the order they were ticked,
 * which is also the order they are shown in. A file is fetched the first time
 * it is needed and its surahs are read one at a time (see book.js).
 */
(function () {
    'use strict';

    const book = window.QuranBook;
    const shell = window.QuranShell;
    const { escape, icon, store } = shell;

    const CHOICE_KEY = 'quran-sources';
    const DEFAULTS = ['ar.jalalayn', 'en.sahih'];
    /* Always offered beside the ones in use, a tap away. */
    const SUGGESTED = ['ar.jalalayn', 'ar.muyassar', 'en.sahih'];
    /* Files that are no longer shown but kept for a quick return. */
    const KEPT = 4;

    /* When the catalog cannot be read the two defaults still work. */
    const FALLBACK = {
        tafsirs: [{ id: 'ar.jalalayn', lang: 'Arabic', rtl: true, flag: 'sa', name: 'تفسير الجلالين', translator: '', path: 'QuranText/Arabic-Tafsir/ar.jalalayn.xml' }],
        translations: [{ id: 'en.sahih', lang: 'English', rtl: false, flag: 'gb', name: 'Saheeh International', translator: '', path: 'QuranText/English-Translation/en.sahih.xml' }]
    };

    const LANGUAGES = {
        Albanian: 'الألبانية', Amazigh: 'الأمازيغية', Amharic: 'الأمهرية', Arabic: 'العربية', Azerbaijani: 'الأذربيجانية',
        Bengali: 'البنغالية', Bosnian: 'البوسنية', Bulgarian: 'البلغارية', Chinese: 'الصينية', Czech: 'التشيكية',
        Divehi: 'الديفيهية', Dutch: 'الهولندية', English: 'الإنجليزية', French: 'الفرنسية', German: 'الألمانية',
        Hausa: 'الهوسا', Hindi: 'الهندية', Indonesian: 'الإندونيسية', Italian: 'الإيطالية', Japanese: 'اليابانية',
        Korean: 'الكورية', Kurdish: 'الكردية', Malay: 'الملايوية', Malayalam: 'المالايالامية', Norwegian: 'النرويجية',
        Pashto: 'البشتوية', Polish: 'البولندية', Portuguese: 'البرتغالية', Romanian: 'الرومانية', Russian: 'الروسية',
        Sindhi: 'السندية', Somali: 'الصومالية', Spanish: 'الإسبانية', Swahili: 'السواحيلية', Swedish: 'السويدية',
        Tajik: 'الطاجيكية', Tamil: 'التاميلية', Tatar: 'التترية', Thai: 'التايلاندية', Turkish: 'التركية',
        Urdu: 'الأردية', Uyghur: 'الأويغورية', Uzbek: 'الأوزبكية'
    };

    const entries = new Map();   // id -> its catalog entry, with .kind
    let enabled = stored();
    const idle = [];             // paths of files that are loaded but not shown
    const watchers = [];

    /* The choice, or the two single choices an early version of the app kept. */
    function stored() {
        const list = store.json(CHOICE_KEY, null);
        if (Array.isArray(list)) return list;
        const old = ['quran-tafsir', 'quran-translation'].map(key => store.get(key));
        return old.some(value => value !== null) ? old.filter(Boolean) : DEFAULTS.slice();
    }

    const ready = book.getJson('QuranText/catalog.json').catch(error => {
        console.warn('The catalog could not be read, using the built-in list.', error);
        return FALLBACK;
    }).then(catalog => {
        for (const entry of catalog.tafsirs || []) entries.set(entry.id, Object.assign({ kind: 'tafsir' }, entry));
        for (const entry of catalog.translations || []) entries.set(entry.id, Object.assign({ kind: 'translation' }, entry));
        enabled = enabled.filter(id => entries.has(id));
    });

    const entry = id => entries.get(id);
    const language = item => LANGUAGES[item.lang] || item.lang;
    /* «تفسير الجلالين» is «الجلالين» on a button. */
    const short = item => item.name.replace(/^تفس[يی]ر /, '').replace(/ International$/, '');

    const load = id => book.text(entry(id).path);

    /* What is shown now, of one kind or of both. */
    const shown = kind => enabled.filter(id => !kind || entry(id).kind === kind);

    async function toggle(id) {
        if (enabled.includes(id)) {
            enabled = enabled.filter(other => other !== id);
            /* Kept for a while: a tap back shows it at once. */
            idle.push(entry(id).path);
            while (idle.length > KEPT) book.forget(idle.shift());
        } else {
            enabled = enabled.concat(id);
            const at = idle.indexOf(entry(id).path);
            if (at > -1) idle.splice(at, 1);
        }
        store.set(CHOICE_KEY, JSON.stringify(enabled));
        for (const watcher of watchers) watcher();

        if (!enabled.includes(id)) return;
        try {
            await load(id);
        } catch (error) {
            console.warn('Could not load ' + id, error);
            enabled = enabled.filter(other => other !== id);
            store.set(CHOICE_KEY, JSON.stringify(enabled));
            shell.toast('تعذّر تحميل «' + entry(id).name + '». تأكد من الاتصال ثم أعد المحاولة.');
            for (const watcher of watchers) watcher();
        }
    }

    const flag = item => (item.flag && item.lang !== 'Arabic'
        ? '<img class="flag" src="' + book.url('flags/' + item.flag + '.png') + '" alt="" width="20" height="14" loading="lazy">' : '');

    /* One tafsir or translation of an ayah, ready to be put on a page. */
    function block(id, text) {
        const item = entry(id);
        return '<div class="text' + (item.lang === 'Urdu' ? ' text--wide' : '') + '" dir="' + (item.rtl ? 'rtl' : 'ltr') + '">'
            + '<p class="text__name">' + flag(item) + escape(item.name) + '</p>'
            + '<p class="text__body">' + (text === null ? '<span class="waiting">…</span>' : escape(text)) + '</p></div>';
    }

    /* The texts of one ayah from every source of a kind. */
    async function blocks(key, kind) {
        await ready;
        const parts = await Promise.all(shown(kind).map(id => load(id).then(
            text => (text.ayah(key) ? block(id, text.ayah(key)) : ''),
            () => '<div class="text"><p class="waiting">تعذّر تحميل «' + escape(entry(id).name) + '».</p></div>')));
        return parts.join('');
    }

    /* The buttons above the tafseer: what is shown, and the usual ones. */
    function chips() {
        const ids = [...new Set(SUGGESTED.concat(enabled))].filter(id => entries.has(id));
        return ids.map(id => ({ id, label: short(entry(id)), on: enabled.includes(id), latin: !entry(id).rtl }));
    }

    /* ----------------------------------------------------------------------
     * The sheet
     * ------------------------------------------------------------------- */

    let sheet = null;
    let order = [];

    async function open() {
        await ready;
        if (!sheet) build();
        sheet.querySelector('input').value = '';
        /* What is in use comes first, then the languages in Arabic order.
         * The order is settled when the sheet opens, so nothing jumps away
         * from under the finger that ticks it. */
        order = [...entries.values()].sort((a, b) =>
            enabled.includes(b.id) - enabled.includes(a.id)
            || language(a).localeCompare(language(b), 'ar'));
        draw();
        shell.show(sheet);
        sheet.querySelector('.library__list').scrollTop = 0;
    }

    function build() {
        sheet = shell.dialog('modal--sheet library', 'التفاسير والترجمات',
            '<div class="modal__head"><h2>التفاسير والترجمات</h2><button class="icon-btn" type="button" data-close aria-label="إغلاق">' + icon('x') + '</button></div>'
            + '<label class="field field--quiet">' + icon('search', 20, 2)
            + '<input type="search" autocomplete="off" spellcheck="false" aria-label="ابحث عن لغة أو كتاب" placeholder="لغة أو اسم، مثل: الفرنسية"></label>'
            + '<div class="library__list"></div>');
        sheet.querySelector('input').addEventListener('input', draw);
        sheet.querySelector('.library__list').addEventListener('click', event => {
            const row = event.target.closest('.source');
            if (!row) return;
            const on = !enabled.includes(row.dataset.id);
            row.setAttribute('aria-checked', String(on));
            row.classList.toggle('is-loading', on);
            toggle(row.dataset.id).then(() => {
                row.classList.remove('is-loading');
                row.setAttribute('aria-checked', String(enabled.includes(row.dataset.id)));
            });
        });
    }

    function draw() {
        const wanted = book.fold(sheet.querySelector('input').value).trim();
        const found = order.filter(item => !wanted
            || book.fold([item.name, language(item), item.lang, item.translator].join(' ')).includes(wanted));
        const group = (kind, title) => {
            const list = found.filter(item => item.kind === kind);
            return list.length ? '<h3>' + title + ' · ' + book.digits(list.length) + '</h3>' + list.map(item =>
                '<button class="source" type="button" role="checkbox" data-id="' + escape(item.id) + '" aria-checked="' + enabled.includes(item.id) + '">'
                + '<span class="source__box">' + icon('check', 16, 3) + '</span>'
                + '<span class="source__name"><b dir="auto">' + escape(item.name) + '</b>'
                /* The author, where the name alone does not say it. */
                + (item.kind === 'tafsir' && item.translator ? '<small dir="auto">' + escape(item.translator.replace(/[\s\u00a0]*\*$/, '')) + '</small>' : '') + '</span>'
                + '<span class="source__lang">' + escape(language(item)) + flag(item) + '</span></button>').join('') : '';
        };
        sheet.querySelector('.library__list').innerHTML = group('tafsir', 'التفاسير') + group('translation', 'الترجمات')
            || '<p class="note">لا يوجد مصدر بهذا الاسم.</p>';
    }

    window.QuranLibrary = {
        ready, entry, shown, toggle, block, blocks, load, chips, open,
        watch: watcher => watchers.push(watcher)
    };
})();
