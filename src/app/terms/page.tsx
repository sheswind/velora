import Legal, { contact } from '@/components/Legal';
export const metadata = { title: 'Terms · VÉLORA' };
export default function Page() {
  return <Legal title="Terms" sections={[
    ['The service', 'VÉLORA is a free, personal project that shows flight information from public and third-party sources. It may be wrong, late, incomplete or unavailable.'],
    ['Not for navigation', 'Do not use it for navigation, safety or operational decisions. For your own travel, check times and gates with your airline or airport.'],
    ['Your account', 'You must be 13 or older. Keep your password private and do not try to access other accounts, overload the service or copy its data in bulk.'],
    ['Not a ticket', 'The boarding pass design is only a way of showing flight information. It is not a ticket and is not issued by any airline.'],
    ['Credits', 'Data and photos belong to their providers and photographers. VÉLORA is not affiliated with any airline, airport or data provider.'],
    ['Changes and liability', 'The service may change or stop at any time and is provided as is. To the extent the law allows, we are not liable for losses from relying on it.'],
    ['Contact', `Questions: ${contact}.`],
  ]} />;
}
