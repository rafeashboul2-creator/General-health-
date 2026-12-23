# AGENTS.md — المساعد الصحي الذكي (General-health-)

## نظرة عامة
تطبيق ويب عربي (`RTL`) للموبايل (`PWA`) لحساب السعرات والماكروز ومتابعة الماء والالتزام الشهري/السنوي، يعمل أوفلاين بالكامل بدون أي مكتبات خارجية أو `CDN`.

## هيكل الملفات
- `index.html`: التطبيق بالكامل (التصميم + الواجهة + المنطق في ملف واحد).
- `sw.js`: Service Worker للكاش أوفلاين واستقبال وتجديد إشعارات Web Push (الإصدار الحالي: `health-app-v20`).
- `manifest.json` و`icon.png` و`badge.png`: إعدادات وأيقونات تثبيت التطبيق.

## البيانات والتكاملات (ممنوع كسرها أو تغيير أسمائها)
- مفاتيح `localStorage`: `health_meals_YYYY-MM-DD`، `health_trash_YYYY-MM-DD`، `health_water_YYYY-MM-DD`، `health_monthly_log`، `health_app_goal`، `health_water_goal`، `health_app_theme`، `health_custom_api_key`، `health_app_password_hash`، `health_pass_customized`، `health_sec_*`، `health_push_*`.
- قاعدة `IndexedDB`: `health-push-meta-db` (مخزن `meta`) لمزامنة اشتراك الإشعارات مع `sw.js`.
- التكاملات الخارجية: Gemini API (تحليل الوجبات بالصور/النص/الصوت) + Cloudflare Worker للإشعارات وغرفة التحكم المخفية (تُفتح بـ 5 نقرات على «الإعدادات والسجل»).

## قواعد العمل في هذا المستودع
- التزم بقواعد `/global-rules`: خطة وموافقة قبل أي تعديل، فرع منفصل (`Branch`)، وتعديل جراحي فقط بدون مكتبات خارجية.
- عند أي تحديث يُرفع على `main`، ارفع رقم `CACHE_NAME` في `sw.js` لتحديث الكاش تلقائياً على الهواتف.
- افحص صحة JavaScript في `index.html` و`sw.js` فعلياً قبل العرض، ولا تكتب أي مفاتيح سرية داخل الكود.

## آخر حالة للمشروع
- تم دمج ورفع تحسينات استقرار إشعارات Web Push في `index.html` و`sw.js` (`health-app-v20`): حفظ التهدئة وقفل التزامن بين التبويبات في `localStorage`، جلب المفتاح العام قبل إلغاء الاشتراك، مؤشر حالة حي لزر الإشعارات، عزل كاش `health-app-*`، استخدام `event.newSubscription`، وإغلاق `IndexedDB`.
- الخطوة القادمة: تحديث `worker.js` على Cloudflare (`steep-field-be68health-push`) إلى `v16` بدون تيليجرام (رفع الحد إلى 200، `TTL` 6 ساعات، إرسال متوازي بدفعات 10، منع تكرار endpoints، توفير كتابات KV في `/api/subscribe` و`/api/meal-ping`، تنقية الجداول، وقراءة KV آمنة).
