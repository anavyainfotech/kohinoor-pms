import type { Metadata } from "next";
import { LoadingOverlay } from "@/components/loading-overlay";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kohinoor PMS",
  description: "Hotel Kohinoor staff workspace",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<LoadingOverlay /></body>
    </html>
  );
}
