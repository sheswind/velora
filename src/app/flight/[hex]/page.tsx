import Flight from '@/components/Flight';
export const metadata = { title: 'Flight' };
export default async function Page({ params }: { params: Promise<{ hex: string }> }) {
  const { hex } = await params;
  return <Flight key={hex} hex={hex.toLowerCase()} />;
}
