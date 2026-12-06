# دليل النشر على منصة Render — HUMAN MEMORY AI

يوضّح هذا الدليل بنية النشر المعتمدة لمشروع **HUMAN MEMORY AI** على **Render** باستخدام [render.yaml](file:///d:/مشاريع/HUMAN%20MEMORY%20AI/render.yaml) مع قاعدة بيانات **PostgreSQL**، دون تعديل التصميم أو تخزين أي أسرار داخل GitHub.

---

## 1. البنية المعمارية على Render

يُقسّم المشروع تلقائيًا عبر `render.yaml` إلى 3 موارد مترابطة في منطقة `frankfurt`:

1. **`human-memory-db` (Render Managed PostgreSQL 16):**
   - يخزن جميع الجداول الـ 16 ويدعم `pgvector` و`JSONB` مع تهيئة تلقائية للبيانات الأولية عند إقلاع الخادم.
2. **`human-memory-ai-api-2026` (Python 3.12 Web Service):**
   - تشغيل FastAPI عبر `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   - يستقبل `DATABASE_URL` تلقائيًا من `human-memory-db` عبر `fromDatabase` مع تحويل تلقائي لصيغة `postgres://` إلى `postgresql+psycopg://`.
   - يولّد `JWT_SECRET_KEY` تلقائيًا وبشكل آمن عبر `generateValue: true`.
   - نقطة فحص الصحة: `GET /api/health` (تتحقق من اتصال قاعدة البيانات أيضًا).
3. **`human-memory-ai-web-2026` (Static Site):**
   - يبني تطبيق React + Vite (`npm ci && npm run build`) داخل `frontend/` وينشر مجلد `dist/`.
   - يتصل بعنوان الخادم الخلفي عبر متغير `VITE_API_BASE_URL` (`https://human-memory-ai-api-2026.onrender.com`).
   - يضم قاعدة Rewrite (`/* -> /index.html`) لضمان عمل جميع مسارات React Router عند التحديث المباشر.

---

## 2. خطوات النشر من لوحة Render (Blueprint)

1. سجّل الدخول إلى [https://dashboard.render.com](https://dashboard.render.com) واربط حساب GitHub الخاص بك.
2. اختر **New +** ← **Blueprint**.
3. اختر مستودعك: `salem-aljabri/HUMAN-MEMORY-AI` على فرع `main`.
4. سيتعرف Render تلقائيًا على ملف `render.yaml` ويعرض الموارد الثلاثة (`human-memory-db`، `human-memory-api`، `human-memory-web`).
5. في خانة المتغيرات الاختيارية (`AI_API_KEY` المحدد بـ `sync: false`):
   - اتركه فارغًا للتشغيل الفوري في **Demo Mode**، أو أدخل مفتاح OpenAI/Compatible API وغيّر `AI_PROVIDER` إلى `openai` إذا رغبت بتشغيل المزود الخارجي.
   - **لا تضع أي مفتاح API أو كلمة مرور داخل GitHub.**
6. اضغط **Apply** وانتظر اكتمال بناء الخدمات الثلاث.

---

## 3. ملاحظة حول CORS والروابط

- تم ضبط `CORS_ORIGIN_REGEX=^https://human-memory-ai-web-2026.*\.onrender\.com$` في `render.yaml` لقبول رابط الواجهة تلقائيًا.
- إذا أضاف Render لاحقًا لاحقة عشوائية لرابط الـ Backend (غير `https://human-memory-ai-api-2026.onrender.com`)، حدّث `VITE_API_BASE_URL` في إعدادات خدمة الواجهة ثم اختر **Manual Deploy**.
- إذا قمت بتغيير اسم خدمة الواجهة أو ربطت نطاقًا مخصصًا (Custom Domain)، أضف الرابط الجديد إلى متغير `CORS_ORIGINS` في إعدادات خدمة الخلفية.

---

## 4. نقل بيانات SQLite المحلية إلى PostgreSQL (اختياري)

عند أول تشغيل على Render، ينشئ النظام الجداول ويهيئ البيانات التجريبية (الحسابات التجريبية والخبرات الاصطناعية الـ 10+1 والأسئلة المرجعية) تلقائيًا.  
أما إذا كان لديك خبرات إضافية محفوظة محليًا في `backend/human_memory.db` وتريد نسخها إلى قاعدة PostgreSQL على Render دون حذف أي بيانات:

```powershell
cd "d:\مشاريع\HUMAN MEMORY AI"
.\backend\.venv\Scripts\python.exe database\migrate_sqlite_to_postgres.py --target-url "EXTERNAL_DATABASE_URL_FROM_RENDER"
```

---

## 5. قائمة التحقق بعد النشر

1. افتح رابط `human-memory-api` على `/api/health` وتأكد من ظهور `"status": "ok"` و`"database": "ok"` و`"dialect": "postgresql"`.
2. افتح رابط `human-memory-web` واضغط **`Explore Demo — تجربة فورية للمحكّمين`**.
3. اختبر:
   - تسجيل الدخول والتسجيل الجديد (`/login`).
   - تسجيل خبرة جديدة واستخدام التسجيل أو الرفع الصوتي (`/capture`).
   - مراجعة واعتماد الخبرة (`/extraction`).
   - المساعد المعرفي والأسئلة الغامضة ومنع الهلوسة (`/assistant`).
   - تشغيل مركز التقييم (`/evaluation`).

> **ملاحظة خاصة بالخطة المجانية على Render:** تتوقف خدمة الـ Web Service المجانية مؤقتًا عند الخمول لمدة 15 دقيقة (قد يستغرق أول طلب بعدها ~30–50 ثانية لإعادة الاستيقاظ)، كما أن تخزين الملفات الصوتي المرفوعة على القرص المحلي للخدمة مؤقت عند إعادة النشر.
