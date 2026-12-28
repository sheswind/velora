import type { Metadata, Viewport } from 'next';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import './globals.css';
import Nav from '@/components/Nav';
import AccountSync from '@/components/AccountSync';

export const metadata: Metadata = { title: { default: 'VÉLORA — the living sky', template: '%s · VÉLORA' }, description: 'Cinematic live flight intelligence.' };
export const viewport: Viewport = { themeColor: '#04070f', viewportFit: 'cover' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<Nav /><AccountSync /></body></html>;
}
