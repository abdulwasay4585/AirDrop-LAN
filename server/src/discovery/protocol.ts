import crypto from 'crypto';

export interface DiscoveryMessage {
  deviceId: string;
  userId: string;
  publicKey: string;
  timestamp: number;
}

export interface SignedMessage {
  payload: DiscoveryMessage;
  signature: string;
}

export function signMessage(payload: DiscoveryMessage, secret: string): string {
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(payload));
  return hmac.digest('hex');
}

export function verifySignedMessage(data: string, secret: string): DiscoveryMessage | null {
  try {
    const parsed: SignedMessage = JSON.parse(data);
    const expectedSig = signMessage(parsed.payload, secret);
    
    const sigBuffer = Buffer.from(parsed.signature, 'hex');
    const expectedSigBuffer = Buffer.from(expectedSig, 'hex');

    if (sigBuffer.length === expectedSigBuffer.length && crypto.timingSafeEqual(expectedSigBuffer, sigBuffer)) {
      // Check timestamp to avoid stale replays (allow 5 mins gap)
      if (Date.now() - parsed.payload.timestamp > 5 * 60 * 1000) {
        return null;
      }
      return parsed.payload;
    }
  } catch (e) {
    // SyntaxError or Signature issue
  }
  return null;
}
