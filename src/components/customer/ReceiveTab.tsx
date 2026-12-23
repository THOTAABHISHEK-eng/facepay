'use client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import CopyButton from '@/components/CopyButton';
import type { Profile } from '@/lib/types';
import {
  Alert,
  Card,
  PageIntro,
  SectionTitle,
  QrIcon,
  secondaryButtonClass,
} from '@/components/ui';

/**
 * Receive money tab: share a FacePay ID or a QR link that pre-fills the payer's
 * Pay tab. Receiving never requires biometrics and moves no FPC until the
 * sender reviews and confirms their own payment.
 */
export default function ReceiveTab({ profile }: { profile: Profile }) {
  const [origin, setOrigin] = useState('');
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const facepayId = profile.facepay_id;
  const receiveLink = facepayId && origin ? `${origin}/pay?to=${encodeURIComponent(facepayId)}` : '';
  const shareText = facepayId
    ? `Pay me on FacePay (simulated FPC, no cash value). My FacePay ID is ${facepayId}.`
    : '';

  const handleShare = async () => {
    setShareNotice(null);
    if (!receiveLink) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'FacePay receive link', text: shareText, url: receiveLink });
        setShareNotice('Share sheet opened.');
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(receiveLink);
        setShareNotice('Sharing is not available in this browser, so the receive link was copied instead.');
        return;
      }
      setShareNotice('Sharing and clipboard are unavailable. Select the link above and copy it manually.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setShareNotice('Could not open the share sheet. Copy the link above instead.');
    }
  };

  const handleDownloadQr = () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) {
      setShareNotice('QR image is not ready yet. Try again in a moment.');
      return;
    }
    try {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `facepay-${facepayId || 'receive'}-qr.png`;
      link.click();
    } catch {
      setShareNotice('Could not download the QR image. Use the copy link option instead.');
    }
  };

  return (
    <div className="space-y-5">
      <PageIntro
        eyebrow="Receive"
        title="Get paid by FacePay ID or QR"
        description="Share your FacePay ID or QR link so another signed-in customer can find you, review the amount, and confirm a simulated FPC payment from their own account."
      />

      {!facepayId ? (
        <Alert tone="warning">
          Your FacePay ID is not available yet. Refresh the page or contact the operator if this persists.
        </Alert>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <Card className="space-y-4">
            <SectionTitle
              title="Your FacePay ID"
              description="The sender looks up this ID on their Pay tab. It is safe to share; it cannot be used to take FPC."
            />
            <div className="rounded-2xl border border-brand/20 bg-soft-blue p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-strong">FacePay ID</p>
              <p className="mt-1 break-all font-mono text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {facepayId}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton value={facepayId} label="Copy FacePay ID" />
                {receiveLink && <CopyButton value={receiveLink} label="Copy receive link" />}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Receive link</p>
              <p className="break-all rounded-xl border border-line bg-canvas px-3 py-2 font-mono text-xs text-muted">
                {receiveLink || 'Preparing link…'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!receiveLink}
                  onClick={() => void handleShare()}
                  className={secondaryButtonClass}
                >
                  Share receive link
                </button>
                <button
                  type="button"
                  disabled={!receiveLink}
                  onClick={handleDownloadQr}
                  className={secondaryButtonClass}
                >
                  Download QR image
                </button>
              </div>
              {shareNotice && <Alert tone="info">{shareNotice}</Alert>}
            </div>

            <ul className="space-y-2 border-t border-line pt-4 text-sm leading-6 text-muted">
              <li>• Anyone with the link can open it, but only a signed-in customer can pay.</li>
              <li>• The sender chooses the amount and confirms on their own review screen.</li>
              <li>• No face, palm, or camera step is needed to receive simulated FPC.</li>
              <li>• Simulated FPC has no cash value and cannot be withdrawn.</li>
            </ul>
          </Card>

          <Card className="flex flex-col items-center gap-4 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-soft-teal text-teal-strong">
              <QrIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Scan to pay {profile.full_name}</h2>
              <p className="mt-1 text-xs leading-5 text-muted">
                Opening this QR lets a signed-in customer jump to their Pay tab with your FacePay ID filled in.
              </p>
            </div>
            {receiveLink ? (
              <>
                <div className="relative rounded-2xl border border-teal/30 bg-white p-4 shadow-xl shadow-teal/15">
                  <span className="pointer-events-none absolute -left-1 -top-1 h-5 w-5 rounded-tl-xl border-l-2 border-t-2 border-teal" />
                  <span className="pointer-events-none absolute -right-1 -top-1 h-5 w-5 rounded-tr-xl border-r-2 border-t-2 border-teal" />
                  <span className="pointer-events-none absolute -bottom-1 -left-1 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-teal" />
                  <span className="pointer-events-none absolute -bottom-1 -right-1 h-5 w-5 rounded-br-xl border-b-2 border-r-2 border-teal" />
                  <QRCodeSVG
                    value={receiveLink}
                    size={196}
                    marginSize={2}
                    bgColor="#ffffff"
                    fgColor="#0f172a"
                    title="QR code linking to your FacePay receive page"
                  />
                </div>
                <div ref={canvasWrapRef} className="hidden" aria-hidden="true">
                  <QRCodeCanvas value={receiveLink} size={512} marginSize={4} bgColor="#ffffff" fgColor="#10253F" />
                </div>
                <p className="text-xs text-muted">Simulated FPC — no cash value</p>
              </>
            ) : (
              <p className="text-sm text-muted" role="status">
                Preparing QR code…
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
