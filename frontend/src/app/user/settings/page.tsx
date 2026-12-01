// Settings opens on its first page.

import { redirect } from 'next/navigation';
import { SUBSCRIPTIONS_PAGE } from '../_data/settings-pages';

export default function SettingsPage() {
    redirect(SUBSCRIPTIONS_PAGE);
}
