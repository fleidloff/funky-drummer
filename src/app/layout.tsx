import type { Metadata, Viewport } from 'next';
import { Courier_Prime, Covered_By_Your_Grace, Michroma } from 'next/font/google';
import './globals.css';

const engrave = Michroma({ weight: '400', subsets: ['latin'], variable: '--font-engrave', display: 'swap' });
const type = Courier_Prime({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-type', display: 'swap' });
const hand = Covered_By_Your_Grace({ weight: '400', subsets: ['latin'], variable: '--font-hand', display: 'swap' });

export const metadata: Metadata = {
  title: 'Funky Drummer',
  description: 'An endless, humanized late-60s funk groove. Edit the pattern, set the feel, share the link.',
};

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#3B2413' },
    { media: '(prefers-color-scheme: dark)', color: '#1E120A' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${engrave.variable} ${type.variable} ${hand.variable}`}>
      <body>{children}</body>
    </html>
  );
}
