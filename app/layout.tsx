import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mascot.css";
import "./motion.css";
import PlatformCurtain from "./platform-curtain";
import ThemeLoader from "./theme-loader";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const metadata: Metadata = {
  title: "المنصة التعليمية",
  description: "منصة لمتابعة الدراسة والجلسات والاختبارات والتقدم.",
  manifest: `${basePath}/manifest.webmanifest`,
  icons: {
    icon: [
      { url: `${basePath}/app-icon-192.png`, sizes: "192x192", type: "image/png" },
      { url: `${basePath}/app-icon.svg`, type: "image/svg+xml" },
    ],
    apple: `${basePath}/app-icon-180.png`,
  },
};
export const viewport: Viewport = { themeColor: "#1f5b4e", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body><ThemeLoader />{children}<PlatformCurtain /></body></html>;
}
