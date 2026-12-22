'use client';

import { useState } from 'react';
import Link from 'next/link';
import CopyButton from '@/components/CopyButton';
import { apiPatch } from '@/lib/client-api';
import {
  MAX_BUSINESS_CATEGORY_LENGTH,
  MAX_BUSINESS_NAME_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PHONE_LENGTH,
} from '@/lib/fpc';
import type { MeResponse, Profile } from '@/lib/types';
import {
  Alert,
  Card,
  PageIntro,
  SectionTitle,
  formatDateTime,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

/** Merchant self-service profile: owner name, contact phone, and business details. */
export default function MerchantProfileTab({
  profile,
  refresh,
  signOut,
}: {
  profile: Profile;
  refresh: () => Promise<MeResponse | null>;
  signOut: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [businessName, setBusinessName] = useState(profile.business_name ?? '');
  const [businessCategory, setBusinessCategory] = useState(profile.business_category ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!fullName.trim()) {
      setError('Owner name is required.');
      return;
    }
    if (!businessName.trim() || !businessCategory.trim()) {
      setError('Business name and category are required.');
      return;
    }

    setSaving(true);
    const result = await apiPatch<{ profile: Profile }>('/api/me', {
      full_name: fullName.trim(),
      phone: phone.trim() || null,
      business_name: businessName.trim(),
      business_category: businessCategory.trim(),
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNotice('Business profile saved.');
    await refresh();
  };

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Business profile"
        title="Business profile"
        description="These details appear to customers when they open your payment requests."
      />

      <Card>
        <SectionTitle title="Account identifiers" description="Safe to share so customers can find and pay your business." />
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-teal/20 bg-soft-teal p-4">
            <dt className="text-xs font-medium text-muted">FacePay ID</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <span className="break-all font-mono text-lg font-bold text-ink">
                {profile.facepay_id ?? 'Unavailable'}
              </span>
              {profile.facepay_id && <CopyButton value={profile.facepay_id} label="Copy FacePay ID" />}
            </dd>
          </div>
          <div className="rounded-xl border border-line bg-canvas p-4">
            <dt className="text-xs font-medium text-muted">Merchant ID</dt>
            <dd className="mt-1 break-all font-mono text-lg font-bold text-ink">
              {profile.merchant_id ?? 'Unavailable'}
            </dd>
          </div>
          <div className="text-sm text-ink">
            <dt className="text-xs text-muted">Sign-in email</dt>
            <dd className="mt-0.5">{profile.email}</dd>
          </div>
          <div className="text-sm text-ink">
            <dt className="text-xs text-muted">Member since</dt>
            <dd className="mt-0.5">{formatDateTime(profile.created_at)}</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <SectionTitle title="Editable details" description="Business name, category, owner name, and contact phone." />
        <form onSubmit={handleSave} className="mt-4 space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          {notice && <Alert tone="success">{notice}</Alert>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="merchant-business-name" className={labelClass}>
                Business name
              </label>
              <input
                id="merchant-business-name"
                required
                maxLength={MAX_BUSINESS_NAME_LENGTH}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="merchant-business-category" className={labelClass}>
                Business category
              </label>
              <input
                id="merchant-business-category"
                required
                maxLength={MAX_BUSINESS_CATEGORY_LENGTH}
                value={businessCategory}
                onChange={(e) => setBusinessCategory(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="merchant-owner-name" className={labelClass}>
                Owner’s full name
              </label>
              <input
                id="merchant-owner-name"
                required
                maxLength={MAX_NAME_LENGTH}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="merchant-phone" className={labelClass}>
                Phone <span className="font-normal text-muted">(optional)</span>
              </label>
              <input
                id="merchant-phone"
                type="tel"
                maxLength={MAX_PHONE_LENGTH}
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Business phone"
                className={inputClass}
              />
            </div>
          </div>

          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Saving…' : 'Save business profile'}
          </button>
        </form>
      </Card>

      <Card>
        <SectionTitle title="Session & security" description="Sign out of this browser. Your requests and balance stay with your account." />
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => void signOut()} className={secondaryButtonClass}>
            Sign out
          </button>
          <Link href="/forgot-password" className={secondaryButtonClass}>
            Change password via email link
          </Link>
        </div>
      </Card>
    </div>
  );
}
