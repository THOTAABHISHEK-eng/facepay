import { describe, expect, it } from 'vitest';
import { appendRecognizedDigit, DIGIT_TEMPLATES, recognizeDigit, type Point } from './airWriteRecognition';
import { isPaymentApprovalReady } from './paymentApproval';

function verticalOne(): Point[] {
  return Array.from({ length: 20 }, (_, index) => ({
    x: .51 + Math.sin(index / 3) * .012,
    y: .1 + index * .04,
  }));
}

function closedZero(): Point[] {
  return Array.from({ length: 40 }, (_, index) => ({
    x: .5 + .24 * Math.cos(2 * Math.PI * index / 39),
    y: .5 + .42 * Math.sin(2 * Math.PI * index / 39),
  }));
}

function densify(path: Point[]): Point[] {
  const points: Point[] = [];
  for (let index = 1; index < path.length; index++) {
    const start = path[index - 1];
    const end = path[index];
    for (let step = 0; step < 8; step++) {
      const fraction = step / 8;
      points.push({
        x: start.x + (end.x - start.x) * fraction,
        y: start.y + (end.y - start.y) * fraction,
      });
    }
  }
  points.push(path[path.length - 1]);
  return points;
}

const goodPrerequisites = {
  pendingPayment: { recipientId: 'FP-12345678', amount: 100 },
  profile: { id: 'user-1', face_enrolled: true },
  palmVerified: true,
  palmProof: { gesture: 'open_palm', embedding: Array.from({ length: 16 }, (_, i) => i / 100) },
};

describe('air-written amount recognition', () => {
  it('recognizes a vertical 1 stroke', () => {
    expect(recognizeDigit(verticalOne())).toBe('1');
  });

  it('recognizes a closed 0 loop', () => {
    expect(recognizeDigit(closedZero())).toBe('0');
  });

  it('recognizes each configured 2–9 template', () => {
    for (const [digit, path] of Object.entries(DIGIT_TEMPLATES)) {
      expect(recognizeDigit(densify(path))).toBe(digit);
    }
  });

  it('concatenates separate recognized strokes into 100', () => {
    const digits = [verticalOne(), closedZero(), closedZero()].map(recognizeDigit);
    expect(digits).toEqual(['1', '0', '0']);
    const amount = digits.reduce<string | null>(
      (current, digit) => current !== null && digit !== null ? appendRecognizedDigit(current, digit) : null,
      '',
    );
    expect(amount).toBe('100');
  });

  it('rejects strokes with too few points', () => {
    expect(recognizeDigit([{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBeNull();
  });

  it('rejects invalid digits and amounts longer than nine digits', () => {
    expect(appendRecognizedDigit('10', 'x')).toBeNull();
    expect(appendRecognizedDigit('123456789', '0')).toBeNull();
    expect(appendRecognizedDigit('not-an-amount', '1')).toBeNull();
  });
});

describe('payment approval prerequisites', () => {
  it('allows approval only with a pending positive payment and a verified enrolled hand sample', () => {
    expect(isPaymentApprovalReady(goodPrerequisites)).toBe(true);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, profile: { id: 'user-1', face_enrolled: false } })).toBe(false);
  });

  it('requires a pending payment and account profile', () => {
    expect(isPaymentApprovalReady({ ...goodPrerequisites, pendingPayment: null })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, profile: null })).toBe(false);
  });

  it('requires the hand check to be verified and its sample to be well-formed', () => {
    expect(isPaymentApprovalReady({ ...goodPrerequisites, palmVerified: false })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, palmProof: null })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, palmProof: { gesture: 'unknown', embedding: Array(16).fill(0) } })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, palmProof: { gesture: 'fist', embedding: Array(15).fill(0) } })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, palmProof: { gesture: 'peace', embedding: [...Array(15).fill(0), Number.NaN] } })).toBe(false);
  });

  it('rejects missing recipients and invalid payment amounts', () => {
    expect(isPaymentApprovalReady({ ...goodPrerequisites, pendingPayment: { recipientId: '', amount: 10 } })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, pendingPayment: { recipientId: 'FP-1', amount: 0 } })).toBe(false);
    expect(isPaymentApprovalReady({ ...goodPrerequisites, pendingPayment: { recipientId: 'FP-1', amount: 1.2 } })).toBe(false);
  });
});
