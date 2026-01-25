import type { Metadata } from 'next';
import './globals.css';
import { Header } from '../components/Header';
import { Footer } from '../components/Footer';
import { siteConfig } from '../lib/site-config';
{{FONT_IMPORTS}}

export const metadata: Metadata = {
  title: '{{SITE_NAME}}',
  description: '{{SITE_DESCRIPTION}}',
  // {{METADATA_EXTENSIONS}}
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="{{FONT_VARIABLE_CLASSES}}">
      <head>
        {/* {{FONT_LINKS}} */}
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased font-body">
        <Header
          logo={siteConfig.logo}
          links={siteConfig.navigation}
          ctaText={siteConfig.cta?.text}
          ctaHref={siteConfig.cta?.href}
          isSticky={siteConfig.isSticky}
          mobileConfig={siteConfig.mobileConfig}
        />
        <div className="flex-1">
          {children}
        </div>
        <Footer
          logo={siteConfig.logo}
          sections={siteConfig.footer?.sections}
          socialLinks={siteConfig.footer?.socialLinks}
          copyright={siteConfig.footer?.copyright}
        />
      </body>
    </html>
  );
}
