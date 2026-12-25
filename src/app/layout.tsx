import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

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
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} bg-[#07080a] font-sans text-zinc-100 antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
