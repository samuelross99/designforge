import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DesignForge Dashboard',
  description: 'AI-powered design review, QA, and implementation planning',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-gray-950 text-gray-100 antialiased">
        {/* Skip to content link for keyboard users */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[100] focus:px-4 focus:py-2 focus:bg-violet-600 focus:text-white focus:rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 focus:ring-offset-gray-950"
        >
          Skip to main content
        </a>

        <div className="min-h-screen flex flex-col">
          <header
            className="border-b border-gray-800 bg-gray-900/50 backdrop-blur-sm sticky top-0 z-50"
            role="banner"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between h-16">
                <a
                  href="/"
                  className="flex items-center gap-3 hover:opacity-80 transition-opacity focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 focus:ring-offset-gray-900 rounded-lg"
                  aria-label="DesignForge Home"
                >
                  <div
                    className="w-8 h-8 bg-gradient-to-br from-violet-500 to-fuchsia-500 rounded-lg flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <span className="text-white font-bold text-sm">DF</span>
                  </div>
                  <span className="font-semibold text-lg">DesignForge</span>
                </a>
                <nav aria-label="Main navigation" className="flex items-center gap-6">
                  <a
                    href="/"
                    className="text-sm text-gray-400 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 focus:ring-offset-gray-900 rounded px-2 py-1"
                  >
                    Dashboard
                  </a>
                  <a
                    href="/runs"
                    className="text-sm text-gray-400 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 focus:ring-offset-gray-900 rounded px-2 py-1"
                  >
                    Runs
                  </a>
                  <a
                    href="/settings"
                    className="text-sm text-gray-400 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 focus:ring-offset-gray-900 rounded px-2 py-1"
                  >
                    Settings
                  </a>
                </nav>
              </div>
            </div>
          </header>
          <main id="main-content" className="flex-1" role="main" tabIndex={-1}>
            {children}
          </main>
          <footer
            className="border-t border-gray-800 py-4"
            role="contentinfo"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <p className="text-center text-xs text-gray-500">
                DesignForge v1.0.0 — AI-powered design review
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
