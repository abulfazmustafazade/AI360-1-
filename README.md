# Nənəgil

Şəkidə uşaqlı ailələr üçün qonaq evinin saytı.

## Kompüterdə açmaq

Node.js 24 lazımdır, əlavə paket yoxdur.

    node server.mjs

Sayt `http://localhost:3000`, sahib səhifəsi `http://localhost:3000/sahib` ünvanında açılır. Windows-da `baslat.cmd` faylına iki dəfə klikləmək də olar.

## Fayllar

- `otaqlar.js`: WhatsApp nömrəsi, otaqlar və qiymətlər
- `index.html`: sayt
- `sahib.html`: bronların siyahısı
- `server.mjs`: qeydiyyat və bron
- `data/`: baza və sahib parolu. İlk açılışda yaranır və repoya yüklənmir.

## GitHub Pages və Vercel

İkisində də yalnız statik sayt yerləşdirilib (Vercel üçün `vercel.json` və `.vercelignore`). Orada sayt və WhatsApp işləyir, qeydiyyat və bron işləmir: forma yerinə WhatsApp düyməsi çıxır.

## Bronla birlikdə yerləşdirmək

Node.js 24 və daimi disk verən hosting lazımdır. Başlatma əmri: `npm start`. Mühit dəyişənləri:

- `HOST=0.0.0.0`
- `PORT`: hostinqin verdiyi port
- `HTTPS=1`
- `DATA`: daimi diskdəki qovluq
- `SAHIB_PAROL`: sahib səhifəsinin parolu
- `PROXY=1`: yalnız server etibarlı proksi arxasındadırsa
