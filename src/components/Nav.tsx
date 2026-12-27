'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  ['/', 'Explore', 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  ['/search', 'Search', 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4'],
  ['/following', 'Following', 'M12 4l2.4 5 5.6.7-4 3.8 1 5.5-5-2.7-5 2.7 1-5.5-4-3.8 5.6-.7z'],
  ['/airports', 'Airports', 'M4 20h16M9 20l1-11h4l1 11M8 9h8l-1-4H9zM12 5V2'],
  ['/profile', 'Profile', 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0'],
];
export default function Nav() {
  const path = usePathname();
  if (/^\/(flight|replay\/)/.test(path)) return null;
  return (
    <nav aria-label="Main" className="glass fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-40 flex justify-around rounded-full p-1.5 md:inset-x-auto md:bottom-auto md:left-4 md:top-1/2 md:w-[76px] md:-translate-y-1/2 md:flex-col md:gap-2 md:rounded-[38px]">
      {items.map(([href, label, d]) => {
        const on = href === '/' ? path === '/' : path.startsWith(href) || (href === '/following' && path === '/passport');
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex min-w-14 flex-col items-center gap-1 rounded-full px-2 py-2 text-[10px] font-semibold transition-all duration-300 md:py-3 ${on ? 'bg-sky/15 text-ivory shadow-[inset_0_0_0_1px_rgb(125_187_255/.3)]' : 'text-mist hover:text-ivory'}`}>
            <svg viewBox="0 0 24 24" className={`size-5 ${on ? 'text-amber' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
