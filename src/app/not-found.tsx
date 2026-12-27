import Link from 'next/link';
export default function NotFound() {
  return <main className="grid min-h-dvh place-items-center text-center"><div><p className="display text-6xl">Off the chart</p><Link href="/" className="btn mt-6">Return to the globe</Link></div></main>;
}
