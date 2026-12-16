import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kohinoor PMS",
  description: "Hotel Kohinoor staff workspace",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="header-content">
            <Link className="brand" href="/">Hotel Kohinoor <span>PMS</span></Link>
            <nav aria-label="Staff workspace">
              <Link href="/">Front desk</Link>
              <Link href="/reservations">Reservations</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
