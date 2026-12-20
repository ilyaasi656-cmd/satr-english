# البنية (Architecture)

## نظرة عامة
موقع ثابت (static) يُقدَّم من خادم Freebuff. كل المحتوى في `data.js`. لا قاعدة بيانات.

## الصفحات
- `index.html` — الرئيسية.
- `stories.html`, `read.html`, `passages.html` — القصص والنصوص.
- `vocab.html`, `word.html` — المفردات.
- `listen.html` — الاستماع.
- `write.html` — الكتابة.
- `spoy.html` — صفحة إضافية.

## البيانات
- `data.js` يحتوي كل القصص، النصوص، الأسئلة، المفردات.
- `app.js` يقرأ `data.js` ويُرسم الصفحات.

## الصوت
1. صوت الجهاز (Web Speech API) — مجاني، بدون إنترنت.
2. صوت سحابي عبر `/api/tts` — `worker.js` وكيل، المفتاح `SPEECHIFY_KEY` في الخادم.
   - مسار `/api/tts` يرفض طلبات من أصل مختلف (403).

## الأنماط
- `styles.css` — داكن/فاتح، RTL، متجاوب.

## النشر
- Freebuff site: https://satr-english-8unbju.freebuff.site
- GitHub: https://github.com/ilyaasi656-cmd/satr-english (فرع `main`).