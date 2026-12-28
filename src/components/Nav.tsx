'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Avatar from './Avatar';
import { useStore } from '@/lib/client/store';

const items = [
  ['/', 'Explore', 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'],
  ['/search', 'Search', 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4'],
  ['/following', 'Following', 'M12 4l2.4 5 5.6.7-4 3.8 1 5.5-5-2.7-5 2.7 1-5.5-4-3.8 5.6-.7z'],
  ['/airports', 'Airports', 'M4 20h16M9 20l1-11h4l1 11M8 9h8l-1-4H9zM12 5V2'],
  ['/profile', 'Profile', 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0'],
];
export default function Nav() {
  const path = usePathname();
  const avatar = useStore().me.avatar;
  if (/^\/(flight|replay\/)/.test(path)) return null;
  return (
    <nav aria-label="Main" className="glass fixed inset-x-0 bottom-0 z-40 flex justify-around border-x-0 border-b-0 px-1 pt-1 pb-[max(.35rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:left-4 md:top-1/2 md:w-[76px] md:-translate-y-1/2 md:flex-col md:gap-2 md:rounded-2xl md:border md:p-1.5">
      {items.map(([href, label, d]) => {
        const on = href === '/' ? path === '/' : path.startsWith(href) || (href === '/following' && path === '/passport') || (href === '/profile' && /^\/(account|privacy|terms)/.test(path));
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex min-w-14 flex-col items-center gap-1 rounded-lg px-2 py-2 text-[11px] font-medium md:py-3 ${on ? 'text-ivory' : 'text-mist hover:text-ivory'}`}>
            {href === '/profile' && avatar ? <Avatar src={avatar} className={`size-5 ${on ? 'ring-2 ring-amber' : ''}`} /> : <svg viewBox="0 0 24 24" className={`size-5 ${on ? 'text-amber' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>}
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
