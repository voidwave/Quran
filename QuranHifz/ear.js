/**
 * The ear of the tasmee3: the microphone, the recogniser, and which words of
 * the passage were just said. tasmee.js starts and stops it and draws what
 * comes of it.
 *
 * Nothing that is heard leaves the device. There are two recognisers:
 *
 *   phoneme  (the default) hears single sounds, vowels included, while the
 *            reciter speaks (phoneme-asr-worker.js). They are compared with
 *            the sounds the expected words are made of (phoneme-check.js), so
 *            a word settles as it is said and a wrong vowel can be named.
 *   int8     writes down whole words after every pause (memorize-asr.js and
 *            ort-nemo-asr-worker.js), and memorize-core.js matches them.
 *
 * QuranEar.create({
 *     passage()        { items, tracker, index } of what is recited, or null;
 *                      index maps "18:10:3" (word 3 of the ayah) to an item
 *     apply(ops)       what the tracker decided about the words
 *     mistake(i)       the attempt at word i was wrong
 *     note(i, notes)   remarks on the pronunciation of word i
 *     tell(text)       a short remark for the reciter
 *     stage(name, x)   'asking' (for the microphone), 'loading' { share },
 *                      'listening', 'off', 'failed' { text, denied }
 *     level(0 to 1)    how loud it is
 *     heard(text)      what was understood last
 * })
 */
(function () {
    'use strict';

    const Core = window.QuranMemorizeCore;
    const Check = window.QuranPhonemeCheck;

    const HERE = new URL('.', document.currentScript.src).href;

    /* Where the worker keeps a model once it is on the device. */
    const STORE = 'quran-asr';
    const DIR = 'tools/asr-models/zipformer-p-arabic-v3/';
    const MODELS = {
        'v31-int8': { id: 'arabic-v3', file: DIR + 'zipformer_p_arabic_v3.1.int8.onnx', megabytes: 72 },
        'v31-fp32': { id: 'arabic-v3-fp32', file: DIR + 'zipformer_p_arabic_v3.1.onnx', megabytes: 263 }
    };

    /* Set once the model that writes words has been downloaded. */
    const INT8_READY = 'quran-memorize-model';

    /* The trails of the last utterances, for finding out why a word did not
     * settle: JSON.parse(localStorage.getItem('quran-phoneme-log')). */
    const SOUND_LOG = 'quran-phoneme-log';
    const WORD_LOG = 'quran-memorize-log';

    /* Sounds that never line up with the passage must not pile up. */
    const SOUNDS_KEPT = 80;

    /* The model has an alphabet of its own: «دڇ» is a دْ that rebounds, «ننننَ»
     * a نَّ that is held. The reciter reads them as they are usually written. */
    function spell(unit) {
        const { letter, letters, uniform, count, vowel } = Check.unitInfo(unit);
        if (!letter || !uniform) return letters + vowel;
        if (vowel) return letter + (count > 1 ? '\u0651' : '') + vowel;
        return count > 1 && 'اوي'.includes(letter) ? letter : letter + '\u0652';
    }

    /* «سُمع «لُ» بدل «لِ»» */
    function describe({ kind, expected, heard }) {
        const wanted = '«' + spell(expected) + '»';
        const got = heard ? '«' + spell(heard) + '»' : '';
        if (kind === 'missing') return 'لم يُسمع ' + wanted;
        if (kind === 'shadda') return (Check.unitInfo(expected).vowel ? 'الشدة' : 'الغنة') + ' ناقصة في ' + wanted;
        if (kind === 'confidence' || got === wanted) return 'لم يتضح ' + wanted;
        return 'سُمع ' + got + ' بدل ' + wanted;
    }

    function keepTrail(key, entry, most) {
        try {
            const trail = JSON.parse(localStorage.getItem(key) || '[]');
            trail.push(entry);
            localStorage.setItem(key, JSON.stringify(trail.slice(-most)));
        } catch (error) {
            /* no storage, no trail */
        }
    }

    function create(host) {
        let engine = 'phoneme';
        let model = MODELS['v31-int8'];
        let phase = 'off';           // the last stage that was told to the page
        let turn = 0;                // a start that was overtaken by a stop is dropped

        function tell(name, info) {
            phase = name;
            host.stage(name, info || {});
        }

        /* ------------------------------------------------------------------
         * The microphone (memorize-asr.js)
         * --------------------------------------------------------------- */

        let mic = null;

        function microphone() {
            if (mic || !window.QuranASR) return mic;
            mic = window.QuranASR.createEngine({
                level: value => host.level(phase === 'listening' ? value : 0),
                frame: listen,
                /* A pause: what is still open is decoded now, so the last word
                 * does not wait for the next one. */
                utterance: () => {
                    if (engine === 'phoneme' && sounds.on) worker.postMessage({ type: 'stream', action: 'flush' });
                },
                transcript: write,
                status: stage => {
                    if (stage === 'engine-restart') host.tell('أُعيد تشغيل محرك الاستماع. أعد الآية من فضلك.');
                },
                ready: () => {
                    stored = true;
                    try {
                        localStorage.setItem(INT8_READY, '1');
                    } catch (error) {
                        /* no storage: it is only told again that it downloads */
                    }
                },
                error: message => fail(new Error(message))
            });
            mic.setEngineKind('int8', false);
            return mic;
        }

        const possible = () => Boolean(window.QuranASR && window.Worker
            && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

        /* ------------------------------------------------------------------
         * The model that hears sounds (phoneme-asr-worker.js)
         * --------------------------------------------------------------- */

        let worker = null;
        let loading = null;          // promise of the model, in the worker
        let answer = null;           // { resolve, reject } of that promise
        let loaded = null;           // which export the worker holds
        let stored = false;          // it is on the device, so no download is needed

        async function look() {
            const wanted = model;
            let found = false;
            try {
                found = engine === 'int8' ? localStorage.getItem(INT8_READY) === '1'
                    : Boolean(await (await caches.open(STORE)).match(new URL(model.file, HERE).href));
            } catch (error) {
                /* no storage (private browsing) */
            }
            if (wanted === model) stored = found;
        }

        function load() {
            if (loading) return loading;
            worker = new Worker(new URL('phoneme-asr-worker.js', HERE));
            worker.onmessage = event => receive(event.data || {});
            worker.onerror = event => receive({ type: 'error', message: event.message || 'worker error' });
            loading = new Promise((resolve, reject) => { answer = { resolve, reject }; });
            loading.catch(unload);
            worker.postMessage({ type: 'load', model: model.id });
            return loading;
        }

        function unload() {
            if (worker) worker.terminate();
            worker = null;
            loading = null;
            answer = null;
            loaded = null;
            forget();
        }

        function receive(message) {
            if (message.type === 'progress') {
                if (phase === 'loading') tell('loading', { share: message.total ? message.loaded / message.total : 0 });
            } else if (message.type === 'ready') {
                loaded = message.model;
                stored = true;
                if (answer) answer.resolve();
                answer = null;
            } else if (message.type === 'phonemes') {
                align(message.units || []);
            } else if (message.type === 'stream-units') {
                collect(message);
            } else if (message.type === 'error') {
                const error = new Error(message.message || 'phoneme error');
                if (answer) answer.reject(error); else fail(error);
            }
        }

        /* ------------------------------------------------------------------
         * Sounds
         * --------------------------------------------------------------- */

        /* What was heard and does not belong to a settled word yet, each sound
         * with the recogniser's confidence in it. */
        const sounds = { on: false, units: [], margins: [], busy: false, more: false, run: 0, of: null };

        function forget() {
            sounds.on = false;
            sounds.units = [];
            sounds.margins = [];
            sounds.busy = false;
            sounds.more = false;
            sounds.run += 1;
        }

        /* Every frame of the microphone goes to the worker as it comes. The
         * model decodes a stream, so no word is cut at a pause. */
        function listen(frame) {
            const passage = host.passage();
            if (engine !== 'phoneme' || !passage || !loading) return;
            if (!sounds.on) {
                forget();
                sounds.on = true;
                sounds.of = passage;
                worker.postMessage({ type: 'stream', action: 'start' });
            }
            const copy = frame.slice();
            worker.postMessage({ type: 'stream', action: 'audio', audio: copy }, [copy.buffer]);
        }

        function hush() {
            if (sounds.on && worker) worker.postMessage({ type: 'stream', action: 'end' });
            sounds.on = false;
        }

        function collect(message) {
            /* The tail that comes after a stop still counts, but not for
             * another passage. */
            if (sounds.of !== host.passage()) return;
            sounds.units = sounds.units.concat(message.units);
            /* The sound that is still going on has no confidence yet. */
            sounds.margins = sounds.margins.concat(message.margins || []).slice(0, sounds.units.length);
            while (sounds.margins.length < sounds.units.length) sounds.margins.push(null);
            host.heard(sounds.units.slice(-12).join(' '));
            sounds.more = true;
            if (!sounds.busy) match();
        }

        /* One comparison at a time; what arrives meanwhile is in the next. */
        async function match() {
            const run = sounds.run;
            sounds.busy = true;
            while (sounds.more) {
                sounds.more = false;
                let used = 0;
                try {
                    used = await align(sounds.units, sounds.margins, !sounds.on);
                } catch (error) {
                    console.warn(error);
                }
                if (run !== sounds.run) return;
                const spare = Math.max(used, sounds.units.length - SOUNDS_KEPT);
                sounds.units.splice(0, spare);
                sounds.margins.splice(0, spare);
            }
            sounds.busy = false;
        }

        /* Compares the sounds with those of the ayah under the caret, from the
         * word under the caret on, and of the ayah after it, for a recitation
         * that runs on. Resolves to how many of them are used up. */
        async function align(units, margins, cut) {
            const passage = host.passage();
            if (!passage || !units.length) return 0;
            const { items, tracker, index } = passage;
            const current = items[tracker.cursor];
            if (!current) return 0;

            /* Starting at the caret matters: with the earlier words in it, a
             * word that occurs twice in the ayah («عَلَيْهِمْ» in 1:7) would be
             * matched to its first place, and the second could never settle. */
            const start = current.wbw - 1;
            const following = items.slice(tracker.cursor).find(item => item.a !== current.a || item.s !== current.s);
            const canons = await Promise.all([current, following].filter(Boolean)
                .map(item => Check.canonFor(item.s, item.a).then(canon => ({ item, canon }))));
            const entries = canons.filter(entry => entry.canon).map(({ item, canon }) => {
                if (item !== current || !start || !canon.lens) return { s: item.s, a: item.a, canon };
                const skip = canon.lens.slice(0, start).reduce((sum, length) => sum + length, 0);
                return {
                    s: item.s, a: item.a, wiOffset: start,
                    canon: { clusters: canon.clusters.slice(skip), lens: canon.lens.slice(start), bismillah: canon.bismillah }
                };
            });
            if (!entries.length || host.passage() !== passage) return 0;

            const result = Check.analyzeSequence(Check.buildSequence(entries), units, margins);
            if (!result) return 0;
            const at = ref => index.get(ref.s + ':' + ref.a + ':' + (ref.wi + 1));
            const settled = settle(result, passage, at);
            remark(result.flags, settled, passage, at, cut);
            keepTrail(SOUND_LOG, {
                at: new Date().toISOString(),
                units: units.join(' '),
                stats: result.stats,
                words: result.words.map(word => {
                    const wrong = word.bad + word.miss;
                    return word.ref.s + ':' + word.ref.a + ':' + word.ref.wi
                        + (settled.has(at(word.ref)) ? '=ok' + (wrong ? '(' + wrong + ')' : '') : '!' + wrong);
                }),
                mg: (margins || []).map(margin => (typeof margin === 'number' ? Math.round(margin * 10) / 10 : -1)),
                cursor: tracker.cursor
            }, 60);

            /* Everything up to the last sound of a word that is behind the
             * caret is done with. The sounds of the word under the caret stay:
             * they are what it will settle on. */
            return result.words.reduce((used, word) => {
                const i = at(word.ref);
                return i < tracker.cursor && typeof word.hTo === 'number' ? Math.max(used, word.hTo + 1) : used;
            }, 0);
        }

        /* A word settles when all of its sounds were heard, cleanly or with
         * small deviations. At least half of them must be evidence: an exact
         * match, a hold of another length (the model cannot grade those), or a
         * letter it is known to confuse (ض and ظ). A wrong vowel or a distant
         * letter never carries the recitation forward. A word with one sound
         * too many blurred rides on a clean word right after it, which shows
         * that the reciter is really there. Returns the items that settled. */
        function settle(result, { items, tracker }, at) {
            const judged = [];
            for (const word of result.words) {
                const evidence = word.exact + (word.lenNear || 0) + (word.famNear || 0);
                if (word.seen + (word.lead || 0) < word.total || evidence * 2 < word.total) continue;
                const wrong = word.bad + word.miss;
                const allowed = word.total <= 2 ? 0 : word.total <= 4 ? 1 : 2;
                const i = at(word.ref);
                if (wrong <= allowed + 1 && i !== undefined) judged.push({ i, clean: wrong <= allowed });
            }
            judged.sort((a, b) => a.i - b.i);
            const said = [];
            for (let n = judged.length - 1; n >= 0; n -= 1) {
                const { i, clean } = judged[n];
                const next = said[0];
                const joined = next === i + 1 || (next === i + 2 && items[i + 1].meta);
                if (clean || joined) said.unshift(i);
            }
            if (!said.length) return new Set();
            const outcome = tracker.settleWords(said);
            host.apply(outcome.ops);
            return new Set(outcome.settled);
        }

        /* The deviations, as notes on their words. A wrong or a missing letter
         * in the word under the caret is a mistake: the word stays, and is
         * said again; unless it was cut off, when the reciter paused in the
         * middle of it. Words past it are only grazed by the alignment. */
        let stuck = { i: -1, times: 0 };

        function remark(flags, settled, { items, tracker }, at, cut) {
            const touched = [];
            let onCaret = null;
            for (const flag of flags) {
                const notes = flag.notes.filter(note => Check.MARK_KINDS[note.kind]);
                const i = at(flag.ref);
                if (!notes.length || i === undefined || i > tracker.cursor || (cut && !settled.has(i))) continue;
                if (i === tracker.cursor) onCaret = onCaret || notes;
                if (!settled.has(i) && notes.some(note => note.kind === 'letter' || note.kind === 'missing')) {
                    host.mistake(i);
                } else if (notes.length < 2) {
                    continue;   // one blurred sound is not worth a remark
                }
                host.note(i, notes.map(describe));
                touched.push(items[i].raw);
            }
            stuck = onCaret ? { i: tracker.cursor, times: stuck.i === tracker.cursor ? stuck.times + 1 : 1 } : { i: -1, times: 0 };
            /* The second time in a row, say exactly what differs. */
            if (stuck.times > 1) host.tell(describe(onCaret[0]));
            else if (touched.length && !onCaret) {
                host.tell('راجع نطق ' + touched.slice(0, 2).map(word => '«' + word + '»').join(' و')
                    + (touched.length > 2 ? ' وغيرها' : ''));
            }
        }

        /* ------------------------------------------------------------------
         * Words (int8)
         * --------------------------------------------------------------- */

        function write(text) {
            const passage = host.passage();
            if (!passage) return [];
            const said = Core.tokenize(text || '');
            const ops = said.length ? passage.tracker.finalize(text) : [];
            keepTrail(WORD_LOG, {
                at: new Date().toISOString(),
                heard: text || '',
                ops: ops.map(op => op.op + (op.i === undefined ? '' : ':' + op.i)).slice(0, 60),
                cursor: passage.tracker.cursor
            }, 120);
            host.heard(said.slice(-8).join(' '));
            if (!said.length) {
                host.tell('لم أتبيّن الكلام. اقترب من الميكروفون.');
                return ops;
            }
            host.apply(ops);
            if (ops.some(op => op.op === 'lowconf')) {
                host.tell('سمعت «' + said.slice(-6).join(' ') + '»، وليس من الآيات المحددة.');
            }
            return ops;
        }

        /* ------------------------------------------------------------------
         * On and off
         * --------------------------------------------------------------- */

        async function start() {
            const mine = ++turn;
            const input = microphone();
            if (!possible()) {
                tell('failed', { text: 'هذا المتصفح لا يتيح الاستماع. تابع بلا ميكروفون.', denied: true });
                return;
            }
            const sounding = engine === 'phoneme';
            try {
                input.setCaptureOnly(sounding);
                /* The sound model was trained on clean recordings; what a
                 * browser does against noise takes sounds away. */
                input.setMicClean(sounding);
                tell('asking');
                if (sounding && !loaded && !stored) {
                    /* A long download. Nobody should sit through it only to
                     * refuse the microphone after. */
                    const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
                    for (const track of probe.getTracks()) track.stop();
                    if (mine !== turn) return;
                    tell('loading', { share: 0 });
                    await load();
                    if (mine !== turn) return;
                    /* It took minutes: nobody may be there any more. */
                    if (document.hidden) {
                        tell('off');
                        return;
                    }
                }
                if (sounding) {
                    /* From the device it takes a second or two. The microphone
                     * opens meanwhile, and what is said is heard once the
                     * model is there. */
                    load().catch(() => { });
                } else {
                    tell('loading');
                    await input.setEngineKind('int8');
                    if (mine !== turn) return;
                }
                await input.start();
                if (mine !== turn) {
                    /* Stopped while the browser was still asking for it. */
                    if (phase === 'off') input.stop();
                    return;
                }
                if (sounding) {
                    if (!loaded) tell('loading');
                    await load();
                    const { items } = host.passage();
                    if (!await Check.canonFor(items[0].s, items[0].a)) throw new Error('no sounds for surah ' + items[0].s);
                    if (mine !== turn) return;
                }
                tell('listening');
            } catch (error) {
                if (mine === turn) fail(error);
            }
        }

        function stop() {
            turn += 1;
            hush();
            if (mic) mic.stop();
            host.level(0);
            if (phase !== 'off') tell('off');
        }

        function fail(error) {
            console.warn('Listening failed:', error);
            const name = error && error.name;
            stop();
            if (name === 'NotAllowedError' || name === 'SecurityError') {
                tell('failed', { text: 'لم يُسمح باستخدام الميكروفون. يمكنك السماح به من إعدادات الموقع في المتصفح.', denied: true });
            } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
                tell('failed', { text: 'لا يوجد ميكروفون متصل بهذا الجهاز.', denied: true });
            } else if (loaded || stored) {
                tell('failed', { text: 'تعذّر الاستماع. اضغط الزر لتعيد المحاولة.' });
            } else {
                tell('failed', { text: 'تعذّر تنزيل محرك الاستماع. تأكد من الاتصال ثم أعد المحاولة.' });
            }
        }

        return {
            possible, start, stop,
            get on() { return phase === 'listening'; },
            get engine() { return engine; },
            get stored() { return stored; },
            get megabytes() { return engine === 'phoneme' ? model.megabytes : 0; },
            /* Which recogniser, and which export of the sound model. */
            choose(name, exported) {
                const next = MODELS[exported] || MODELS['v31-int8'];
                if (name !== engine || next !== model) {
                    stop();
                    unload();
                    engine = name;
                    model = next;
                }
                return look();
            },
            /* A model that is on the device is brought up ahead of time, so
             * the first word is heard at once. */
            warm() {
                if (engine === 'phoneme' && stored && possible()) load().catch(() => { });
            },
            /* For the checks: what a recogniser would have said. */
            write,
            align: units => align(units),
            listen,
            load,
            hush,
            state: () => ({ engine, phase, stored, ready: Boolean(loaded), model: loaded, waiting: sounds.units.length })
        };
    }

    window.QuranEar = { create, describe };
})();
