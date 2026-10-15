// Browser tab titles follow the active screen: "<menu label> · ARMADA SINGLE SYSTEM".
// The base title is the app/layout.tsx metadata title.
export const APP_TITLE = "ARMADA SINGLE SYSTEM";

// Sign-in screens use their heading; screens opened outside the menu keep a name.
const SCREEN_TITLES: Record<string, string> = {
  login: "Masuk ke sistem",
  password: "Buat password pribadi",
  mfa: "MFA diperlukan",
  invited: "Akun menunggu aktivasi",
  settings: "Pengaturan",
  profileReviews: "Verifikasi Profil",
};

export function documentTitle(screen: string, menuLabel?: string) {
  const label = menuLabel ?? SCREEN_TITLES[screen];
  return label ? `${label} · ${APP_TITLE}` : APP_TITLE;
}
