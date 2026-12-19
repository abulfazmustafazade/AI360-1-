# Nənəgil

Şəkidə uşaqlı ailələr üçün qonaq evinin saytı.

## Kompüterdə açmaq

Node.js 24 lazımdır, əlavə paket yoxdur.

    node server.mjs

Bronun işləməsi üçün qovluqda `.env` faylı yaradın (repoya yüklənmir):

    SUPABASE_SECRET_KEY=...
    SAHIB_PAROL=...

Sayt `http://localhost:3000`, sahib səhifəsi `http://localhost:3000/sahib` ünvanında açılır. Windows-da `baslat.cmd` faylına iki dəfə klikləmək də olar.

## Fayllar

- `otaqlar.js`: WhatsApp nömrəsi, otaqlar və qiymətlər
- `index.html`: sayt
- `sahib.html`: bronların siyahısı
- `api/index.mjs`: qeydiyyat və bron
- `supabase.sql`: bazanın quruluşu
- `server.mjs`: saytı kompüterdə açmaq üçün

## Canlı sayt (Vercel və Supabase)

1. Supabase-də **SQL Editor** açın, `supabase.sql` faylını bütövlükdə yapışdırıb **Run** basın.
2. Supabase-də **Settings → API Keys** bölməsindən gizli açarı (`sb_secret_...`) götürün.
3. Vercel-də **Settings → Environment Variables** bölməsinə yazın:
   - `SUPABASE_SECRET_KEY`: gizli açar
   - `SAHIB_PAROL`: `/sahib` səhifəsi üçün uzun parol
4. **Deployments** bölməsində son deploy-u **Redeploy** edin.

Gizli açar heç vaxt repoya yazılmamalıdır. Baza işləmirsə, sayt forma yerinə WhatsApp düyməsi göstərir. GitHub Pages-də də belədir, çünki orada API işləmir.
