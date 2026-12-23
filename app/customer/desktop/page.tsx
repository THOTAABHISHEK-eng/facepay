import type { Metadata } from 'next';
import CustomerExperienceGate from '@/components/CustomerExperienceGate';
import DesktopExperience from '@/components/desktop/customer/DesktopExperience';

export const metadata: Metadata = {
  title: 'FacePay — Customer Desktop',
  description: 'Desktop-first FacePay customer workspace for simulated FPC payments and account controls.',
};

export default function CustomerDesktopPage() {
  return (
    <CustomerExperienceGate experience="desktop">
      <DesktopExperience />
    </CustomerExperienceGate>
  );
}
