// Sumber tunggal versi aplikasi yang sedang berjalan di tab ini.
// Dibandingkan secara berkala dengan /version.txt di server (lihat page.tsx)
// untuk mendeteksi deploy baru tanpa perlu refresh manual.
// PENTING: nilai ini harus disamakan dengan public/version.txt setiap bump versi.
export const APP_VERSION = "17.37";

// Label tampilan ("V" + APP_VERSION) dipakai di layar login & hero dashboard.
// SENGAJA ditulis sebagai string literal utuh (bukan `V${APP_VERSION}`) karena
// deploy_remote.sh di server memvalidasi bundle JS hasil build mengandung teks
// persis "V<versi>" untuk memastikan build yang benar yang ter-deploy -- template
// literal/interpolasi runtime tidak muncul sebagai teks utuh setelah diminifikasi,
// jadi validasi itu akan gagal kalau baris ini diubah balik ke bentuk interpolasi.
// PENTING: update baris ini juga (samakan dengan APP_VERSION di atas) setiap bump versi.
export const APP_VERSION_LABEL = "V17.37";
