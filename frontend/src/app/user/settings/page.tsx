// Settings opens on its first page.

import { redirect } from 'next/navigation';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';

export default function SettingsPage() {
    redirect(SUBSCRIPTIONS_PAGE);
}
