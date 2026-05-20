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

```bash
npm run dev
```

Brauzer:

```text
http://localhost:5173
```

Boshlang'ich boshliq logini:

```text
login: boshliq
parol: entryx2026
```

## API

Web va mobile bir xil API manziliga ulanadi:

```text
http://192.168.28.186:3000/api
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
