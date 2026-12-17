# راهنمای کامل راه‌اندازی و تنظیم Firebase برای فروشگاه PIXERSHOP

این سند مراحل کامل فعال‌سازی سرویس‌های **Firebase Authentication**، **Cloud Firestore**، **Firebase Storage** و **Custom Claims (نقش‌های مدیر)** را در کنسول Firebase توضیح می‌دهد.

---

## ۱. مشخصات پروژه متصل‌شده
فایل تنظیمات پروژه در مسیر `firebase-applet-config.json` قرار دارد:
- **Project ID:** `core-shoreline-6g33w`
- **Firestore Database ID:** `ai-studio-4359b869-36b1-4b1e-821b-325018f8cc1d`
- **Storage Bucket:** `core-shoreline-6g33w.firebasestorage.app`
- **Auth Domain:** `core-shoreline-6g33w.firebaseapp.com`

> ⚠️ **نکته مهم درباره قوانین امنیتی:** قوانین Firestore هم‌اکنون در فایل `firestore.rules` و قوانین Storage در `storage.rules` تنظیم شده‌اند. لطفاً پیش از استفاده عمومی گسترده، فایل‌های `firestore.rules` و `storage.rules` را دوباره بررسی و بازبینی کنید تا کاملاً با سیاست‌های فروشگاه شما مطابقت داشته باشند.

---

## ۲. فعال‌سازی روش‌های ورود (Authentication)
وارد [Firebase Console](https://console.firebase.google.com/) شوید، پروژه `core-shoreline-6g33w` را انتخاب کنید و به بخش **Build → Authentication** بروید:

### الف) فعال‌سازی ورود با شماره موبایل (Phone Auth)
1. در تب **Sign-in method** گزینه **Phone** را انتخاب کرده و **Enable** کنید.
2. برای تست بدون ارسال پیامک واقعی یا در حالت رایگان (Spark)، در همان صفحه بخش **Phone numbers for testing** را باز کنید و شماره آزمایشی به فرمت بین‌المللی اضافه کنید:
   - مثال شماره: `+989123456789`
   - کد آزمایشی: `123456`
3. برای ارسال پیامک واقعی OTP به شماره کاربران در ایران و جهان:
   - ارتقا به پلن **Blaze (Pay as you go)** در کنسول Firebase الزامی است (سهمیه رایگان ماهانه پیامک دارد، اما ثبت کارت ارزی برای فعال‌سازی Billing لازم است).
   - در بخش **SMS region policy** مطمئن شوید کشور **Iran (+98)** مسدود (Deny) نشده باشد.

### ب) فعال‌سازی ورود با گوگل (Google Sign-In)
1. در تب **Sign-in method** مطمئن شوید **Google** فعال است.
2. ایمیل پشتیبانی پروژه را انتخاب و ذخیره کنید (`amiralikamali284@gmail.com`).

### پ) ثبت دامنه‌های مجاز (Authorized Domains) — بسیار مهم!
در بخش **Authentication → Settings → Authorized domains**، تمام دامنه‌هایی که سایت روی آن‌ها باز می‌شود را اضافه کنید:
- `localhost` (معمولاً پیش‌فرض وجود دارد)
- `amiralikamali284-droid.github.io` (برای GitHub Pages)
- دامنه پیش‌نمایش یا دامنه اختصاصی شما

> بدون ثبت دامنه در Authorized Domains، ورود با گوگل و کد پیامکی خطای `auth/unauthorized-domain` می‌دهد.

---

## ۳. فعال‌سازی و استقرار Firebase Storage (برای عکس‌ها و ویدیوها)
تمامی عکس‌ها (حداکثر ۵ مگابایت) و ویدیوها (حداکثر ۲۵ مگابایت و ۱ دقیقه) به‌صورت مستقیم در **Firebase Storage** ذخیره می‌شوند و هرگز به شکل Base64 در Firestore قرار نمی‌گیرند.

1. در کنسول Firebase به بخش **Build → Storage** بروید و دکمه **Get started** را بزنید.
2. قوانین فایل `storage.rules` را از طریق Firebase CLI مستقر کنید (یا متن `storage.rules` را در تب **Rules** بخش Storage در کنسول جای‌گذاری و **Publish** کنید):
   ```bash
   npx firebase deploy --only storage --project core-shoreline-6g33w
   ```

---

## ۴. استقرار قوانین Firestore
قوانین `firestore.rules` برای دیتابیس اختصاصی `ai-studio-4359b869-36b1-4b1e-821b-325018f8cc1d` نوشته شده است. برای انتشار یا به‌روزرسانی دستی آن از سیستم خودتان:
```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules --project core-shoreline-6g33w
```
پیش از انتشار می‌توانید قواعد را با ESLint بررسی کنید:
```bash
npx eslint firestore.rules
```

---

## ۵. راه‌اندازی امنیت مدیران و Custom Claims (سمت سرور)
دسترسی مدیر به دو لایه متکی است:
1. **مالک اصلی و رجیستری `/admins/{uid}`:** مدیر اصلی (`amiralikamali284@gmail.com` با ایمیل تاییدشده) به‌عنوان Bootstrap Admin شناخته می‌شود و می‌تواند مدیران دیگر را از بخش **پنل مدیریت ← 🛡 مدیران و انتقال** اضافه کند.
2. **Firebase Custom Claims سمت سرور (`admin: true`):** کد کامل سمت سرور در دو فایل زیر قرار دارد:
   - `functions/index.js` (Cloud Functions: تابع `setAdminClaim`، همگام‌سازی خودکار کلکسیون `/admins` با Custom Claims و محاسبه خودکار میانگین امتیاز نظرات `aggregateProductRatings`)
   - `scripts/set-admin-claim.mjs` (اسکریپت خط فرمان برای اعطا یا لغو Custom Claim روی هر پروژه Cloud/Firebase)

### روش الف) استقرار Cloud Functions (نیازمند پلن Blaze)
```bash
cd functions
npm install
cd ..
firebase deploy --only functions --project core-shoreline-6g33w
```

### روش ب) اجرای اسکریپت مستقیم Admin SDK روی کامپیوتر شما
1. در کنسول Firebase به **Project Settings → Service accounts** بروید و روی **Generate new private key** کلیک کنید (فایل JSON را هرگز در مخزن GitHub قرار ندهید!).
2. متغیر محیطی کلید را تنظیم و اسکریپت را اجرا کنید:
   ```bash
   cd functions && npm install && cd ..
   export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account-key.json"
   node scripts/set-admin-claim.mjs grant amiralikamali284@gmail.com "امیرعلی کمالی"
   ```
3. پس از اجرا، مدیر یک‌بار از حساب خارج و دوباره وارد شود تا توکن جدید با `admin: true` دریافت کند.

---

## ۶. انتقال اطلاعات قبلی (localStorage) به Firebase
پس از ورود مدیر به پنل مدیریت:
1. وارد تب **🛡 مدیران و انتقال** شوید.
2. اگر محصولات یا تنظیمات قبلی (`ps_products`, `ps_settings`) در مرورگر شما وجود داشته باشند، تعداد آن‌ها نمایش داده می‌شود.
3. دکمه **«انتقال ایمن محصولات و تنظیمات به Firebase»** را بزنید:
   - تمام تصاویر Base64 قدیمی ابتدا به فایل واقعی در Firebase Storage تبدیل و آپلود می‌شوند.
   - تنظیمات فروشگاه، کدهای تخفیف و نظرات محصولات به Firestore منتقل می‌شوند.
   - اطلاعات قبلی مرورگر شما پاک نمی‌شوند و رمزهای عبور قدیمی مشتریان هرگز به Firestore منتقل نمی‌شوند.
