'use client';

import Lost from '@/components/ui/Lost';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <Lost title="That didn’t load." line="Nothing’s lost. It’s usually a slow moment, so give it another go." label="Try again" onClick={reset} />;
}
