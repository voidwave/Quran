#!/usr/bin/env node
/**
 * Checks what no browser complains about until a reader meets it:
 *
 *   bar       the bar at the top is written out in each of the three pages, and
 *             must be the same in all of them
 *   shell     every file the service worker keeps for the app is there, and
 *             every script, style and icon the pages ask for is among them
 *   offline   every file of the download for offline reading is there: the
 *             texts, the 604 pages with their fonts, the flags, the sounds
 *   basmala   the one the app draws above a surah is letter for letter the one
 *             of quran-uthmani.xml
 *
 *   node tools/check-app.mjs
 *
 * It only reads. The Quran text, the tafsirs, the page data and the fonts are
 * never written, by this script or by the app.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGES = ['index2.html', 'index.html', 'QuranHifz/memorize.html'];

const read = file => readFileSync(join(ROOT, file), 'utf8');
const json = file => JSON.parse(read(file));
const isFile = file => existsSync(join(ROOT, file)) && statSync(join(ROOT, file)).isFile();

const problems = [];
const check = (right, message) => { if (!right) problems.push(message); };

/* Every match of a pattern with one group. */
const all = (text, pattern) => [...text.matchAll(pattern)].map(match => match[1]);

/* The address of a file as a page or a script writes it, seen from the root. */
const fromRoot = (page, address) => posix.normalize(posix.join(posix.dirname(page), address.split(/[?#]/)[0]));

/* ------------------------------------------------------------------- bar */

const bars = PAGES.map(page => {
    const html = read(page);
    const start = html.indexOf('<header class="top"');
    return html.slice(start, html.indexOf('</header>', start))
        .replaceAll(' aria-current="page"', '').replaceAll('href="../', 'href="').replace(/\r/g, '');
});
PAGES.forEach((page, index) => check(bars[index] && bars[index] === bars[0], page + ': its bar is not the one of ' + PAGES[0]));

/* ----------------------------------------------------------------- shell */

const worker = read('sw.js');
const listed = worker.slice(worker.indexOf('const SHELL_FILES = ['), worker.indexOf('];', worker.indexOf('const SHELL_FILES = [')));
const shell = new Set(all(listed, /'([^']+)'/g));
check(shell.size > 0, 'sw.js: its list of files was not found');
for (const file of shell) check(isFile(file), 'sw.js keeps ' + file + ', which is not there');

for (const page of PAGES) {
    const html = read(page);
    const asked = all(html, /<script[^>]+src="([^"]+)"/g).concat(all(html, /<link[^>]+href="([^"]+)"/g));
    for (const address of asked) {
        if (/^https?:/.test(address)) continue;
        const file = fromRoot(page, address);
        check(isFile(file), page + ' asks for ' + file + ', which is not there');
        if (/^(?:QuranText|fonts)\//.test(file)) continue;    // kept with the texts, on demand
        check(shell.has(file), page + ' asks for ' + file + ', which sw.js does not keep');
    }
}
/* A script starts a worker by the address new URL('<file>', …). The browser
 * keeps the service worker itself, and the app never starts the Whisper one. */
const APART = new Set(['sw.js', 'QuranHifz/memorize-asr-worker.js']);
for (const file of shell) {
    if (!file.endsWith('.js') || !isFile(file)) continue;
    for (const address of all(read(file), /new URL\('([^']+\.js)'/g)) {
        const started = fromRoot(file, address);
        check(shell.has(started) || APART.has(started), file + ' starts ' + started + ', which sw.js does not keep');
    }
}

/* --------------------------------------------------------------- offline */

const catalog = json('QuranText/catalog.json');
for (const entry of [...catalog.tafsirs, ...catalog.translations]) {
    check(isFile(entry.path), 'catalog.json names ' + entry.path + ', which is not there');
    if (entry.flag) check(isFile('flags/' + entry.flag + '.png'), entry.id + ' has the flag ' + entry.flag + ', which is not there');
}

const manifest = json('QuranText/MushafPages/index.json');
check(manifest.pages.length === 604, 'the page index has ' + manifest.pages.length + ' pages');
check(manifest.chapters.length === 114, 'the page index has ' + manifest.chapters.length + ' surahs');
for (const { page, font } of manifest.pages) {
    for (const file of ['QuranText/MushafPages/p' + page + '.json', font]) check(isFile(file), 'page ' + page + ' needs ' + file + ', which is not there');
}
for (const { id } of manifest.chapters) {
    const file = 'QuranText/QuranPhonemes/' + id + '.json';
    check(isFile(file), 'surah ' + id + ' needs ' + file + ', which is not there');
}
for (const file of ['QuranText/MushafPages/verse-pages.json', manifest.surahNamesFont, 'fonts/uthmanic_hafs_v22.ttf']) {
    check(isFile(file), file + ' is not there');
}

/* --------------------------------------------------------------- basmala */

/* book.js runs in a page; only its two constants and its rule are needed. */
const book = read('book.js');
const constant = name => (book.match(new RegExp('const ' + name + " = '([^']+)'")) || [])[1];
const joined = new Set(all((book.match(/const basmala = id =>.*/) || [''])[0], /id === (\d+)/g).map(Number));
const text = read('QuranText/Quran/quran-uthmani.xml');
for (const { id } of manifest.chapters) {
    if (id === 1) continue;    // its first ayah is the basmala
    const sura = text.slice(text.indexOf('<sura index="' + id + '"'));
    const written = (sura.slice(0, sura.indexOf('/>')).match(/bismillah="([^"]+)"/) || [])[1];
    if (id === 9) check(!written, 'surah 9 has a basmala in quran-uthmani.xml');
    else check(written && written === constant(joined.has(id) ? 'BASMALA_JOINED' : 'BASMALA'), 'surah ' + id + ': the basmala of book.js is not the one of quran-uthmani.xml');
}

if (problems.length) {
    console.error(problems.join('\n'));
    console.error('\n' + problems.length + (problems.length === 1 ? ' problem.' : ' problems.'));
    process.exit(1);
}
console.log('The bar, ' + shell.size + ' files of the app, ' + (catalog.tafsirs.length + catalog.translations.length)
    + ' texts, 604 pages and the basmala of 112 surahs: all in order.');
