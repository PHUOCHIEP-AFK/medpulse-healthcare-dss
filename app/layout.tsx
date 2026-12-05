import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MedPulse | Healthcare DSS N4",
  description: "Hệ thống hỗ trợ ra quyết định điều phối tải bệnh viện, nhân sự và vật tư y tế dành cho đồ án N4.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="antialiased">{children}</body>
    </html>
  );
}
