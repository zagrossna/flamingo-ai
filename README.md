# 🦩 Flamingo AI

سایت تولید تصویر با پرامپت، با صحنه‌ی سه‌بعدی یخی ساخته‌شده با [three.js](https://threejs.org/).

- تولید تصویر از متن با Cloudflare Workers AI (مدل FLUX.1 schnell، توکن سمت سرور)
- انتخاب سبک و کیفیت (سریع ۴ مرحله / باکیفیت ۸ مرحله)، خروجی ۱۰۲۴×۱۰۲۴
- تاریخچه‌ی تصاویر ساخته‌شده (در مرورگر)
- دوربین سه‌بعدی که با اسکرول حرکت می‌کند

## کلید API (لازم)

1. داشبورد Cloudflare → **AI → Workers AI → REST API**: مقدار **Account ID** را بردارید و یک **Workers AI API Token** بسازید.
2. **Vercel:** Project → Settings → Environment Variables → `CF_ACCOUNT_ID` و `CF_API_TOKEN` → Redeploy.
3. **لوکال:** فایل `.env` بسازید (از روی `.env.example`) و مقدارها را داخلش بگذارید.

سهمیه‌ی رایگان روزانه‌ی Workers AI برای حدود ۱۰۰ تا ۱۷۰ تصویر در روز کافی است.

## چت‌بات (Gemini)

دکمه‌ی **Ask Flamingo** پایین صفحه یک دستیار باز می‌کند که درباره‌ی سایت توضیح می‌دهد و برای نوشتن پرامپت کمک می‌کند (`api/chat.js`، مدل `gemini-3.5-flash-lite`؛ با متغیر `GEMINI_MODEL` قابل تغییر).
برای فعال شدنش در Vercel متغیر `GEMINI_API_KEY` را اضافه کنید (کلید از aistudio.google.com → Get API key) و Redeploy کنید. بدون این کلید، چت فقط پیام «هنوز راه‌اندازی نشده» نشان می‌دهد.

## اجرا

```bash
npm install
npm run dev
```

## دیپلوی

روی Vercel با فریم‌ورک **Vite** خودکار شناسایی می‌شود. تابع سرور در `api/image.js` است.
