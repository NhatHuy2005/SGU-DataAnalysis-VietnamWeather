import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Khí hậu Việt Nam | Phân tích dữ liệu",
  description: "Khám phá dữ liệu thời tiết, phân cụm tỉnh thành và dự báo nhiệt độ.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
