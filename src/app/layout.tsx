import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/inter-tight';
import './globals.css';
import Nav from '@/components/Nav';

export const metadata: Metadata = { title: { default: 'VÉLORA — the living sky', template: '%s · VÉLORA' }, description: 'Cinematic live flight intelligence.' };
export const viewport: Viewport = { themeColor: '#04070f', viewportFit: 'cover' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}<Nav /></body></html>;
}
