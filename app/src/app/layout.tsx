import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Leader Compass", description: "리더 코칭 서비스" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
