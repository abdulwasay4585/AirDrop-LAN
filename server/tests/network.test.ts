import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateLanOnly } from '../src/middleware/validateLanOnly';

describe('validateLanOnly Middleware Networks', () => {
    let req: any, res: any, next: any;

    beforeEach(() => {
        res = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn()
        };
        next = vi.fn();
    });

    it('rejects IPv4 identical loopbacks dropping distinctly', () => {
        req = { ip: '127.0.0.1', body: { targetIp: '127.0.0.1' }, connection: {} };
        validateLanOnly(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403); // Not considered natively Private
    });

    it('rejects public internet connections securely', () => {
        req = { ip: '8.8.8.8', body: { targetIp: '8.8.4.4' }, connection: {} };
        validateLanOnly(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
    });

    it('rejects disparate disconnected internal explicit proxies', () => {
        // Different /24 subsets 
        req = { ip: '192.168.1.50', body: { targetIp: '192.168.2.50' }, connection: {} };
        validateLanOnly(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
            error: expect.objectContaining({ code: 'NOT_SAME_LAN' })
        }));
    });

    it('allows physically matched subnets bypassing bounds correctly', () => {
        req = { ip: '10.0.0.5', body: { targetIp: '10.0.0.252' }, connection: {} };
        validateLanOnly(req, res, next);
        expect(next).toHaveBeenCalled(); // Handshake proceeds successfully
    });

    it('intercepts and allows matching IPv6 ULA bounds effortlessly', () => {
        req = { ip: 'fd12:3456:789a:1::1', body: { targetIp: 'fd12:3456:789a:1::2' }, connection: {} };
        validateLanOnly(req, res, next);
        expect(next).toHaveBeenCalled(); // ULA overlaps properly matching 64 bits
    });
});
