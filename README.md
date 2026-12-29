<div dir="rtl" align="center">

# بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْم

</div>

# القرآن الكريم — Quran Web App

A free and open web app for reading and listening to the Holy Quran: full Uthmani text, multiple tafsirs and translations, verse-by-verse audio from several reciters, powerful search, dark/light themes, and a fully responsive RTL interface.

> **Live demo:** https://voidwave.com/Quran/

---

## ✨ Features

- 📖 **Full Quran text** — Uthmani script for reading, with a diacritic-free copy used for search.
- 🗂️ **Three tabs, one place** — the Mushaf (**المصحف**), the Tafseer (**التفسير**) and the Tasmee3 (**التسميع**) share one bar. The ayah you are on, the reciter and a recitation that is playing come along from one tab to the next, and the app opens again where you left it.
- 👆 **Tap an ayah** — its tafsir, translations and words open beside the page, with listening, tasmee3, a bookmark and copying one tap away.
- 📚 **Multiple sources** — 3 tafsirs and 99 translations in 43 languages. The usual ones are switched with one tap above the list, the others are found by name or language; each ayah shows one block per selected source, the tafsirs first, in the order you picked them.
- 🎧 **Verse-by-verse audio** — several reciters, any ayah, passage or surah, plus continuous play that moves on through the ayahs and surahs.
- 🧠 **Tasmee3 (التسميع)** — tap the first and the last ayah of a passage on the page and recite it from memory: its words are covered and open one by one as you say them, and a wrong word waits to be said again. It listens on the device itself (nothing you say is uploaded), and works by hand without a microphone. At the end come the words to go back to.
- 🔍 **One field to go anywhere** — a surah, a page, `18:10`, a juz, or a few words of an ayah (from 3 letters; results are drawn in parts, so common words stay fast).
- 🔖 **Bookmarks** — keep any ayah, and find it again in the same place.
- 🎲 **Random ayah / random surah** — jump to a random place in the Quran with one click.
- 🌙 **Dark & light themes** — remembered between visits.
- 🌐 **Responsive & RTL** — built Arabic-first: a dock and sheets on phones, facing pages and side panels on desktop.
- ⬇️ **Download for offline use** — the settings save the whole content (the texts, the tafsirs, all 604 Mushaf pages with their fonts — about 126 MB) or one reciter's full recitation (567 MB – 1.4 GB). Downloads can be stopped and resumed, and deleted again to give the space back.
- 🚀 **Fast & static** — no build step, no backend; every file is served as-is. Tafsir/translation files are lazy-loaded only when selected.

## 📦 Data Sources & Credits

This project would not exist without these wonderful free resources:

| Content | Source |
| --- | --- |
| Quran text (Uthmani & simple), tafsirs and translations | [Tanzil.net](https://tanzil.net/) |
| Recited audio files | [VerseByVerseQuran.com](https://www.versebyversequran.com/) |

Please support and respect the terms of use of both websites when reusing their content.

## 🆓 Free to Use

This repository is **free to use** — you are welcome to read it, learn from it, copy it, modify it, and use it for your own projects (personal or commercial).

The Quran text, translations, tafsirs, and audio files belong to their respective sources ([Tanzil.net](https://tanzil.net/) and [VerseByVerseQuran.com](https://www.versebyversequran.com/)) and remain subject to their terms of use.

> أُسألُكم الدعاء — I ask only for your duaa. 🤲

## 🚀 Running Locally

The app loads its data with `fetch()`, so it needs to be served over HTTP (opening `index.html` directly with `file://` will not work).

```bash
node tools/serve.js        # default port 8123
node tools/serve.js 3000   # custom port
```

Then open http://localhost:8123/.

## 📁 Project Structure

```
index2.html, mushaf.js              # the Mushaf (all 604 pages in one endless scroll); the app opens here
index.html, tafseer.js              # the Tafseer (one surah as a list, with the selected sources)
QuranHifz/                          # the Tasmee3, its recognition engines and dev tools
  memorize.html                     # the page: pick a passage, recite it, words open as they are said
  tasmee.js                         # its logic: the passage, the covered words, the mistakes, the result
  ear.js                            # the microphone and the recognisers: which words were just said
  memorize-core.js                  # pure matching logic (normalizer, alignment, tracker)
  phoneme-check.js                  # the sounds that were heard against the sounds of the text
  phoneme-asr-worker.js             # the recogniser that hears sounds (default)
  memorize-asr.js                   # the microphone, and the recogniser that hears whole words
  ort-nemo-asr.js, …-worker.js      # that recogniser (FastConformer int8)
  quran-gop.js                      # confidence of a decoded word, by forced alignment
  memorize-asr-worker.js            # an earlier engine (Whisper), not used by the app
  tools/                            # dev tools: matcher tests, table builders, model files
app.css                             # the look of the three pages, in both colour schemes
book.js                             # shared: surahs, pages, juz, texts and search, read from QuranText/
shell.js                            # shared: the bar, the "go to" screen, settings, bookmarks, icons
library.js                          # shared: the tafsirs and translations, and the sheet that picks them
player.js                           # shared: the recitation, with its controls
page-view.js                        # shared: the printed pages (glyph layer, lines, lazy pages, highlights)
audio.js                            # shared: where the recitations come from and are kept
downloads.js                        # shared: downloads the content / one reciter for offline use
resume.js                           # shared: the view and place to come back to (localStorage)
pwa.js                              # service worker registration + the install button
sw.js                               # service worker: offline caching
manifest.webmanifest                # PWA manifest (name, colours, icons)
icons/                              # app icons (install / home screen)
QuranText/
  Quran/                            # Tanzil Quran text XML files
  Arabic-Tafsir/                    # Arabic tafsirs
  English-Translation/              # English translations
  Translations/                     # translations in all other languages
  catalog.json                      # index of available tafsirs/translations
  MushafPages/                      # per-page word data + index.json + verse-pages.json
  QuranPhonemes/                    # the sounds of every word, for the Tasmee3
flags/                              # flag images shown next to each source
fonts/                              # Uthmanic Hafs font
fonts/mushaf/                       # QPC page fonts + surah name cartouches
tools/
  serve.js                          # local dev server
  check-app.mjs                     # checks the files the app and its offline copy rely on
  download-tanzil-translations.ps1  # download/refresh tafsirs & translations
  build-reciter-list.ps1            # rebuild reciters.json of the audio folder (../QuranAudio)
  build-mushaf-pages.mjs            # build the Mushaf page data + page fonts
  build-verse-pages.mjs             # verse -> page index, rebuilt from the page files (no network)
  icon.html                         # renders the PWA icons (screenshot source)
```

The recitations are not in this repository: they are served from `https://audio.3lm.org/`, which holds `reciters.json` and one folder per reciter (`<sura3><ayah3>.mp3`, e.g. `002255.mp3`). To play local files instead, set `window.QURAN_AUDIO_BASE = '/QuranAudio/'` before `audio.js` loads: `tools/serve.js` serves the folder `../QuranAudio` under that path.

## 🛠️ Tools

```powershell
# refresh the Tanzil tafsir/translation files and the catalog
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\download-tanzil-translations.ps1

# rebuild reciters.json of the audio folder (defaults to ../QuranAudio)
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\build-reciter-list.ps1

# build the Mushaf page data and page fonts (whole Quran, or one chapter)
node tools/build-mushaf-pages.mjs all
node tools/build-mushaf-pages.mjs 18

# rebuild the verse -> page index the pages use to find an ayah in the print
# (a whole-Quran build writes it too; this one needs no network)
node tools/build-verse-pages.mjs

# check the files the app and its offline copy rely on, and the bar the three pages share
node tools/check-app.mjs

# run the matcher's fixture tests of the Tasmee3 (no browser needed)
node QuranHifz/tools/test-memorize-core.mjs
```

---

## 🧭 One bar for the three pages

- **Tabs** — المصحف, التفسير and التسميع: a dock at the bottom of a phone, at the top of a wide window. Each opens on the ayah the other was on.
- **The address** — the pill with the surah and the page opens the "go to" screen: one field for a surah, a page, an ayah or words, and below it the surahs, the ayahs, the juz and the bookmarks. It also offers the place you left with your last jump.
- **The play button** — recites the ayah you picked, or the first one in sight. The recitation goes on while you change tabs, opens each surah with its basmala (surah 9 has none), and skips a missing file with a message.
- **Settings** — the theme, the size of the tafsir, the reciter, continuous play, the downloads and the installation.

`resume.js` remembers the view that was used last and the place in it, so the installed app and a reload both come back to the line that was left.

---

## 📖 Mushaf

`index2.html` draws the Quran the way the printed Mushaf does — all 604 pages in one endless scroll — with the same technique quran.com uses:

- Every **word** is one glyph of a per-page font (`fonts/mushaf/p<page>.woff2`), so a word is a single vector shape in its exact printed form while the page still behaves like text.
- The words of a printed line are spread over the full page width, so the text breaks exactly where the printed page breaks (15 lines a page, two of which a surah banner takes). The glyph size follows the sheet proportion of the print, so every page of the Quran is laid out identically.
- The real ʿUthmānī word is kept behind every glyph: selection stops at word boundaries, and the copy handler puts the real words on the clipboard — copying gives you `ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ`, never code points.
- Scrolling is endless in both directions, on desktop and on mobile: pages are drawn only while they are near the viewport, so carrying the whole Quran on one scroll costs no extra memory. Where the window is wide enough two facing pages stand side by side, and the arrow keys turn them.
- **Tapping an ayah** opens it: tafsir, translation and words, with listening, tasmee3, a bookmark and copying. On a phone this is a sheet over the lower part of the page, which stays readable and tappable above it; on a wide window it is a panel beside the pages. Holding a word opens the ayah on that word, with its meaning, transliteration and recording.
- Dark and light themes cover the pages themselves: dark paper with light ink in the dark theme (a word is a vector outline, so only the paper and the ink change) and cream paper with dark ink in the light theme.
- While an ayah is recited it is highlighted and the view follows from page to page. Every surah banner carries its own small play button that recites that surah from its first ayah.

`node tools/build-mushaf-pages.mjs all` fetches every printed page — its words, glyph code points, printed line numbers, real text and word audio — into `QuranText/MushafPages/` (around 93 MB of page fonts, a few minutes). Pass a chapter number instead to build just that chapter while developing. The fonts belong to the King Fahd Complex (served through quran.com) and are downloaded here for local development — check the [QUL](https://qul.tarteel.ai) licence before publishing.

---

## 📚 Tafseer

`index.html` shows one surah as a list to read, every ayah with the selected tafsirs and translations.

- The buttons above the list switch the usual sources with one tap; **المزيد** opens all of them, with a search by name or language.
- Tapping an ayah opens what can be done with it: listen, see it in the Mushaf, recite it, bookmark it, copy it. On a wide window these buttons are always there, and the printed page stands beside the list: each follows the other.
- On a phone the handle at the edge runs through a long surah.

---

## 🧠 Tasmee3 (recitation from memory)

`QuranHifz/memorize.html` is the third tab. It works on the printed page itself, in three steps:

- **Pick the passage** — tap its first ayah and its last one on the page, or use the page, the surah or a single ayah with one tap.
- **Recite** — the words are covered (softly blurred or fully hidden) and open one by one as they are said. After a mistake the word waits to be said again, with its first part shown as a hint; a word can also be uncovered by hand. The recitation can be paused and taken up again.
- **Review** — how much came from memory, and the words to go back to: said again after a mistake, uncovered, or with a remark on the pronunciation, each with its recording. One button repeats only the ayahs with mistakes, another opens the next passage.

- **How the matching works** — the verse text is known in advance, so the page never has to transcribe you perfectly: `memorize-core.js` folds the expected words and the recognised ones to diacritic-free Arabic, scores word pairs with the Levenshtein distance and aligns the heard sequence to the text with a modified Needleman-Wunsch pass (the approach Tarteel-style recitation trackers use). An omitted word becomes "unclear", a wrong word is shown together with what was heard, and a jump to another place in the range is found with a full-range search. When a recognizer blurs the ending or the article of a right word («الصالحات» heard as «الصالحين» or «صالحه») the word still settles — dotted underline and a note naming what was heard — so a wrong ending stays visible and a right recitation is never refused for a guessed ending. A letter replaced, dropped or added is a different word, though — «أنعمت» heard as «أنقمت»، «مالك» as «مالكم» — and is treated as a mistake, never accepted: apart from the alef spellings and the ending rescue above, matching is exact. `node QuranHifz/tools/test-memorize-core.mjs` runs the fixture scenarios — skipped words, wrong words, repeats, jumps, noise — without a browser.
- **Speech recognition** — live listening runs fully on-device, offline after the one-time model download, with the phoneme engine as the default and the compact FastConformer **int8** build (WebAssembly — `QuranHifz/ort-nemo-asr.js`) as the word-recognition alternative offered in the settings. The newer **v8** CTC exports (from `Muno459/fastconformer-quran`; NPL-1.1 — non-commercial, weights are gated) remain in the codebase as dormant code, still fetched by `node QuranHifz/tools/fetch-asr-models.mjs` once the license is accepted, and they carry the upstream `tajweed/` module — the 27-rule tajweed engine, GOP and pronunciation-head scorers — as reference for the planned in-browser tajweed pass, and the same pipeline now runs in the browser: `QuranHifz/quran-gop.js` force-aligns the expected uthmani words against the model's own log-probabilities (blank-interleaved CTC trellis, the upstream formulas) and grades every reference word with per-token GOP margins. Tokenization is an exact offline precompute (`word-ids.json` — this vocabulary's SentencePiece BPE cannot be replayed from piece scores alone, so every Quran word's ids are baked from the real tokenizer, word-independent since no piece spans a space). Calibration on canonical reciter audio showed the raw margins still mix in token-segmentation artefacts (the model's natural pieces differ from the reference spelling on some words, giving −20-size margins on perfect recitation), so the margins travel in the transcript metadata (`meta.gopWords`) but never dot a word yet. The check that does judge a settled word is the harakat comparison in `memorize-core.js`: the short-vowel signature (fatha/damma/kasra/sukun) of what was decoded is compared with the expected word — «مَلِكْ» heard for «مَـٰلِكِ» gets the dotted «راجع النطق» note naming both vowel reads — and it measured zero false alarms on canonical recitation. The phoneme checker ships **Quran-Lab/zipformer_p-arabic-v3.1** (NPL-1.2 — no-profit, weights gated) in two exports chosen in the settings: **int8** (default) and **fp32** (~263 MB); its `tokens.txt` is the same 250-unit alphabet our canonical tables were built for, so the tables and the whole comparison pipeline serve both exports. The worker loads them from the site when present and falls back to the project mirror on Hugging Face otherwise (the `voidwaveDev/phoneme-v3` repo — GitHub cannot host the larger exports). Each export feeds the card's exact kaldi fbank (mel 20–7600, centred `snip_edges=False` frames) and carries a per-unit confidence margin (`margin_peak`: peak probability minus the runner-up at the unit's peak frame). Measured on the repository's own hostile clips, v3 corrects every documented base-model error — Sudais 1:4 «مَ اا لِ كِ» (base: «لَ اا لِ كِ»), Sudais 1:6 «صصِ رَ اا طَ» (base: «حِ رَ اا طَ»), Maher 1:7 «غَ ي رِ … غ ضُ … ضضَ اااااا» (base blurred غ/ض), and the full basmala tail. Automatic tajweed feedback can be wrong and does not replace a qualified teacher. If the fp32 file is absent the checker falls back to int8 automatically. The default engine, the phoneme zipformer (`QuranHifz/phoneme-asr-worker.js`), hears the sound units themselves and drives the tracking by aligning them with the canonical phoneme tables in `QuranText/QuranPhonemes/` (built from the MIT `quran-transcript`), flagging vowel, shadda and wrong-letter deviations on the words.
- **Without a microphone** — «بلا ميكروفون», in any browser and offline: recite and uncover the words yourself, ayah by ayah or word by word, and tap the ones you got wrong; they are in the review at the end.
- **Settings** — how the words are covered, what happens after a mistake (the first part of the word is shown, or only a notice), how it listens (sound by sound, the default, in two model sizes, or word by word with FastConformer int8) and whether the page follows; all kept in `localStorage` under `quran-memorize`.

---

## 📲 Install as an app (PWA)

The site is a Progressive Web App: open it in Chrome, Edge or Safari and choose **Install** (or **Add to Home Screen**) to keep it as a standalone app with its own icon. Chromium browsers on Android and desktop also show a **تثبيت التطبيق** button in the settings once the browser offers the installation.

- `manifest.webmanifest` declares the app (name, colours, icons). The icons in `icons/` are rendered by `tools/icon.html` — open it in the browser and screenshot it at each size when they need to change.
- `sw.js` caches the app shell up front, then the Quran text, Mushaf page data, fonts and sound tables on demand, so whatever has been read once keeps working offline. Going from one page of the app to another is answered from that copy at once and refreshed behind the scenes. The recitations live on another host, outside the worker's scope, so the pages themselves cache and serve them (`audio.js`). Data and audio each have their own byte budget (150 MB, oldest files evicted first); files downloaded on purpose are pinned and never evicted.
- `pwa.js` registers the worker and adds the install button; `downloads.js` adds the downloads to the settings, which fill the caches with everything the app needs, so the installed app works with no network at all. It also works in a normal tab, since both share the same caches.

Deploying works as usual (copy the folder): the browser picks new files up on the next visit, and a hard reload (Ctrl+Shift+R) re-fetches everything and refreshes the caches. When a file of the app is added, removed or renamed, change the list in `sw.js` and bump its `VERSION`; `node tools/check-app.mjs` notices one that is missing.

---

<div dir="rtl">

# بالعربية

<div align="center">

## بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْم

</div>

تطبيق ويب مجاني ومفتوح لقراءة القرآن الكريم والاستماع إليه: النص القرآني كاملًا بالرسم العثماني، مع التفاسير والترجمات المتعددة، والتلاوة آية بآية بعدة قرّاء، وبحث سريع، ووضع ليلي/نهاري، وواجهة عربية متجاوبة بالكامل.

## ✨ المزايا

- 📖 **نص القرآن كامل** — بالرسم العثماني للقراءة، ونسخة مُجرّدة من التشكيل لأغراض البحث.
- 🗂️ **ثلاث صفحات وموضع واحد** — **المصحف** و**التفسير** و**التسميع** يجمعها شريط واحد. تنتقل معك الآية التي أنت عندها والقارئ والتلاوة الجارية من صفحة إلى أخرى، ويفتح التطبيق حيث تركته.
- 👆 **اضغط الآية** — يظهر تفسيرها وترجماتها وكلماتها بجانب الصفحة، ومعها الاستماع والتسميع والعلامة والنسخ بضغطة واحدة.
- 📚 **مصادر متعددة** — ٣ تفاسير و٩٩ ترجمة في ٤٣ لغة. المصادر المعتادة تُبدَّل بضغطة فوق القائمة، والبقية تجدها بالاسم أو اللغة؛ ويظهر لكل آية قسم لكل مصدر محدَّد، التفاسير أولًا، بترتيب اختيارك.
- 🎧 **تلاوة آية بآية** — عدة قرّاء، لأي آية أو مقطع أو سورة، مع تشغيل متواصل ينتقل تلقائيًا بين الآيات والسور.
- 🧠 **التسميع** — اضغط أول آية وآخر آية من المقطع على الصفحة ثم اتلُ من حفظك: تُغطّى كلماته وتنكشف كلمةً كلمة مع تلاوتك، والكلمة الخطأ تنتظر أن تعيدها. يجري الاستماع على جهازك نفسه (لا يُرفع صوتك إلى أي مكان)، ويمكن التسميع باليد بلا ميكروفون. وفي الختام تجد الكلمات التي تحتاج إلى مراجعة.
- 🔍 **خانة واحدة تصل بها إلى أي موضع** — سورة، أو صفحة، أو `١٨:١٠`، أو جزء، أو كلمات من آية (من ثلاثة أحرف فأكثر، وتُعرض النتائج على دفعات ليبقى البحث سريعًا).
- 🔖 **العلامات** — احفظ أي آية لتعود إليها من المكان نفسه.
- 🎲 **آية عشوائية / سورة عشوائية** — انتقل إلى موضع عشوائي من القرآن بضغطة واحدة.
- 🌙 **الوضع الليلي والنهاري** — مع تذكّر اختيارك بين الزيارات.
- 🌐 **متجاوب ودعم كامل للعربية** — صُمِّم للعربية أولًا: شريط سفلي ولوحات على الجوال، وصفحتان متقابلتان ولوحات جانبية على الحاسوب.
- ⬇️ **التنزيل للعمل بلا إنترنت** — من الإعدادات تحفظ المحتوى كله (النصوص والتفاسير وصفحات المصحف الـ٦٠٤ بخطوطها، نحو ١٢٦ ميغابايت) أو تلاوة قارئ كاملة (من ٥٦٧ ميغابايت إلى ١٫٤ غيغابايت). ويمكن إيقاف التنزيل واستئنافه، وحذفه لاستعادة المساحة.
- 🚀 **سريع وثابت** — بدون خطوات بناء ولا خوادم؛ تُقدَّم الملفات كما هي، وتُحمَّل ملفات التفاسير والترجمات عند اختيارها فقط.

## 📦 المصادر والشكر

هذا المشروع ما كان ليوجد لولا هذه الموارد المجانية القيّمة:

| المحتوى | المصدر |
| --- | --- |
| النص القرآني (العثماني والمبسّط) والتفاسير والترجمات | [Tanzil.net](https://tanzil.net/) |
| ملفات التلاوة الصوتية | [VerseByVerseQuran.com](https://www.versebyversequran.com/) |

يُرجى دعم الموقعين والالتزام بشروط الاستخدام الخاصة بهما عند إعادة استخدام محتواهما.

## 🆓 مجاني للاستخدام

هذا المستودع **مجاني للاستخدام** — يمكنك قراءته والتعلّم منه ونسخه وتعديله واستخدامه في مشاريعك الشخصية أو التجارية.

أما النص القرآني والترجمات والتفاسير وملفات التلاوة فهي ملك لمصادرها ([Tanzil.net](https://tanzil.net/) و[VerseByVerseQuran.com](https://www.versebyversequran.com/)) وتخضع لشروط الاستخدام الخاصة بها.

> أُسألُكم الدعاء 🤲

## 🚀 التشغيل محليًا

يعتمد التطبيق على `fetch()` لتحميل بياناته، لذا يجب تقديمه عبر HTTP (فتح `index.html` مباشرة عبر `file://` لن يعمل).

```bash
node tools/serve.js        # المنفذ الافتراضي 8123
node tools/serve.js 3000   # منفذ مخصص
```

ثم افتح http://localhost:8123/.

## 📁 هيكل المشروع

```
index2.html وmushaf.js              # المصحف (٦٠٤ صفحات في تمرير واحد)، وبه يفتح التطبيق
index.html وtafseer.js              # التفسير (السورة قائمةً مع المصادر المختارة)
QuranHifz/                          # التسميع ومحرّكات الاستماع وأدوات التطوير
  memorize.html                     # الصفحة: اختر مقطعًا واتلُه فتنكشف كلماته
  tasmee.js                         # منطقها: المقطع والكلمات المغطاة والأخطاء والنتيجة
  ear.js                            # الميكروفون والمتعرّفات: أي الكلمات قيلت الآن
  memorize-core.js                  # منطق المطابقة الصافي (التطبيع والموازنة والمتابعة)
  phoneme-check.js                  # مقارنة الأصوات المسموعة بأصوات النص
  phoneme-asr-worker.js             # المتعرّف على الأصوات (الافتراضي)
  memorize-asr.js                   # الميكروفون والمتعرّف على الكلمات كاملة
  ort-nemo-asr.js, …-worker.js      # ذلك المتعرّف (FastConformer int8)
  quran-gop.js                      # درجة الثقة بالكلمة بالمحاذاة الإجبارية
  memorize-asr-worker.js            # محرّك سابق (Whisper) لا يستعمله التطبيق
  tools/                            # أدوات التطوير: اختبارات المطابقة وبناء الجداول والنماذج
app.css                             # مظهر الصفحات الثلاث في الوضعين
book.js                             # مشترك: السور والصفحات والأجزاء والنصوص والبحث
shell.js                            # مشترك: الشريط وشاشة الانتقال والإعدادات والعلامات والأيقونات
library.js                          # مشترك: التفاسير والترجمات ولوحة اختيارها
player.js                           # مشترك: التلاوة وأزرارها
page-view.js                        # مشترك: الصفحات المطبوعة (الرسوم والأسطر والتمرير والإبراز)
audio.js                            # مشترك: مصدر ملفات التلاوة وحفظها
downloads.js                        # مشترك: تنزيل المحتوى أو تلاوة قارئ للعمل دون اتصال
resume.js                           # مشترك: الصفحة والموضع الذي يُرجَع إليه
pwa.js                              # تسجيل عامل الخدمة وزر التثبيت
sw.js                               # عامل الخدمة: التخزين للعمل دون اتصال
manifest.webmanifest                # ملف تعريف التطبيق (الاسم والألوان والأيقونات)
icons/                              # أيقونات التطبيق (التثبيت والشاشة الرئيسية)
QuranText/
  Quran/                            # ملفات نص القرآن من Tanzil
  Arabic-Tafsir/                    # التفاسير العربية
  English-Translation/              # الترجمات الإنجليزية
  Translations/                     # الترجمات ببقية اللغات
  catalog.json                      # فهرس التفاسير والترجمات المتاحة
  MushafPages/                      # بيانات كل صفحة (الكلمات ورموز الخطوط والأسطر)
  QuranPhonemes/                    # أصوات كل كلمة، للتسميع
flags/                              # صور الأعلام بجانب كل مصدر
fonts/                              # خط عثماني حفص
fonts/mushaf/                       # خطوط صفحات المصحف وترويسات أسماء السور
tools/
  serve.js                          # خادم محلي للتطوير
  check-app.mjs                     # يفحص الملفات التي يعتمد عليها التطبيق ونسخته المحفوظة
  download-tanzil-translations.ps1  # تنزيل/تحديث التفاسير والترجمات
  build-reciter-list.ps1            # إعادة بناء reciters.json لمجلد الصوت (../QuranAudio)
  build-mushaf-pages.mjs            # بناء بيانات صفحات المصحف وخطوطها
  build-verse-pages.mjs             # فهرس الآية وصفحتها، من ملفات الصفحات بلا شبكة
  icon.html                         # توليد أيقونات التطبيق (فتحها في المتصفح)
```

ملفات التلاوة ليست في هذا المستودع: تُقدَّم من `https://audio.3lm.org/` وفيه `reciters.json` ومجلد لكل قارئ (`<السورة><الآية>.mp3` مثل `002255.mp3`). ولتشغيل ملفات محلية بدلًا منها اضبط `window.QURAN_AUDIO_BASE = '/QuranAudio/'` قبل تحميل `audio.js`، فيخدم `tools/serve.js` المجلد `../QuranAudio` على هذا المسار.

## 🧭 شريط واحد للصفحات الثلاث

- **الصفحات** — المصحف والتفسير والتسميع: شريط أسفل الشاشة على الجوال، وأعلاها على النوافذ الواسعة. وكل صفحة تفتح على الآية التي كنت عندها.
- **العنوان** — الزر الذي يحمل اسم السورة والصفحة يفتح شاشة الانتقال: خانة واحدة لسورة أو صفحة أو آية أو كلمات، وتحتها السور والآيات والأجزاء والعلامات، ومعها العودة إلى الموضع الذي تركته عند آخر انتقال.
- **زر التشغيل** — يتلو الآية التي اخترتها، أو أول آية ظاهرة. وتستمر التلاوة وأنت تنتقل بين الصفحات، وتُفتتح كل سورة ببسملتها (ولا بسملة لسورة التوبة)، ويُتخطّى الملف المفقود مع تنبيه.
- **الإعدادات** — المظهر وحجم خط التفسير والقارئ والتلاوة المتواصلة والتنزيلات والتثبيت.

ويتذكّر `resume.js` آخر صفحة استُعملت والموضع فيها، فيعود التطبيق المثبّت وإعادة التحميل إلى السطر نفسه.

## 📖 المصحف

`index2.html` يرسم القرآن كما في المصحف المطبوع — الصفحات الـ٦٠٤ كلها في تمرير واحد لا ينتهي — بالطريقة نفسها التي يستخدمها quran.com:

- كل **كلمة** رسم متجهي واحد من خط الصفحة (`fonts/mushaf/p<page>.woff2`)، فيكون الرسم في شكله المطبوع تمامًا وتبقى الصفحة خفيفة كالنص العادي.
- تُوزَّع كلمات كل سطر مطبوع على عرض الصفحة كاملًا، فينكسر النص حيث ينكسر في المطبوع (١٥ سطرًا للصفحة، يشغل سطران منها ترويسة السورة)، وحجم الرسم يتبع نسبة الصفحة في المطبوع فتتساوى صفحات القرآن في التنسيق.
- النص العثماني الحقيقي محفوظ خلف كل رسمة: يقف التحديد عند حدود الكلمة، وعند النسخ تُستبدل الرسوم بالكلمات الحقيقية — فتحصل على `ٱلْحَمْدُ لِلَّهِ ٱلَّذِىٓ أَنزَلَ` لا على رموز الخط.
- التمرير متصل في الاتجاهين، على الحاسوب والجوال: لا تُرسم الصفحة إلا وهي قريبة من نافذة العرض، فحمل المصحف كاملًا في تمرير واحد لا يستهلك ذاكرة إضافية. وإذا اتسعت النافذة وقفت صفحتان متقابلتان، وتقلبهما أسهم لوحة المفاتيح.
- **الضغط على الآية** يفتحها: التفسير والترجمة والكلمات، ومعها الاستماع والتسميع والعلامة والنسخ. وهي على الجوال لوحة فوق أسفل الصفحة تبقى الصفحة فوقها مقروءة وقابلة للضغط، وعلى النوافذ الواسعة لوحة بجانب الصفحتين. والضغط المطوّل على كلمة يفتح الآية عند تلك الكلمة بمعناها ونقلها الصوتي وتلاوتها.
- الوضع الليلي والنهاري يشمل الصفحات نفسها: ورق داكن بحبر فاتح في الوضع الليلي (الكلمة رسم متجهي، فلا يتغير إلا الورق والحبر)، وورق كريمي بحبر داكن في الوضع النهاري.
- تُبرز الآية الجارية أثناء التلاوة ويتابعها العرض من صفحة إلى صفحة، وفي ترويسة كل سورة زر صغير يتلوها من أولها.

يبني الأمر `node tools/build-mushaf-pages.mjs all` كل الصفحات المطبوعة — كلماتها ورموز خطوطها وأرقام أسطرها ونصها الحقيقي وصوتها — في `QuranText/MushafPages/` (نحو ٩٣ ميغابايت من خطوط الصفحات، في بضع دقائق). ويمكن تمرير رقم سورة لبناء سورة واحدة أثناء التطوير. هذه الخطوط ملك لمجمّع الملك فهد (تُقدَّم عبر quran.com)، ونُزِّلت هنا للتجربة المحلية — فراجع رخصة [QUL](https://qul.tarteel.ai) قبل النشر.

## 📚 التفسير

`index.html` يعرض السورة قائمةً للقراءة، ومع كل آية التفاسير والترجمات المختارة.

- الأزرار فوق القائمة تبدّل المصادر المعتادة بضغطة، و**المزيد** يفتح المصادر كلها مع بحث بالاسم أو اللغة.
- الضغط على الآية يفتح ما يمكن عمله بها: الاستماع، وفتحها في المصحف، والتسميع، والعلامة، والنسخ. وعلى النوافذ الواسعة تبقى هذه الأزرار ظاهرة، وتقف الصفحة المطبوعة بجانب القائمة ويتبع كلٌّ منهما الآخر.
- وعلى الجوال مقبض عند الحافة يجري بك في السور الطويلة.

## 🧠 التسميع

`QuranHifz/memorize.html` هي الصفحة الثالثة، وتعمل على الصفحة المطبوعة نفسها في ثلاث خطوات:

- **اختيار المقطع** — اضغط أول آية وآخر آية على الصفحة، أو اختر الصفحة كلها أو السورة كلها أو آية وحدها بضغطة.
- **التلاوة** — تُغطّى الكلمات (بضباب خفيف أو إخفاء كامل) وتنكشف كلمةً كلمة مع تلاوتك. وبعد الخطأ تنتظر الكلمة أن تعيدها وأولها ظاهر لك، ويمكن كشف أي كلمة باليد. وتستطيع إيقاف التسميع مؤقتًا ثم متابعته.
- **المراجعة** — كم كلمة كانت من حفظك، والكلمات التي تعود إليها: ما أعدته بعد خطأ، وما كشفته، وما عليه ملاحظة في النطق، ومع كل كلمة تلاوتها. وزر يعيد الآيات التي تعثرت فيها وحدها، وآخر يفتح المقطع التالي.

- **كيف تُطابَق الكلمات** — النص معروف مسبقًا، فلا حاجة إلى نسخ صوتي مثالي: يوحّد `memorize-core.js` الكلمات المتوقعة والكلمات المسموعة إلى عربية بلا تشكيل، ويقيس التشابه بمسافة ليفنشتاين، ثم يوازن التسلسل المسموع مع النص بخوارزمية نيدلمان-فونش معدّلة (الطريقة نفسها التي تستخدمها تطبيقات متابعة التلاوة). الكلمة المتروكة تُعلَّم «غير مؤكدة»، والكلمة الخطأ تُعرض مع ما سُمع، والانتقال إلى موضع آخر يُكتشف ببحث في النطاق كاملًا. وإذا التبس على المتعرّف نهاية كلمة صحيحة أو أداة تعريفها («الصالحات» سُمعت «الصالحين» أو «صالحه») قُبلت الكلمة مع خط منقّط وتنبيه يذكر ما سُمع لمراجعة النهاية — فتبقى النهاية الخطأ ظاهرة، ولا تُرفض تلاوة صحيحة بسبب تخمين المتعرّف. أما استبدال حرف أو حذفه أو زيادته («أنعمت» سُمعت «أنقمت»، «مالك» سُمعت «مالكم») فالكلمة به مختلفة — تُعدّ خطأً ولا تُقبل أبدًا؛ فما عدا قواعد كتابة الألف وإنقاذ النهاية أعلاه، المطابقة تامة. واختبارات `node QuranHifz/tools/test-memorize-core.mjs` تغطي هذه الحالات كلها دون متصفح.
- **التعرّف على الصوت** — الاستماع المباشر يجري على الجهاز بالكامل، ويعمل دون اتصال بعد التنزيل الأول للنموذج، ومحرّك **الفونيمات** هو الافتراضي، مع بناء **FastConformer int8** المدمج (‏WebAssembly — `QuranHifz/ort-nemo-asr.js`) كبديل لتعرّف الكلمات في الإعدادات. وتبقى نسختا **v8** بتقنية CTC (من `Muno459/fastconformer-quran`؛ رخصة NPL-1.1 غير تجارية والأوزان محجوبة) في الشيفرة كمسار خامل يجلبه `node QuranHifz/tools/fetch-asr-models.mjs` بعد قبول الرخصة، وتحمل وحدة `tajweed/` الأصلية — محرك الأحكام السبعة والعشرين ودرجات GOP ومُقيّم رأس النطق — مرجعًا لفحص التجويد المرتقب داخل المتصفح. وتعمل معالجة التجويد نفسها داخل المتصفح: `QuranHifz/quran-gop.js` يُلزم الكلمات العثمانية المتوقعة بالمحاذاة الإجبارية مع مخرجات النموذج (شبكة CTC بالصيغ المرجعية نفسها) ويمنح كل كلمة هامش ثقة لكل رمز (GOP)، مع جدول تقطيع مُعدّ سلفًا بدقة كاملة لكل كلمة قرآنية (`word-ids.json`؛ تقطيع BPE لهذه المفردات لا يمكن إعادة بنائه من درجات القطع وحدها). القياس على تلاوات صحيحة أظهر أن الهوامش الخام تخالطها آثار اختلاف في تقطيع الرموز — قطع النموذج الطبيعية تختلف عن هجاء المرجع في بعض الكلمات فتُعطي هوامش بحجم ‎−20‎ رغم صحة التلاوة — لذلك تُرسَل الهوامش ضمن بيانات التفريغ (`meta.gopWords`) دون تعليم أي كلمة حاليًا. أما الفحص الذي يحكم فعلًا على الكلمة المُثبتة فهو مقارنة الحركات في `memorize-core.js`: يُقارَن توقيع الحركات القصيرة (فتحة/ضمة/كسرة/سكون) لما فُهم بالكلمة المتوقعة — «مَلِكْ» بدل «مَـٰلِكِ» تُعلَّم بنقطة «راجع النطق» مع بيان الحركتين — ولم يُسجَّل أي إنذار خاطئ على التلاوات الصحيحة. ويشتغل مدقّق الفونيمات بـ**Quran-Lab/zipformer_p-arabic-v3.1** (رخصة NPL-1.2 غير ربحية والأوزان خلف موافقة) بنسختين يختارهما الإعداد: **int8** (الافتراضية) و**fp32** (‏~٢٦٣ م.ب)؛ وجدول الرموز واحد (٢٥٠ وحدة) وهو نفسه الذي بُنيت عليه الجداول المرجعية. ويُحمّل العامل النموذج من الموقع إن كان موجودًا، وإلا رجع إلى مرآة المشروع على Hugging Face (مستودع `voidwaveDev/phoneme-v3` — فGitHub لا يحتمل النسخ الكبيرة). مسار v3 يغذّي النموذج بالواجهة الصوتية الموصى بها حرفيًا (‏kaldi fbank بمدى 20–٧٦٠٠ هرتز وإطارات موسّطة `snip_edges=False`)، ويحمل كل رمز هامش ثقة (`margin_peak`: احتمال الذروة ناقص الوصيف). القياس على الملفات العدائية نفسها: v3 يصحّح كل أخطاء النموذج الأساسي الموثّقة — «مَ اا لِ كِ» عند السديس ١:٤ (كانت «لَ اا لِ كِ»)، و«صصِ رَ اا طَ» عند السديس ١:٦ (كانت «حِ رَ اا طَ»)، و«غَ ي رِ … غ ضُ … ضضَ اااااا» عند ماهر ١:٧، وخاتمة البسملة كاملة. التقييم الآلي للتجويد قد يخطئ ولا يغني عن معلّم متقن، وعند غياب ملف fp32 يعود المدقّق إلى نسخة int8 تلقائيًا.
- **بلا ميكروفون** — في أي متصفح ودون اتصال: اتلُ واكشف الكلمات بنفسك آيةً آية أو كلمةً كلمة، واضغط الكلمات التي أخطأت فيها لتجدها في المراجعة عند الختام.
- **الخيارات** — كيف تُغطّى الكلمات، وما يحدث بعد الخطأ (يظهر أول الكلمة، أو تنبيه فقط)، وطريقة الاستماع (صوتًا صوتًا وهي الافتراضية بحجمين للنموذج، أو كلمةً كلمة بمحرّك FastConformer int8)، ومتابعة الصفحة للتلاوة؛ وتُحفظ في `localStorage` تحت `quran-memorize`.

## 📲 تثبيت التطبيق (PWA)

الموقع تطبيق ويب تقدّمي (PWA): افتحه في Chrome أو Edge أو Safari واختر **تثبيت** أو **إضافة إلى الشاشة الرئيسية** ليصبح تطبيقًا مستقلًا بأيقونته الخاصة. وفي متصفحات Chromium على أندرويد وسطح المكتب يظهر زر **تثبيت التطبيق** في الإعدادات عند توفّر التثبيت.

- `manifest.webmanifest` يعرّف التطبيق (الاسم والألوان والأيقونات)، والأيقونات في `icons/` مولَّدة من `tools/icon.html` (صفحة تُفتح في المتصفح وتُلتقط لها لقطات بأحجام مختلفة).
- `sw.js` يخزّن هيكل التطبيق مقدمًا، ويخزّن عند الطلب نص القرآن وبيانات المصحف وخطوطه وجداول الأصوات، فيبقى ما قُرئ يعمل دون اتصال. والانتقال بين صفحات التطبيق يُجاب فورًا من هذه النسخة ثم تُحدَّث في الخلفية. أما ملفات التلاوة فعلى خادم آخر خارج نطاق عامل الخدمة، فتحفظها الصفحات نفسها وتقرأ منها (`audio.js`). ولكل نوع سقف بالبايت (١٥٠ ميغابايت للبيانات و١٥٠ للتلاوة، والأقدم يُحذف أولًا)، وما نُزِّل عمدًا مثبّت لا يُحذف.
- `pwa.js` يسجّل عامل الخدمة ويضيف زر التثبيت، و`downloads.js` يضيف التنزيلات إلى الإعدادات فتملأ المخزون بكل ما يحتاجه التطبيق ليعمل بلا شبكة، مثبّتًا كان أو في نافذة المتصفح.

النشر كالمعتاد (نسخ المجلد)، والمتصفح يلتقط الملفات الجديدة في أول زيارة تالية، وإعادة التحميل القوية (Ctrl+Shift+R) تجلب كل شيء من الشبكة وتحدّث المخزون. وعند إضافة ملف إلى التطبيق أو حذفه أو تغيير اسمه عدّل القائمة في `sw.js` وارفع `VERSION`، ويتنبّه `node tools/check-app.mjs` إلى الملف الناقص.

## 🤲 دعاء

نسأل الله أن ينفع بهذا العمل، وأن يجعله خالصًا لوجهه الكريم، وأن يجزى خيرًا كل من ساهم في توفير النص القرآني والتفاسير والترجمات وملفات التلاوة المجانية.

</div>
