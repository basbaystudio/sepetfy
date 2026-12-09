import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sepetfy",
  description: "Sepetfy fiyat takip paneli",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body style={{ margin: 0, fontFamily: "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Segoe UI', system-ui, sans-serif", background: "linear-gradient(180deg, #fff0f6 0%, #fff6f9 40%, #f7f2ff 100%)", minHeight: "100vh", color: "#4a3441" }}>
        {children}
      </body>
    </html>
  );
}
