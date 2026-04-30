import crypto from 'crypto';

const SECRET = process.env.DISCOVERY_SECRET || 'dev_secret_key';

export const generateHMAC = (payload: string): string => {
    return crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
};

export const validateHMAC = (payload: string, digest: string): boolean => {
    const expected = generateHMAC(payload);
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(digest));
};

export const generateRandomToken = (bytes = 16): string => {
    return crypto.randomBytes(bytes).toString('hex');
};
