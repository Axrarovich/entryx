# EntryX API Contract

Base URL:

```text
http://172.20.10.2:3000/api
```

## Auth

- `POST /auth/login`
  - Body: `{ "login": "boshliq", "password": "entryx2026" }`
  - Response: `{ "token": "...", "role": "manager" | "employee", "user": {} }`

## Manager Profile

- `GET /manager/profile`
- `PATCH /manager/profile`
  - Body: `{ "login": "...", "password": "..." }`

## Positions

- `GET /positions`
- `POST /positions`
  - Required: `name`, `dayRate`, `startTime`, `endTime`
- `PATCH /positions/:id`
- `DELETE /positions/:id`

## Employees

- `GET /employees`
- `POST /employees`
  - Required: `positionId`, `photo`, `firstName`, `phone1`, `login`, `password`
  - Optional: `lastName`, `phone2`, `customStartTime`, `customEndTime`
- `PATCH /employees/:id`
- `DELETE /employees/:id`

`photo` upload backendda inson yuzi aniq ko'ringanini tekshirishi kerak. Web brauzerda `FaceDetector` mavjud bo'lsa tekshiradi, lekin production uchun backenddagi face validation majburiy bo'lishi kerak.

## Attendance

- `GET /attendance/today`
- `POST /attendance/check-in`
  - Mobile body: `{ "employeeId": "...", "location": { "lat": 0, "lng": 0 }, "checkedAt": "2026-05-15T08:00:00.000Z" }`
- `POST /attendance/check-out`
  - Mobile body: `{ "employeeId": "...", "checkedAt": "2026-05-15T17:00:00.000Z" }`

Check-in qilinganda xodim xaritada ko'rinadi. Check-out qilingandan keyin xaritadan olib tashlanadi.

## FaceID (yuz tekshiruvi)

- `POST /attendance/verify-face`
  - Body: `{ "employeeId": "...", "type": "in" | "out", "photo": "data:image/jpeg;base64,...", "location": { "lat": 0, "lng": 0 }, "date": "YYYY-MM-DD", "time": "HH:MM" }`
  - Yuz mos kelsa davomat yoziladi: `{ "verified": true, "distance": 0.38, "attendance": {} }`
  - Mos kelmasa yozilMAYDI: `{ "verified": false, "reason": "mismatch" | "no_face_in_capture" | "no_face_in_profile" | "no_photo", "distance": 0.61 }`
  - `reason` izohi: `no_photo` — profilda haqiqiy rasm yo'q (SVG avatar), `no_face_in_profile` — profil rasmida yuz aniqlanmadi, `no_face_in_capture` — yuborilgan rasmda yuz aniqlanmadi, `mismatch` — yuz boshqa odamniki.

- `POST /face-requests` — 3 marta xatodan keyin mobil yuboradi; Kelgan/Ketgan vaqti so'rovda saqlanadi, boshliq tasdiqlaguncha bazaga yozilmaydi.
  - Body: `{ "employeeId": "...", "type": "in" | "out", "photo": "data:...", "location": {}, "date": "...", "time": "HH:MM" }`
  - Bir kunda bir turdagi pending so'rov bitta bo'ladi (qaytadan yuborilsa vaqti yangilanadi).

- `GET /face-requests?status=pending` — web uchun ro'yxat (photo qaytarilmaydi).
- `GET /face-requests/mine?employeeId=..&date=YYYY-MM-DD` — mobil o'z so'rovi holatini bilishi uchun (`geo` turi qaytarilmaydi).
- `POST /face-requests/decide`
  - Body: `{ "id": 1, "action": "approve" | "reject" }`
  - `approve` — so'rovda saqlangan sana/vaqt bilan `attendance_logs` ga yoziladi.
  - `reject` — hech narsa yozilmaydi, so'rov yopiladi.
  - `type: "geo"` so'rovda qaror faqat so'rovni yopadi (davomatga yozilmaydi).
    Web faqat `approve` yuboradi — "Rad etish" serverga yubormasdan modalni yopadi.

### Hudud ogohlantirishi (type: "geo")

Xodim ishda bo'lganida (`employee_live_location` da yozuvi bor) GPS ping radius
tashqarisini ko'rsatsa (inside 1 → 0 o'tishi), server avtomatik `type: "geo"`
so'rov yaratadi — `time` chiqib ketgan vaqt. Bir kunda bitta pending geo
ogohlantirish bo'ladi (dublikat yaratilmaydi). Web qo'ng'iroqchada "Hududda
emas" ko'rinishida chiqadi; bu shunchaki ogohlantirish.

`GET /state` javobiga `faceRequests` (pending ro'yxati) qo'shilgan — web qo'ng'iroqcha va Bildirishnomalar bo'limi shundan oziqlanadi.

Yuz solishtirish backendda `@vladmandic/face-api` (TensorFlow.js WASM, sof JS) bilan bajariladi. Profil rasmi descriptori `employees.face_descriptor` da keshlanadi. Chegara: `FACE_THRESHOLD` env (standart 0.6 — bu model uchun odatiy qiymat). Rasm aniqlashdan oldin 640px gacha kichraytiriladi; to'g'ri holatda mos kelmasa 90°/270°/180° burilishlarda ham solishtiriladi (EXIF tufayli yon o'girilgan telefon rasmlari uchun). Modellar server ishga tushishi bilan oldindan yuklanadi.

## Monitoring

- `GET /monitoring?from=YYYY-MM-DD&to=YYYY-MM-DD`
  - Response xodim kesimida kunlik soatlar, jami vaqt va hisoblangan pulni qaytaradi.

Faol bo'lmagan kunlar uchun ish haqi hisoblanmaydi.
