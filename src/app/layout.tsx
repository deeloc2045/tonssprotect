import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TonssProtect — Centre de Commande Cybersécurité',
  description:
    'Plateforme SOC, audit de vulnérabilités et supervision VPS pour Tonss Production.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="bg-[#07080a] font-sans text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
