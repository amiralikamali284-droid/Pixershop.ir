# راهنمای انتشار و دیپلوی PIXERSHOP روی GitHub Pages

فروشگاه PIXERSHOP به‌گونه‌ای پیکربندی شده که با یک دستور `npm run build` خروجی کاملاً ایستا (Static Bundle) در پوشه `dist/` می‌سازد و با `base: './'` در فایل `vite.config.ts` بدون مشکل در زیرمسیرهایی مثل `https://amiralikamali284-droid.github.io/Pixershop/` اجرا می‌شود.

---

## ۱. ساخت فایل نهایی (`dist/`)
در ترمینال داخل پوشه پروژه اجرا کنید:
```bash
npm install
npm run build
```
پس از اتمام، تمام فایل‌های آماده انتشار داخل پوشه `dist/` ساخته می‌شوند (شامل `index.html` و فایل‌های جاوااسکریپت ماژولار متصل به Firebase).

---

## ۲. روش‌های انتشار روی GitHub Pages

### روش اول: انتشار خودکار با GitHub Actions (پیشنهادی)
در مخزن GitHub خود فایل `.github/workflows/deploy.yml` را با محتوای زیر بسازید:

```yaml
name: Deploy PIXERSHOP to GitHub Pages

on:
  push:
    branches: ["main"]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

سپس در تنظیمات مخزن GitHub:
1. به **Settings → Pages** بروید.
2. در بخش **Build and deployment → Source** گزینه **GitHub Actions** را انتخاب کنید.
3. پس از هر `git push` به شاخه `main`، سایت به‌صورت خودکار بیلد و روی آدرس زیر منتشر می‌شود:
   `https://amiralikamali284-droid.github.io/Pixershop/`

### روش دوم: انتشار دستی با شاخه `gh-pages`
اگر ابزار `gh-pages` را دارید:
```bash
npm run build
npx gh-pages -d dist
```
و در تنظیمات **Settings → Pages** مخزن، شاخه `gh-pages` را به‌عنوان منبع انتخاب کنید.

---

## ۳. بررسی‌های ضروری پس از انتشار روی GitHub Pages
1. **ثبت دامنه در Firebase Authentication:**
   مطمئن شوید دامنه `amiralikamali284-droid.github.io` در بخش:
   `Firebase Console → Authentication → Settings → Authorized domains`
   اضافه شده است.
2. **آیکن‌های PWA (اختیاری):**
   اگر در نسخه قبلی فایل‌های `icon-192.png`، `icon-512.png` و `icon-maskable.png` در ریشه مخزن داشتید، آن‌ها را در پوشه `public/` پروژه قرار دهید تا هنگام `npm run build` داخل `dist/` کپی شوند.
3. **امنیت مخزن:**
   - فایل `firebase-applet-config.json` فقط شامل کلیدهای عمومی کلاینت Firebase است و انتشار آن در فرانت‌اند استاندارد و ایمن است (امنیت واقعی توسط `firestore.rules` و `storage.rules` تامین می‌شود).
   - **هرگز** فایل Service Account Key (`*.json`) مربوط به `firebase-admin` را در مخزن GitHub قرار ندهید؛ نام آن را به `.gitignore` اضافه کنید.
