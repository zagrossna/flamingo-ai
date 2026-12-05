# 🦩 Flamingo AI

سایت تولید تصویر با پرامپت، با صحنه‌ی سه‌بعدی یخی ساخته‌شده با [three.js](https://threejs.org/).

- تولید تصویر از متن (از طریق Pollinations، با کلید API سمت سرور)
- انتخاب سبک، ابعاد و مدل
- تاریخچه‌ی تصاویر ساخته‌شده (در مرورگر)
- دوربین سه‌بعدی که با اسکرول حرکت می‌کند

## کلید API (لازم)

1. یک کلید مخفی (`sk_...`) از https://enter.pollinations.ai/keys بگیرید.
2. **Vercel:** Project → Settings → Environment Variables → `POLLINATIONS_KEY` = کلید → Redeploy.
3. **لوکال:** فایل `.env` بسازید (از روی `.env.example`) و کلید را داخلش بگذارید.

بدون کلید، سایت از endpoint رایگان و ناشناس استفاده می‌کند که معمولاً شلوغ است یا رد می‌کند.

## اجرا

```bash
npm install
npm run dev
```

## دیپلوی

روی Vercel با فریم‌ورک **Vite** خودکار شناسایی می‌شود. تابع سرور در `api/image.js` است.
