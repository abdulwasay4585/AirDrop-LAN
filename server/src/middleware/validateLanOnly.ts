import { Request, Response, NextFunction } from 'express';
import { isPrivateLAN, getSubnetPrefix } from '../utils/networkUtils';

export const validateLanOnly = (req: Request, res: Response, next: NextFunction) => {
    try {
        const clientIp = req.ip || req.connection.remoteAddress || '';
        const targetIp = req.body.targetIp;

        if (!targetIp) {
             return res.status(400).json({ error: { code: 'MISSING_TARGET_IP', message: 'Target IP is required strictly via the body schema' }});
        }

        if (!isPrivateLAN(clientIp) || !isPrivateLAN(targetIp)) {
            console.warn(`LAN_REJECT: External tracking caught. Client: ${clientIp}, Target: ${targetIp}`);
            return res.status(403).json({ error: { code: 'NOT_PRIVATE', message: 'Connections must originate precisely upon Private internal mappings' } });
        }

        const clientSubnet = getSubnetPrefix(clientIp);
        const targetSubnet = getSubnetPrefix(targetIp);

        if (!clientSubnet || !targetSubnet || clientSubnet !== targetSubnet) {
            console.warn(`LAN_REJECT: Subnet disjoint mismatch. Client Subnet: ${clientSubnet}, Target Subnet: ${targetSubnet}`);
            return res.status(403).json({ error: { code: 'NOT_SAME_LAN', message: 'Nodes map securely outside explicit 255.255.255.0 subnet routing constraints' } });
        }

        next();
    } catch (error) {
        console.error('LAN validation wrapper collapsed:', error);
        res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Network check aborted securely.' }});
    }
};
