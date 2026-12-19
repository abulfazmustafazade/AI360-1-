# Nənəgil

Şəkidə uşaqlı ailələr üçün qonaq evinin saytı.

## Kompüterdə açmaq

Node.js 22 və ya daha yeni versiya lazımdır.

    npm ci
    node server.mjs

Sayt `http://localhost:3000`, sahib səhifəsi `http://localhost:3000/sahib` ünvanında açılır. Baza qoşulmayıbsa, bron forması yerinə WhatsApp düyməsi çıxır.

Bronu kompüterdə də işlətmək üçün PostgreSQL qurun, `baza.sql` faylını işlədin və `.env` faylı yaradın (repoya yüklənmir): `PGDATABASE`, `PGHOST`, `PGUSER`, `PGPASSWORD`, `SAHIB_PAROL`.

## Fayllar

- `otaqlar.js`: WhatsApp nömrəsi, otaqlar və qiymətlər
- `index.html`: sayt
- `sahib.html`: bronların siyahısı
- `api/index.mjs`: qeydiyyat və bron
- `baza.sql`: PostgreSQL bazasının quruluşu
- `server.mjs`: saytı və API-ni verən server

## Canlı sayt

Sayt və baza eyni VPS-dədir: Node server `nenegil` xidməti kimi Caddy arxasında işləyir, PostgreSQL yalnız serverin daxilindən açılır. Parollar serverdə `/etc/nenegil/env` faylındadır, repoda yoxdur.

Vercel və GitHub Pages yalnız statik saytı göstərir: orada bron forması yerinə WhatsApp düyməsi çıxır.
