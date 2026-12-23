import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  beginCustomerSensitiveFlow,
  buildCustomerExperienceUrl,
  CUSTOMER_EXPERIENCE_MIN_DESKTOP_WIDTH,
  customerExperienceForViewportWidth,
  getCustomerExperienceOverride,
  isCustomerSensitiveFlowActive,
  setCustomerExperienceOverride,
  subscribeCustomerSensitiveFlows,
} from '../../src/lib/customer-experience.ts';

function paramsOf(url) {
  return new URL(url, 'http://localhost').searchParams;
}

test('customer experience breakpoint matches requirements', () => {
  assert.equal(CUSTOMER_EXPERIENCE_MIN_DESKTOP_WIDTH, 1024);
  for (const width of [320, 390, 768, 1023]) {
    assert.equal(customerExperienceForViewportWidth(width), 'mobile', `${width}px is mobile`);
  }
  for (const width of [1024, 1280, 1440, 1920]) {
    assert.equal(customerExperienceForViewportWidth(width), 'desktop', `${width}px is desktop`);
  }
  assert.equal(customerExperienceForViewportWidth(Number.NaN), 'mobile');
});

test('mobile to desktop adds a mapped section while preserving query params and hash', () => {
  const url = buildCustomerExperienceUrl('desktop', '?tab=pay&to=FP-ABCDEFGH', '#review');
  assert.ok(url.startsWith('/customer/desktop?'));
  assert.ok(url.endsWith('#review'));
  const params = paramsOf(url);
  assert.equal(params.get('section'), 'send');
  assert.equal(params.get('tab'), 'pay');
  assert.equal(params.get('to'), 'FP-ABCDEFGH');
});

test('desktop to mobile adds a mapped tab while preserving query params and hash', () => {
  const url = buildCustomerExperienceUrl('mobile', '?section=send&to=FP-ABCDEFGH', '#review');
  assert.ok(url.startsWith('/customer/dashboard?'));
  assert.ok(url.endsWith('#review'));
  const params = paramsOf(url);
  assert.equal(params.get('tab'), 'pay');
  assert.equal(params.get('section'), 'send');
  assert.equal(params.get('to'), 'FP-ABCDEFGH');
});

test('receive helper link uses send/pay mapping in both directions', () => {
  assert.equal(
    paramsOf(buildCustomerExperienceUrl('desktop', '?to=FP-ABCDEFGH')).get('section'),
    'send'
  );
  assert.equal(
    paramsOf(buildCustomerExperienceUrl('desktop', '?tab=receive')).get('section'),
    'receive'
  );
  assert.equal(
    paramsOf(buildCustomerExperienceUrl('mobile', '?section=receive')).get('tab'),
    'receive'
  );
  assert.equal(
    paramsOf(buildCustomerExperienceUrl('mobile', '?section=security')).get('tab'),
    'security'
  );
  assert.equal(
    paramsOf(buildCustomerExperienceUrl('desktop', '?tab=alerts')).get('section'),
    'profile'
  );
});

test('valid existing target params and unknown params are preserved untouched', () => {
  assert.equal(
    buildCustomerExperienceUrl('desktop', '?section=activity&foo=bar&x=1', '#h'),
    '/customer/desktop?section=activity&foo=bar&x=1#h'
  );
  assert.equal(
    buildCustomerExperienceUrl('mobile', '?tab=pay&to=FP-XYZ12345'),
    '/customer/dashboard?tab=pay&to=FP-XYZ12345'
  );
  const unknown = buildCustomerExperienceUrl('desktop', '?foo=bar');
  assert.equal(unknown, '/customer/desktop?foo=bar');
  assert.equal(buildCustomerExperienceUrl('desktop', ''), '/customer/desktop');
  assert.equal(buildCustomerExperienceUrl('mobile', ''), '/customer/dashboard');
});

test('invalid target params are repaired while preserving the original params', () => {
  const desktop = buildCustomerExperienceUrl('desktop', '?section=bogus&tab=activity&keep=yes');
  const dp = paramsOf(desktop);
  assert.equal(dp.get('section'), 'activity');
  assert.equal(dp.get('tab'), 'activity');
  assert.equal(dp.get('keep'), 'yes');

  const mobile = buildCustomerExperienceUrl('mobile', '?tab=bogus&section=profile&keep=yes');
  const mp = paramsOf(mobile);
  assert.equal(mp.get('tab'), 'profile');
  assert.equal(mp.get('section'), 'profile');
  assert.equal(mp.get('keep'), 'yes');
});

test('desktop mobile-view override applies until it is cleared', () => {
  assert.equal(getCustomerExperienceOverride(), null);
  try {
    setCustomerExperienceOverride('mobile');
    assert.equal(getCustomerExperienceOverride(), 'mobile');
  } finally {
    setCustomerExperienceOverride(null);
  }
  assert.equal(getCustomerExperienceOverride(), null);
});

test('check balance offers exactly Face or Palm with no tap/peek bypass', () => {
  const modalSource = fs.readFileSync(
    new URL('../../src/components/CheckBalanceModal.tsx', import.meta.url),
    'utf8'
  );
  const providersSource = fs.readFileSync(
    new URL('../../src/components/AppProviders.tsx', import.meta.url),
    'utf8'
  );

  assert.match(modalSource, /Verify with Face/);
  assert.match(modalSource, /Verify with Palm/);
  assert.match(modalSource, /\/api\/biometrics\/verify/);
  assert.match(modalSource, /\/api\/biometrics\/verify\/palm/);
  assert.doesNotMatch(modalSource, /Tap to reveal|Quick peek|onReveal\('tap'\)/);
  assert.doesNotMatch(modalSource, /gesture/i);
  assert.doesNotMatch(providersSource, /'biometric' \| 'tap'/);
  assert.match(providersSource, /BalanceRevealMethod = 'face' \| 'palm'/);
});

test('desktop workspace exposes the Mobile view switch', () => {
  const desktopSource = fs.readFileSync(
    new URL('../../src/components/desktop/customer/DesktopExperience.tsx', import.meta.url),
    'utf8'
  );
  assert.match(desktopSource, /Switch to mobile view/);
  assert.match(desktopSource, /setCustomerExperienceOverride\('mobile'\)/);
});

test('sensitive flow tracker counts overlapping flows and notifies subscribers', () => {
  let notifications = 0;
  const unsubscribe = subscribeCustomerSensitiveFlows(() => {
    notifications += 1;
  });

  try {
    assert.equal(isCustomerSensitiveFlowActive(), false);
    const releaseA = beginCustomerSensitiveFlow('payment-a');
    const releaseB = beginCustomerSensitiveFlow('payment-b');
    assert.equal(isCustomerSensitiveFlowActive(), true);
    assert.equal(notifications, 2);

    releaseA();
    assert.equal(isCustomerSensitiveFlowActive(), true);
    assert.equal(notifications, 3);

    // Releasing the same registration twice is a no-op.
    releaseA();
    assert.equal(notifications, 3);

    releaseB();
    assert.equal(isCustomerSensitiveFlowActive(), false);
    assert.equal(notifications, 4);
  } finally {
    unsubscribe();
  }
});
