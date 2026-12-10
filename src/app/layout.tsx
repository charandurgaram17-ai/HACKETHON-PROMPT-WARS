import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ui/theme-provider";
import { getPublicEnvStatus } from "@/lib/env";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Campus Find — Lost something? Let AI help you find it.",
    template: "%s | Campus Find",
  },
  description:
    "AI-powered Lost & Found platform for educational campuses using Google Gemini image intelligence, explainable multi-agent matching, and privacy-first ownership verification.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const publicEnv = getPublicEnvStatus();
  const serializedPublicEnv = JSON.stringify({
    supabaseUrl: publicEnv.supabaseUrl,
    supabasePublishableKey: publicEnv.supabasePublishableKey,
    appUrl: publicEnv.appUrl,
  }).replace(/</g, "\\u003c");

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans antialiased selection:bg-indigo-600 selection:text-white">
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__CAMPUS_FIND_PUBLIC_ENV__=${serializedPublicEnv};`,
          }}
        />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
