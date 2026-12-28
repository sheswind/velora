import Legal, { contact } from '@/components/Legal';
export const metadata = { title: 'Privacy · VÉLORA' };
export default function Page() {
  return <Legal title="Privacy" sections={[
    ['Without an account', 'You can use VÉLORA without one. Your preferences, followed flights, saved airports, Passport and flight recordings are stored in your browser on your device.'],
    ['With an account', 'We store your email address, a password that our account provider keeps only in scrambled (hashed) form, the name and profile photo if you add them, your Passport (including any seat you type in), followed flights and saved airports. Recordings and preferences stay on your device. We use this only to run your account.'],
    ['Services involved', 'Vercel hosts the site and Supabase holds accounts. Both process technical data such as your IP address. When a flight page shows a photo, your browser asks Planespotters.net for it directly, so they receive your IP address and which aircraft you opened. Flight, route, timetable and weather providers are asked by our server about flights and airports, not about you.'],
    ['No tracking', 'There are no adverts, analytics or tracking cookies. Browser storage is used to keep you signed in and to save your data. We do not sell personal data.'],
    ['Keeping and deleting', 'Account data is kept until you delete it. “Delete account” on the Account page removes your account and saved data from the live database; providers may keep backups and logs for a limited time. “Clear my data” on Profile empties your saved items.'],
    ['Children', 'Accounts are for people aged 13 and over.'],
    ['Your rights and contact', `You can ask to see, correct or delete your data. Contact ${contact}.`],
  ]} />;
}
