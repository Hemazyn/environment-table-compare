import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Environment Table Compare",
  description: "Compare table exports from development, SIT and UAT in your browser.",
};

const themeScript = `(() => {
  try {
    const stored = localStorage.getItem("environment-table-compare-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const dark = stored ? stored === "dark" : prefersDark;
    document.documentElement.classList.toggle("dark", dark);
  } catch {
    // The default light theme is still usable when storage is blocked.
  }
})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full bg-background font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
