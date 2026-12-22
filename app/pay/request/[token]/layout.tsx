import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pay a request — FacePay',
  description: 'Review and pay a simulated FPC merchant payment request.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function PayRequestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
