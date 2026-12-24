import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "保山机场 · 5G-A 防侵入监测平台", template: "%s · 保山机场防侵入监测" },
  description: "飞行区运行监测、告警处置、场务巡检与授权管控一体化平台",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
