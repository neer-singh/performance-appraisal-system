import { AlertBanner } from '@/components/ui/Feedback';

export function FeatureNotice({ status }: { status: string }) {
  return (
    <AlertBanner tone="info">
      {status === 'NoAccess'
        ? 'Your account has no pages yet. Ask an Admin for access.'
        : status === 'ComingSoon'
          ? 'This feature is coming soon.'
          : 'This feature is under maintenance. Please check back later.'}
    </AlertBanner>
  );
}
