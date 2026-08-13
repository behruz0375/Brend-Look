# 🛍️ Kiyim Bozor — To'liq onlayn kiyim do'koni

Zamonaviy, to'liq ishlaydigan onlayn kiyim do'koni: **backend + 3 ta panel + dastafka + 3D kiyib ko'rish + dizayn studiyasi**.

Butun tizim **faqat Node.js** yordamida ishlaydi — hech qanday tashqi kutubxona o'rnatish shart emas (`npm install` kerak emas!). Ma'lumotlar bazasi Node ичiga o'rnatilgan **SQLite** orqali diskda saqlanadi, shuning uchun **hech narsa o'chib ketmaydi**.

---

## 🚀 Ishga tushirish

**Eng oson yo'l:** `start.bat` faylini ikki marta bosing.

**Yoki terminal orqali:**

```bash
node server.js
```

So'ng brauzerda oching:

| Sahifa | Manzil |
|---|---|
| 🏪 Do'kon (mehmon + user) | http://localhost:3000 |
| ⚙️ Admin panel | http://localhost:3000/admin |
| 🛵 Kuryer paneli | http://localhost:3000/courier |

Do'kon sahifasining yuqorisida **Admin panel** va **Kuryer paneli** tugmalari bor.

---

## 🔑 Kirish ma'lumotlari (demo)

| Rol | Email | Parol |
|---|---|---|
| **Admin** | `admin@kiyim.uz` | `admin123` |
| **Mijoz** | `user@kiyim.uz` | `user123` |
| **Kuryer** | login: `courier` | `courier123` |

Yangi mijozlar do'kon sahifasida ro'yxatdan o'tishlari mumkin. Kuryerlarni admin panel orqali qo'shasiz (login-parolni o'zingiz belgilaysiz), yoki foydalanuvchi saytdan ariza yuboradi va admin tasdiqlaydi.

## 📲 Ro'yxatdan o'tish va kirish
Ro'yxatdan o'tish **2 xil** va **darhol** (kodsiz): email yoki telefon (+998, Telegramdek alohida). Keyin login/parol bilan qayta kirasiz (email yoki telefon orqali).
Sessiya doimiy: bir marta kirsangiz, brauzer yopilsa/telefon o'chsa ham kirgan holda qolasiz. Har panel (do'kon/admin/kuryer) **alohida sessiyaga** ega — biri ikkinchisini tizimdan chiqarmaydi.

**Kuryerlar** login+parol bilan kiradi (email emas). Admin panel → Kuryerlar da yangi kuryer qo'shasiz yoki kuryerlikka arizani tasdiqlab, login-parolni belgilaysiz. Admin o'z login/parolini Sozlamalar → "Mening hisobim" da yangilaydi.

## 🤖 Avtomatik yetkazib berish
Buyurtma berilганda tizim **avtomatik** eng yaqin (hudud mos + eng kam band) kuryerni tanlaydi. Agar kuryer band bo'lsa (yo'lda), boshqa bo'sh kuryer tayinlanadi. Kuryer "Qabul qildim" bossa → holat **yo'lda**, "Yetkazib berdim" bossa → **yetkazildi** — bu admin va mijozda ham avtomatik ko'rinadi.

## 💳 To'lov (muhim)
Karta / Click / Payme to'lovlari **demo (test) rejimida** ishlaydi — karta raqami Luhn algoritmi bilan tekshiriladi va buyurtma "to'langan" deb belgilanadi. Sinov kartasi: `4242 4242 4242 4242`, muddat `12/30`, CVV `123`. Haqiqiy pul o'tkazish uchun Click/Payme merchant kalitlaringizni ulash kerak.

---

## 📦 3 ta panel

### 1. Mehmon paneli
Ro'yxatdan o'tmasdan: katalogni ko'rish, qidirish, filtrlash, 3D kiyib ko'rish va dizayn studiyasidan foydalanish. Savatga qo'shish/buyurtma berish uchun kirish talab qilinadi.

### 2. Foydalanuvchi (mijoz) paneli
- Savatcha (serverga saqlanadi)
- Buyurtma berish + **dastafka manzili** formasi
- **Buyurtmalarni kuzatish** — jonli yetkazib berish timeline'i
- Like / dislike
- Shaxsiy profil, saqlangan dizaynlar

### 3. Admin paneli
- 📊 Boshqaruv paneli (statistika)
- 📦 Mahsulotlar — qo'shish / tahrirlash / o'chirish, **rasm yuklash**, o'lcham/rang/ombor
- 🏷️ Kategoriyalar
- 🚚 **Buyurtmalar va yetkazib berish** — holatni o'zgartirish, kuryer tayinlash
- 👥 Foydalanuvchilar — bloklash / o'chirish
- 🎨 Mijoz dizaynlari
- ⚙️ Sayt sozlamalari (nomi, aloqa, yetkazish narxi va h.k.)

---

## ✨ Maxsus imkoniyatlar

- **3D kiyib ko'rish** — kiyimni **erkak yoki ayol** modelga kiydirib, 360° aylantirib ko'rish, bo'y/gavda/teri/soch rangini sozlash.
- **Dizayn studiyasi** — o'z kiyimingizni yaratish: rang, matn, logo qo'shish va savatga qo'shish.
- **Dastafka + kuryer paneli** — to'liq yetkazib berish jarayoni (yangi → tasdiqlangan → tayyorlanmoqda → yo'lda → yetkazildi). Kuryerga buyurtma tayinlanganda panelida **ovozli bildirishnoma** chalinadi va qabul qiladi.
- **GPS lokatsiya** — mijoz aniq joylashuvini belgilaydi, kuryer xaritada ochib navigatsiya qiladi.
- **Karta to'lovi** — plastik karta / Click / Payme (Luhn tekshiruvi bilan, demo rejim).
- **Sharhlar** — mijoz buyurtmaga sharh va baho qoldiradi; admin javob beradi; sharhlar hammaga ko'rinadi.
- **Kuryerlikka ishga kirish** — foydalanuvchi saytdan ariza yuboradi, admin tasdiqlaydi.
- Buyurtmani bekor qilish — faqat "tasdiqlangan"gacha (tayyorlana boshlagach mumkin emas).
- **3 xil mavzu**: Oq / Qora / Yashil (yuqoridagi mavzu tugmasi).
- **Telefon uchun zo'r responsive**: menyu o'ng tomondan ochiladigan hamburger.
- Internet uzilsa — "aloqani tekshiring" ogohlantirishi.
- 3D modelni aylantirg‘anda kiyimlar tabiiy tebranadi.

---

## 🗂️ Loyiha tuzilishi

```
kiyim do'koni/
├── server.js              # HTTP server + routing
├── start.bat              # Windows'da ishga tushirish
├── src/
│   ├── db.js              # SQLite baza + seed
│   ├── auth.js            # sessiyalar
│   └── api.js             # barcha API endpointlar
├── public/                # frontend
│   ├── index.html         # do'kon (mehmon/user)
│   ├── admin.html         # admin panel
│   ├── css/  js/  vendor/ # uslublar, skriptlar, Three.js va shriftlar
├── data/store.db          # ma'lumotlar bazasi (avtomatik yaratiladi)
└── uploads/               # yuklangan rasmlar
```

## 🔧 Texnologiyalar
Node.js (built-in `http` + `node:sqlite`) · Vanilla JS · Three.js (3D) · tashqi kutubxonasiz.

## ⚠️ Talab
Node.js **22.5+** (SQLite moduli uchun). Tekshirish: `node --version`.
