import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Geist, Geist_Mono, Inter } from 'next/font/google';
import './globals.css';
import { ThemeSync } from '@/components/ui/ThemeSync';
import { AutoUpdateManager } from '@/components/ui/AutoUpdateManager';
import { NavigationProgressBar } from '@/components/ui/NavigationProgressBar';
import { AppDialogProvider } from '@/components/ui/AppDialog';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Docium — AI Productivity Workspace',
  description:
    'A premium, modern AI productivity workspace for documents, spreadsheets, presentations, and research.',
  icons: {
    icon: '/docium.svg',
    shortcut: '/docium.svg',
    apple: '/docium.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('docium-theme');
                  if (!theme) {
                    var boot = localStorage.getItem('docium-workspace-storage-v1-bootstrap');
                    if (boot) theme = JSON.parse(boot)?.state?.theme;
                  }
                  if (!theme) {
                    var legacy = localStorage.getItem('docium-workspace-storage-v1');
                    if (legacy) theme = JSON.parse(legacy)?.state?.theme;
                  }
                  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  var isDark = theme === 'dark' || ((!theme || theme === 'system') && prefersDark);
                  var root = document.documentElement;
                  if (isDark) {
                    root.classList.add('dark');
                    root.style.colorScheme = 'dark';
                  } else {
                    root.classList.remove('dark');
                    root.style.colorScheme = 'light';
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans bg-[var(--background)] text-[var(--text)]">
        <AppDialogProvider>
          <ThemeSync />
          <Suspense fallback={null}>
            <NavigationProgressBar />
            <AutoUpdateManager />
          </Suspense>
          {children}
        </AppDialogProvider>
      </body>
    </html>
  );
}
