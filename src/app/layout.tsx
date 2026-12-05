import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/outfit";
import { Toaster } from "@/lib/motion";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { themeScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Artsome Creations",
  description: "2D animation, illustration and character design",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script and language switch change <html> attributes in the browser.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
