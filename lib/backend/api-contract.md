# EntryX API Contract

Base URL:

```text
http://192.168.28.186:3000/api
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

## Monitoring

- `GET /monitoring?from=YYYY-MM-DD&to=YYYY-MM-DD`
  - Response xodim kesimida kunlik soatlar, jami vaqt va hisoblangan pulni qaytaradi.

Faol bo'lmagan kunlar uchun ish haqi hisoblanmaydi.
