import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBlockedIp,
  isBlockedIpv4,
  isBlockedIpv6,
  resolveAndValidateHost,
  validateMonitorUrlSyntax,
} from './ssrf';

test('blocks loopback, private, link-local, metadata, and reserved IPv4 addresses', () => {
  const blocked = [
    '0.0.0.0',
    '10.0.0.1',
    '10.255.255.254',
    '100.64.0.1',
    '127.0.0.1',
    '127.5.5.5',
    '169.254.169.254', // AWS/GCP/Azure metadata
    '169.254.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '198.18.0.1',
    '224.0.0.1',
    '255.255.255.255',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedIpv4(ip), true, `Expected IPv4 ${ip} to be blocked`);
    assert.equal(isBlockedIp(ip), true, `Expected IP ${ip} to be blocked`);
  }
});

test('allows globally routable public IPv4 addresses', () => {
  const allowed = ['1.1.1.1', '8.8.8.8', '93.184.216.34', '172.15.255.255', '172.32.0.1'];
  for (const ip of allowed) {
    assert.equal(isBlockedIpv4(ip), false, `Expected IPv4 ${ip} to be allowed`);
    assert.equal(isBlockedIp(ip), false, `Expected IP ${ip} to be allowed`);
  }
});

test('blocks IPv6 loopback, unspecified, ULA, link-local, multicast, and IPv4-mapped private addresses', () => {
  const blocked = [
    '::',
    '::1',
    'fc00::1',
    'fd12:3456:789a::1',
    'fe80::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:10.0.0.5',
    '64:ff9b::127.0.0.1',
    '2001:db8::1',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedIpv6(ip), true, `Expected IPv6 ${ip} to be blocked`);
  }
});

test('allows public IPv6 and public IPv4-mapped addresses', () => {
  assert.equal(isBlockedIpv6('2606:2800:220:1:248:1893:25c8:1946'), false);
  assert.equal(isBlockedIpv6('2606:4700:4700::1111'), false);
  assert.equal(isBlockedIpv6('::ffff:93.184.216.34'), false);
});

test('validates URL syntax, schemes, credentials, hostnames, and ports', () => {
  assert.equal(validateMonitorUrlSyntax('https://example.com/health').valid, true);
  assert.equal(validateMonitorUrlSyntax('http://example.com:80/status').valid, true);
  assert.equal(validateMonitorUrlSyntax('https://example.com:443/api').valid, true);

  assert.equal(validateMonitorUrlSyntax('file:///etc/passwd').valid, false);
  assert.equal(validateMonitorUrlSyntax('javascript:alert(1)').valid, false);
  assert.equal(validateMonitorUrlSyntax('ftp://example.com').valid, false);
  assert.equal(validateMonitorUrlSyntax('https://user:pass@example.com').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://localhost/admin').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://localhost./admin').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://metadata.google.internal./').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://service.internal/health').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://service.internal./health').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://127.0.0.1/').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://169.254.169.254/latest/meta-data/').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://[::1]/').valid, false);
  assert.equal(validateMonitorUrlSyntax('https://example.com:8443/').valid, false);
  assert.equal(validateMonitorUrlSyntax('http://example.com:22/').valid, false);
});

test('rejects DNS rebinding where a hostname resolves to a mix of public and private IPs', async () => {
  const mixedLookup = async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '127.0.0.1', family: 4 },
  ];
  const res = await resolveAndValidateHost('evil-rebind.example', mixedLookup);
  assert.equal(res.valid, false);
  assert.match(res.reason || '', /blocked/i);

  const safeLookup = async () => [{ address: '93.184.216.34', family: 4 }];
  const okRes = await resolveAndValidateHost('safe.example', safeLookup);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.addresses[0].address, '93.184.216.34');
});

test('handles DNS resolution failures cleanly', async () => {
  const failingLookup = async () => {
    throw new Error('ENOTFOUND');
  };
  const res = await resolveAndValidateHost('does-not-exist.invalid', failingLookup);
  assert.equal(res.valid, false);
  assert.match(res.reason || '', /DNS resolution failed/i);
});
