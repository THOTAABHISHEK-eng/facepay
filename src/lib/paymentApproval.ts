const ENROLLED_HAND_POSES = new Set(['open_palm', 'fist', 'thumbs_up', 'peace']);

type PaymentApprovalPrerequisites = {
  pendingPayment: { recipientId: string; amount: number } | null;
  profile: { id: string; face_enrolled?: boolean } | null;
  palmVerified: boolean;
  palmProof: { gesture: string; embedding: number[] } | null;
};

export function isPaymentApprovalReady({
  pendingPayment,
  profile,
  palmVerified,
  palmProof,
}: PaymentApprovalPrerequisites): boolean {
  return Boolean(
    pendingPayment?.recipientId
      && Number.isSafeInteger(pendingPayment.amount)
      && pendingPayment.amount > 0
      && profile?.id
      && profile.face_enrolled === true
      && palmVerified
      && palmProof
      && ENROLLED_HAND_POSES.has(palmProof.gesture)
      && palmProof.embedding.length === 16
      && palmProof.embedding.every(Number.isFinite),
  );
}
