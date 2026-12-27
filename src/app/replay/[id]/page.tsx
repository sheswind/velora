import Replay from '@/components/Replay';
export const metadata = { title: 'Journey replay' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Replay key={id} id={id} />;
}
