/** The person's photo, or their first letter until they add one. */
export default function Avatar({ src, name, className = '' }: { src?: string; name?: string; className?: string }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
    : <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-amber font-semibold uppercase text-black ${className}`}>{name?.[0] ?? '✈'}</span>;
}
