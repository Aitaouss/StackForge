import type { Metadata } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Inter, JetBrains_Mono } from "next/font/google";
import { siteName, siteUrl } from "@/lib/seo";
import { ResourceBuilderVisit } from "@/components/resource-builder-visit";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { StackForgeChatbot } from "@/components/chatbot/stackforge-chatbot";
import { fetchGitHubStars } from "@/lib/github-stars";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";

const gaId = process.env.NEXT_PUBLIC_GA_ID;
const initializeTheme = `try {
  if (localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}) === 'light') {
    document.documentElement.dataset.theme = 'light';
  }
} catch {}`;

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: siteName,
  applicationName: siteName,
  robots: process.env.VERCEL_ENV === "preview" ? { index: false } : undefined,
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon.png", type: "image/png", sizes: "512x512" }],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const stars = await fetchGitHubStars();
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <a href="#main-content" className="sf-action sf-skip">Skip to content</a>
        <Navbar stars={stars} />
        {children}
        <Footer />
        <StackForgeChatbot />
        {gaId ? <GoogleAnalytics gaId={gaId} /> : null}
        {gaId ? <ResourceBuilderVisit /> : null}
      </body>
    </html>
  );
}
