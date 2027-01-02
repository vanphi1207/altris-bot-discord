import { Nav } from "../components/nav";
import { getSession } from "../lib/auth";
import "./globals.css";

export const metadata = { title: "Altris Dashboard" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap" />
      </head>
      <body>
        <header><b>Altris</b>{session && <span>{session.name}</span>}</header>
        {session && <Nav admin={session.role !== "STAFF"} />}
        {children}
      </body>
    </html>
  );
}
