# EntryX

EntryX xodimlarning kelish-ketishini boshqarish uchun web, mobile va backend qismlarga ajratilgan loyiha.

## Tuzilma

```text
lib/
  backend/  API kontrakt va backend sozlamalari
  web/      Boshliq uchun web panel
  mobile/   Xodimlar uchun mobile API boshlang'ich qismi
```

## Web

Web panel hozir static HTML/CSS/JS modullar bilan ishlaydi. Har bir katta bo'lim alohida faylda:

- `Infopanel`
- `Profil`
- `Xarita`
- `Monitoring`
- `Ish joylari`
- `Lavozimlar`
- `Xodimlar`

App nomi barcha joyda `EntryX`. Theme mode appbar ichidagi tugma orqali almashadi.

Ishga tushirish:

```Backend + Web (bitta server, port 3000)
C:\Users\user\Desktop\Projects\entryx

npm install    # birinchi marta (mysql2)
npm run dev    # web + /api ni 3000-portda uzatadi
```

MySQL sxemasi (birinchi marta): `lib/backend/schema.sql` ni bajaring.

```Mobile
C:\Users\user\Desktop\Projects\entryx\lib\mobile

flutter pub get
flutter run

Mobil serverga ulanish manzili faqat `lib/mobile/lib/api_service.dart` dagi `baseUrl` da.
Kompyuter IP o'zgarsa faqat shu qatorni yangilab, ilovani qayta `flutter run` qiling.
```

Brauzer:

```text
http://localhost:3000
```

Boshlang'ich boshliq logini:

```text
login: boshliq
parol: entryx2026
```

## API

Web va mobile bir xil API manziliga ulanadi:

```text
http://172.20.10.2/api
```

Backend yozilganda endpointlar `lib/backend/api-contract.md` bo'yicha saqlansin. Bu web va mobile qismlar chalkashib ketmasligi uchun muhim.

## Muhim ish qoidalari

- Xodim `Keldi` qilsa, lokatsiyasi xaritada ko'rinadi.
- Xodim ilovadan chiqib ketsa ham `Ketdi` qilmaguncha xaritada qoladi.
- `Ketdi` qilingandan keyin xodim xaritadan yo'qoladi.
- Faol emas qilingan xodimlar uchun faol bo'lmagan kunlarda pul hisoblanmaydi.
- Xodim login/parolini o'zgartirsa, boshliq web panelida yangilangan login/parol ko'rinishi kerak.
- Xodim rasmi backendda yuz aniqlash tekshiruvidan o'tishi kerak.

## Tekshirish

```bash
npm test
```

## MySQL
```
login: root
parol: root
```
