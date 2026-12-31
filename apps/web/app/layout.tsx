export const metadata = { title: "Altris Dashboard" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          maxWidth: 640,
          margin: "64px auto",
          padding: 16,
        }}
      >
        {children}
      </body>
    </html>
  );
}
