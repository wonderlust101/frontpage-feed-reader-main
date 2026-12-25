'use client';

// The shell's toast and what a screen reader hears, from the feedback store: the reader's and the guest's shells alike.

import { usePathname } from 'next/navigation';
import { ShellToast } from '@/components/app-shell/shell-toast';
import { announcementText, useFeedback, useFeedbackActions } from '@/components/feedback/feedback-store';
import { Toast } from '@/components/feedback/toast';
import { StatusBar } from './status-bar';

export function ShellFeedback() {
    const feedback = useFeedbackActions();
    const toast = useFeedback((state) => state.queue.shown);
    const announcement = useFeedback(announcementText);
    const pathname = usePathname();
    const action = toast?.action && { label: toast.action.label, href: toast.action.href(pathname) };

    return (
        <ShellToast
            announcement={announcement}
            bar={<StatusBar />}
            toast={
                toast && (
                    <Toast
                        key={toast.id}
                        tone={toast.tone}
                        icon={toast.icon}
                        disc={toast.disc}
                        action={action}
                        lead={toast.lead}
                        name={toast.name}
                        onUndo={toast.onUndo}
                        onRetry={toast.onRetry}
                        onDismiss={feedback.dismiss}
                        windowMs={toast.windowMs}
                    >
                        {toast.message}
                    </Toast>
                )
            }
        />
    );
}
