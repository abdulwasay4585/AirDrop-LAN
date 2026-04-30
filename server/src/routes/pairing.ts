import { Router, Request, Response } from 'express';
import { generateHMAC, generateRandomToken, validateHMAC } from '../utils/cryptoUtils';

const router = Router();

export interface QrPayload {
    offer: any;
    signalingRoom: string;
    expiresAt: number;
    hmac?: string;
}

// Generates the initial explicit QR block for Desktop rendering
router.post('/qr', (req: Request, res: Response) => {
    try {
        const { offer } = req.body;
        if (!offer) {
             return res.status(400).json({ error: { code: 'MISSING_OFFER', message: 'WebRTC Offer strictly required.' }});
        }

        const signalingRoom = generateRandomToken(16); // High entropy constraint avoiding P2P overlaps
        const expiresAt = Date.now() + 60000; // 60-sec firm bounds

        const payloadToSign = JSON.stringify({ offer, signalingRoom, expiresAt });
        const hmac = generateHMAC(payloadToSign);

        const finalPayload: QrPayload = { offer, signalingRoom, expiresAt, hmac };
        
        res.json({ success: true, payload: finalPayload });
    } catch (e: any) {
        res.status(500).json({ error: { code: 'CRYPTO_ERROR', message: 'Failed mapping cryptographic tokens' }});
    }
});

// Verifies generic optical inputs natively over Mobile lens submissions
router.post('/qr/verify', (req: Request, res: Response) => {
    try {
        const { payload } = req.body;
        const { offer, signalingRoom, expiresAt, hmac } = payload as QrPayload;

        if (!offer || !signalingRoom || !expiresAt || !hmac) {
             return res.status(400).json({ error: { code: 'INVALID_PAYLOAD', message: 'Payload exactly missing matching array structures.' }});
        }

        const payloadToVerify = JSON.stringify({ offer, signalingRoom, expiresAt });
        if (!validateHMAC(payloadToVerify, hmac)) {
            // Drop invalid cryptographic targets instantly
            return res.status(403).json({ error: { code: 'TAMPER_EVIDENT', message: 'Cryptographic mapping dropped completely.' }});
        }

        if (Date.now() > expiresAt) {
             return res.status(403).json({ error: { code: 'EXPIRED', message: 'Token sequence effectively dropped tracking > 60s generic timeout bounds' }});
        }

        res.json({ success: true, message: 'Valid Signal' });
    } catch (e: any) {
        res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Verification logic bounds corrupted structurally.' }});
    }
});

export default router;
