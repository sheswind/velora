export default function Shell({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-5 pb-32 pt-[max(2rem,env(safe-area-inset-top))] md:pl-32 md:pr-8 md:pt-14">
      <header className="enter mb-8">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1 className="display mt-2 text-4xl md:text-6xl">{title}</h1><div className="hairline mt-6" /></header>
      {children}
    </main>
  );
}
