'use client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Download, QrCode, Share2 } from 'lucide-react';
import CopyButton from '@/components/CopyButton';
import type { Profile } from '@/lib/types';
import styles from './DesktopExperience.module.css';
import { cx, Notice, PageHeader, Panel } from './DesktopUi';

/**
 * Desktop Receive view: shares the customer's FacePay ID and a receive link
 * with a QR code. Mirrors the mobile ReceiveTab behavior using the existing
 * profile data, clipboard fallback, Web Share API, and client-side QR canvas
 * download. Receiving never requires biometric setup or a camera.
 */
export default function DesktopReceive({ profile }: { profile: Profile }) {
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
    <>
      <PageHeader
        eyebrow="Receive"
        title="Get paid by FacePay ID or QR"
        description="Share your FacePay ID or receive link so another signed-in customer can look you up, review the amount, and confirm simulated FPC from their own account. Receiving needs no biometric setup or camera."
      />

      {!facepayId ? (
        <Notice tone="warning">
          Your FacePay ID is not available yet. Refresh the page or contact the operator if this persists.
        </Notice>
      ) : (
        <div className={styles.receiveGrid}>
          <Panel
            title="Your FacePay ID"
            description="The sender looks up this ID on their Send screen. It is safe to share and cannot be used to take FPC."
          >
            <div className={styles.stack}>
              <div className={styles.idCard}>
                <p className={styles.idLabel}>FacePay ID</p>
                <p className={cx(styles.idValue, 'mono')}>{facepayId}</p>
                <div className={styles.buttonRow} style={{ marginTop: 12 }}>
                  <CopyButton value={facepayId} label="Copy FacePay ID" />
                  {receiveLink && <CopyButton value={receiveLink} label="Copy receive link" />}
                </div>
              </div>

              <div>
                <p className={styles.fieldLabel} style={{ marginBottom: 8 }}>
                  Receive link
                </p>
                <p className={styles.writeonceLink}>{receiveLink || 'Preparing link…'}</p>
                <div className={styles.buttonRow} style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    disabled={!receiveLink}
                    onClick={() => void handleShare()}
                    className={styles.secondaryButton}
                  >
                    <Share2 size={14} aria-hidden="true" /> Share receive link
                  </button>
                  <button
                    type="button"
                    disabled={!receiveLink}
                    onClick={handleDownloadQr}
                    className={styles.secondaryButton}
                  >
                    <Download size={14} aria-hidden="true" /> Download QR image
                  </button>
                </div>
                {shareNotice && (
                  <div style={{ marginTop: 10 }}>
                    <Notice tone="info">{shareNotice}</Notice>
                  </div>
                )}
              </div>

              <ul className={styles.orderedList} style={{ paddingLeft: 18 }}>
                <li>Anyone with the link can open it, but only a signed-in customer can pay.</li>
                <li>The sender chooses the amount and confirms on their own review screen.</li>
                <li>No face, palm, or camera step is needed to receive simulated FPC.</li>
                <li>Simulated FPC has no cash value and cannot be withdrawn.</li>
              </ul>
            </div>
          </Panel>

          <Panel className={styles.qrPanel}>
            <span
              style={{
                display: 'inline-grid',
                placeItems: 'center',
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'var(--d-soft-teal)',
                color: 'var(--d-teal-strong)',
              }}
              aria-hidden="true"
            >
              <QrCode size={19} />
            </span>
            <div>
              <h2 className={styles.qrTitle}>Scan to pay {profile.full_name}</h2>
              <p className={styles.qrNote} style={{ marginTop: 5, marginLeft: 'auto', marginRight: 'auto' }}>
                Opening this QR lets a signed-in customer jump to their Send screen with your FacePay ID filled in.
              </p>
            </div>

            {receiveLink ? (
              <>
                <div className={styles.qrFrame}>
                  <QRCodeSVG
                    value={receiveLink}
                    size={196}
                    marginSize={2}
                    bgColor="#ffffff"
                    fgColor="#0f172a"
                    title="QR code linking to your FacePay receive page"
                  />
                </div>
                <div ref={canvasWrapRef} className={styles.qrHidden} aria-hidden="true">
                  <QRCodeCanvas
                    value={receiveLink}
                    size={512}
                    marginSize={4}
                    bgColor="#ffffff"
                    fgColor="#10253F"
                  />
                </div>
                <p className={styles.qrCaption}>Simulated FPC — no cash value</p>
              </>
            ) : (
              <p className={styles.tiny} role="status">
                Preparing QR code…
              </p>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
