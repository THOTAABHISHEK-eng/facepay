// Shared plain TypeScript types for API payloads and UI state.
import type { PaymentFinishGesture } from './fpc';

export type Role = 'customer' | 'merchant' | 'admin';
export type CounterpartRole = 'customer' | 'merchant';

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  business_name: string | null;
  business_category: string | null;
  merchant_id: string | null;
  facepay_id: string | null;
  face_enrolled: boolean;
  face_model_version: number;
  palm_enrolled: boolean;
  palm_model_version: number;
  gesture_enrolled?: boolean;
  gesture_model_version?: number;
  gesture_enrolled_type?: 'thumbs_up' | 'open_palm' | null;
  gesture_enrolled_at?: string | null;
  payment_finish_gesture: PaymentFinishGesture;
  biometric_consent_at: string | null;
  biometric_consent_version: string | null;
  biometric_consent_revoked_at: string | null;
  created_at: string;
  updated_at: string;
};

export type Wallet = {
  id: string;
  user_id: string;
  balance: number;
  total_earned: number;
  total_spent: number;
  created_at: string;
  updated_at: string;
};

export type Recipient = {
  facepay_id: string;
  display_name: string;
  role: CounterpartRole;
  business_name: string | null;
  business_category?: string | null;
  merchant_id: string | null;
};

export type MeResponse = {
  profile: Profile;
  wallet: Wallet | null;
  simulation_notice: string;
  server_time: string;
};

export type FaceMatch = {
  facepay_id: string;
  display_name: string;
  role: CounterpartRole;
  business_name: string | null;
  merchant_id: string | null;
};

export type IntentLifecycleStatus =
  | 'created'
  | 'awaiting_confirmation'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'unknown';

export type CreatedPaymentIntent = {
  id: string;
  reference: string;
  amount: number;
  note: string | null;
  intent_status: IntentLifecycleStatus;
  challenge: string;
  expires_at: string;
  created_at: string;
  request_id: string | null;
  recipient: Recipient;
  payer_balance_after_preview?: number;
  simulation_notice?: string;
};

export type CreateIntentResponse = {
  intent: CreatedPaymentIntent;
};

export type PaymentIntentView = {
  id: string;
  reference: string;
  amount: number;
  note: string | null;
  intent_status: IntentLifecycleStatus;
  failure_code: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  request_id: string | null;
  transaction_id: string | null;
  transaction_status: string | null;
  recipient: Recipient;
};

export type GetIntentResponse = {
  intent: PaymentIntentView;
};

export type ConfirmIntentResponse = {
  replayed: boolean;
  message?: string;
  transaction_id: string;
  reference: string;
  amount: number;
  transaction_status: string;
  sender_balance?: number;
  sender_facepay_id?: string;
  recipient_facepay_id?: string;
  recipient_name?: string;
  recipient_role?: string;
  recipient_merchant_id?: string | null;
  completed_at?: string;
  intent_id: string;
  intent_status: IntentLifecycleStatus;
  request_id?: string | null;
  request_status?: string | null;
};

export type CancelIntentResponse = {
  intent_id: string;
  intent_status: string;
};

export type ActivityItem = {
  id: string;
  reference: string;
  amount: number;
  tx_status: string;
  direction: 'debit' | 'credit';
  counterpart_name: string;
  counterpart_facepay_id: string | null;
  counterpart_role: string | null;
  is_merchant_payment: boolean;
  note: string | null;
  created_at: string;
};

export type TransactionsResponse = {
  transactions: ActivityItem[];
};

export type ReceiptTransaction = Omit<ActivityItem, 'direction'> & {
  direction: 'debit' | 'credit' | 'admin_view';
};

export type ReceiptResponse = {
  transaction: ReceiptTransaction;
};

export type RequestStatusCode = 'created' | 'awaiting_confirmation' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';

export type MerchantRequestRecord = {
  id: string;
  token: string;
  amount: number;
  note: string | null;
  status: RequestStatusCode;
  expires_at: string;
  created_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  completed_transaction_id: string | null;
};

export type MerchantRequestsResponse = {
  requests: MerchantRequestRecord[];
};

export type CreatedCollectionRequest = {
  id: string;
  token: string;
  amount: number;
  note: string | null;
  request_status: RequestStatusCode;
  expires_at: string;
  created_at: string;
};

export type CreateCollectionRequestResponse = {
  request: CreatedCollectionRequest;
};

export type CancelCollectionRequestResponse = {
  request_status: string;
};

export type PublicCollectionRequest = {
  token: string;
  amount: number;
  note: string | null;
  request_status: RequestStatusCode;
  expires_at: string;
  created_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  payable: boolean;
  merchant: {
    display_name: string;
    business_name: string | null;
    business_category: string | null;
    facepay_id: string;
    merchant_id: string | null;
    role: CounterpartRole;
  };
};

export type LookupCollectionRequestResponse = {
  request: PublicCollectionRequest;
};

export type ConsentResponse = {
  consent_version: string;
  consent_at: string;
  message?: string;
};

export type EnrollFaceResponse = {
  enrollment_id: string;
  user_id: string;
  model_version: number;
};

export type VerifyFaceResponse = {
  matched: boolean;
  demo_only: boolean;
  message?: string;
};

export type DeleteFaceResponse = {
  deleted_enrollments: number;
  deleted_palms?: number;
  message?: string;
};

export type EnrollPalmResponse = {
  enrollment_id: string;
  user_id: string;
  model_version: number;
};

export type DeletePalmResponse = {
  deleted_palms: number;
  message?: string;
};

export type EnrollGestureResponse = {
  gesture_enrolled: boolean;
  gesture_type: 'thumbs_up' | 'open_palm';
  model_version: number;
  enrolled_at: string;
};

export type BiometricChallengeResponse = {
  purpose: string;
  challenge: string;
  liveness_cue: string;
  expires_at: string;
};

export type BiometricStepResponse = {
  step: 'face' | 'palm' | 'gesture';
  verified: true;
  next_step: 'palm' | 'gesture' | 'confirm';
  gesture?: 'thumbs_up' | 'open_palm';
  expires_at: string;
};

// Admin overview mirrors the explicit allowlisted columns selected server-side.
// No emails, phones, tokens, challenges, embeddings or audit metadata.
export type AdminAccount = {
  id: string;
  full_name: string;
  business_name: string | null;
  role: Role;
  facepay_id: string | null;
  merchant_id: string | null;
  face_enrolled: boolean;
  created_at: string;
};

export type AdminTransaction = {
  id: string;
  amount: number;
  status: string;
  from_user_id: string | null;
  to_user_id: string | null;
  merchant_id: string | null;
  intent_id: string | null;
  created_at: string;
};

export type AdminIntent = {
  id: string;
  reference: string;
  payer_user_id: string;
  payee_user_id: string;
  amount: number;
  status: string;
  failure_code: string | null;
  request_id: string | null;
  created_at: string;
  consumed_at: string | null;
  expires_at: string;
};

export type AdminRequest = {
  id: string;
  merchant_id: string;
  amount: number;
  note: string | null;
  status: string;
  completed_transaction_id: string | null;
  expires_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
};

export type AdminAuditEvent = {
  id: string;
  actor_user_id: string | null;
  actor_role: string | null;
  event_type: string;
  object_type: string;
  object_id: string | null;
  outcome: string;
  reason: string | null;
  correlation_id: string | null;
  created_at: string;
};

export type AdminOverviewResponse = {
  read_only: true;
  generated_at: string;
  accounts: AdminAccount[];
  transactions: AdminTransaction[];
  intents: AdminIntent[];
  requests: AdminRequest[];
  audit_events: AdminAuditEvent[];
  summary: {
    accounts: number;
    customers: number;
    merchants: number;
    admins: number;
    transactions: number;
    completed_volume_fpc: number;
    open_intents: number;
    open_requests: number;
    audit_events: number;
    total_simulated_fpc: number;
  };
};
