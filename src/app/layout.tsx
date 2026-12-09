import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sepetfy",
  description: "Sepetfy fiyat takip paneli",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f5f5f4", color: "#1c1917" }}>
        {children}
      </body>
    </html>
  );
}
