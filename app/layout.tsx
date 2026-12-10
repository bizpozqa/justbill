import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "InvoAccount Cloud — Multi-Tenant Inventory & Accounting SaaS",
  description: "Phase 1 prototype: Super Admin dashboard, self-service registration and subscription management.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 font-sans">{children}</body>
    </html>
  );
}
