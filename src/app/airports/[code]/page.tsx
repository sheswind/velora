import Airport from '@/components/Airport';
export const metadata = { title: 'Airport' };
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Airport key={code} code={code} />;
}
