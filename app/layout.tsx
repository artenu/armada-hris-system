import type { Metadata } from "next";
import "../src/styles/globals.css";

export const metadata: Metadata = {
  title: "ARMADA SINGLE SYSTEM",
  description: "Sistem HCGA terintegrasi untuk seluruh Armada Group.",
  icons: { icon: "/armada-logo.png", shortcut: "/armada-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
