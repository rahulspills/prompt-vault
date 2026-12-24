import { headers } from 'next/headers';
import { isAuthed } from '../lib/auth';
import VaultHome from '../components/VaultHome';

// Validate the signed session on the server before rendering the initial screen.
// The session cookie stays server-only; the browser receives just a boolean.
export const dynamic = 'force-dynamic';

export default async function Page() {
  const requestHeaders = await headers();
  return <VaultHome initialUnlocked={isAuthed({headers:requestHeaders})}/>;
}
