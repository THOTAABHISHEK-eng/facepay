import { authorize } from '@/lib/server-auth';
import { jsonError } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Cross-user face lookup is disabled. Face templates are mandatory for
 * payment authorization and are never searchable by other customers.
 */
export async function POST() {
  const auth = await authorize(['customer']);
  if (!auth.ok) return jsonError(auth.code, auth.message);
  return jsonError('FORBIDDEN_ROLE', 'Face lookup is disabled. Use a FacePay ID or QR code instead.');
}
