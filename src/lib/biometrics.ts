// Pure helpers representing the single source of truth for mandatory
// three-factor biometric setup status across Home, Pay, Profile & Security,
// and onboarding pages.

export type BiometricProfileLike = {
  biometric_consent_at: string | null;
  biometric_consent_revoked_at: string | null;
  gesture_enrolled?: boolean;
  face_enrolled: boolean;
  palm_enrolled: boolean;
};

export type BiometricRequirement = 'consent' | 'gesture' | 'face' | 'palm';

export type BiometricSetupStatus = {
  consentActive: boolean;
  gestureEnrolled: boolean;
  faceEnrolled: boolean;
  palmEnrolled: boolean;
  completedCount: number;
  totalRequired: 3;
  missing: BiometricRequirement[];
  complete: boolean;
};

export function getBiometricSetupStatus(profile: BiometricProfileLike): BiometricSetupStatus {
  const consentActive = Boolean(profile.biometric_consent_at && !profile.biometric_consent_revoked_at);
  const gestureEnrolled = Boolean(profile.gesture_enrolled);
  const faceEnrolled = Boolean(profile.face_enrolled);
  const palmEnrolled = Boolean(profile.palm_enrolled);

  const missing: BiometricRequirement[] = [];
  if (!consentActive) missing.push('consent');
  if (!gestureEnrolled) missing.push('gesture');
  if (!faceEnrolled) missing.push('face');
  if (!palmEnrolled) missing.push('palm');

  const completedCount = (gestureEnrolled ? 1 : 0) + (faceEnrolled ? 1 : 0) + (palmEnrolled ? 1 : 0);

  return {
    consentActive,
    gestureEnrolled,
    faceEnrolled,
    palmEnrolled,
    completedCount,
    totalRequired: 3,
    missing,
    complete: consentActive && gestureEnrolled && faceEnrolled && palmEnrolled,
  };
}

export function formatMissingBiometrics(status: BiometricSetupStatus): string {
  if (status.complete) return 'All three biometric factors are enrolled.';
  const labels: Record<BiometricRequirement, string> = {
    consent: 'consent',
    gesture: 'gesture',
    face: 'face',
    palm: 'palm',
  };
  return `Missing: ${status.missing.map((item) => labels[item]).join(', ')}.`;
}
