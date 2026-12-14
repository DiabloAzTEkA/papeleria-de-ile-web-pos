import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Papelería de Ile · Arandas, Jalisco", template: "%s · Papelería de Ile" },
  description: "Útiles escolares, oficina y arte. Compra en línea y recoge en tienda o recibe en Arandas, Jalisco.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Papelería Ile",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#155ad1" },
    { media: "(prefers-color-scheme: dark)", color: "#0a101d" },
  ],
};

const themeInitScript = `
(function(){
  try {
    var saved = localStorage.getItem('ile-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={jakarta.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
        <Toaster richColors closeButton position="top-center" toastOptions={{ className: "font-sans" }} />
      </body>
    </html>
  );
}
