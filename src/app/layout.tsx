import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'https://tonssprotect.tonssproduction.com'
  ),
  title: 'TonssProtect — Centre de Commande Cybersécurité',
  description:
    'Plateforme SOC, audit de vulnérabilités et supervision VPS pour Tonss Production.',
  icons: {
    icon: '/logo-tonssprotect.svg',
    shortcut: '/logo-tonssprotect.svg',
    apple: '/logo-tonssprotect.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="bg-[#090B10] font-sans text-[#F8FAFC] antialiased">
        {children}
      </body>
    </html>
  );
}
