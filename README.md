# Skincare Naufal

Tracker rutinitas skincare dengan checklist pagi dan malam, catatan kondisi kulit, riwayat, daftar produk, dan saran AI. Tampilan dapat dibuka di browser HP maupun laptop.

## Publikasikan ke GitHub Pages

1. Ekstrak ZIP. Unggah **isi** folder hasil ekstrak ke root repo. Pastikan `index.html`, `app.js`, `app.css`, `config.js`, folder `assets`, dan file `.nojekyll` berada di root. Jangan unggah satu file ZIP sebagai pengganti isinya.
2. Buka **Settings → Pages**. Pilih **Deploy from a branch**, lalu **main → /(root) → Save**.
3. Setelah GitHub menampilkan alamat Pages, buka alamat itu di HP. Checklist, catatan, dan pengaturan produk baru tersimpan di browser untuk alamat GitHub Pages tersebut.

## Pakai AI di dalam tracker

1. Buka **Kondisi kulit → Aktifkan AI di browser ini**.
2. Tempel link aktivasi pribadi yang sudah diberikan. Tekan **Simpan aktivasi**.
3. Pilih kondisi kulit, lalu tekan **Minta saran AI**. Hasil muncul di tracker yang sama.

Konfigurasi awal memakai server AI yang sudah ada melalui `config.js`. Hanya pilihan kondisi dan daftar produk yang dikirim saat tombol ditekan. Catatan bebas tetap tersimpan di browser. Di browser lain, ulangi aktivasi. Simpan link aktivasi untuk penggunaan pribadi.

## Backend sendiri (opsional)

GitHub Pages hanya meng-host bagian frontend. Folder `backend/` berisi Worker yang bisa di-deploy terpisah jika kamu ingin mengganti server AI.

- Atur `PAGES_ORIGIN` pada `backend/wrangler.toml` ke origin Pages, misalnya `https://USERNAME.github.io` tanpa nama repo atau garis miring di akhir.
- Di pengaturan Worker, simpan `CLASSAI_API_KEY` sebagai secret untuk ClassAI Router. Model dapat diatur di `CLASSAI_MODEL`. Alternatifnya, simpan `GEMINI_API_KEY` untuk Gemini langsung. Backend memakai ClassAI jika secret ClassAI terpasang.
- Buat token aktivasi acak dari 32 byte yang dikodekan Base64URL tanpa padding. Simpan hash SHA-256 heksadesimal dari **teks token** sebagai secret `GEMINI_ACCESS_SHA256`. Link aktivasi pribadinya berbentuk `https://USERNAME.github.io/REPO/#gemini=TOKEN`. Tambahkan ke tracker hanya di browser yang kamu gunakan.
- Setelah Worker di-deploy, ubah `aiEndpoint` di `config.js` ke alamat Worker yang diakhiri `/api/saran`.

Simpan secret di pengaturan server. Repo cukup berisi file aplikasi dan konfigurasi publik.

- [Dokumentasi GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Dokumentasi ClassAI Router](https://router.classai.id/docs/endpoint)
