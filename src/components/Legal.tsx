import Shell from './Shell';
/** Set NEXT_PUBLIC_CONTACT_EMAIL so people have a real way to reach whoever runs the site. */
export const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'the person who shared this site with you';
export default function Legal({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <Shell eyebrow="" title={title}>
      <div className="max-w-2xl space-y-6">
        <p className="text-sm text-mist">Last updated 28 December 2026</p>
        {sections.map(([h, t]) => <section key={h}><h2 className="display text-2xl">{h}</h2><p className="mt-1 leading-relaxed text-mist">{t}</p></section>)}
      </div>
    </Shell>
  );
}
