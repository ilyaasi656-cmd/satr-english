# النشر والتحديث

## قاعدة التحديث (required)

بعد كل تحديث للموقع:

1. انشر الموقع (Freebuff).
2. ادفع التغييرات إلى GitHub: `git push origin main`.
3. تحقق أن التغيير وصل (`git fetch` ثم مقارنة `HEAD` بـ `origin/main`).
4. اذكر في نهاية الرد ما تم رفعه وحالة المستودع.

## ملفات مستثناة
- `config.js` — **لا يُرفع أبدًا**.
- `_archive/` — gitignored.
- `.env` — لا يُرفع.

## تشغيل محلي
```bash
python -m http.server 5173 --bind 127.0.0.1
```