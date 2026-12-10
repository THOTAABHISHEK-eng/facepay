
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FacePay - Face-Powered Digital Payment Ecosystem",
  description:
    "A face-powered digital payment ecosystem for customers, merchants and businesses.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
