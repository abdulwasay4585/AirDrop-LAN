import ipaddr from 'ipaddr.js';

/**
 * Checks if the IP is physically mapped under standard private LAN assignments
 */
export const isPrivateLAN = (ipStr: string): boolean => {
    try {
        const addr = ipaddr.parse(ipStr.replace(/^::ffff:/, '')); // Strip IPv4-mapped generic proxies
        const range = addr.range();
        // Maps limits matching private IPv4 or typical Unicast bounds locally
        return ['private', 'uniqueLocal', 'linkLocal'].includes(range);
    } catch {
        return false;
    }
};

/**
 * Creates the normalized prefix string mapping matching generic CIDR limits.
 * Ex: `192.168.1.1` under bit 24 returns `192.168.1`
 */
export const getSubnetPrefix = (ipStr: string): string | null => {
    try {
        const addr = ipaddr.parse(ipStr.replace(/^::ffff:/, ''));
        if (addr.kind() === 'ipv4') {
            const arr = addr.toByteArray();
            return `ipv4:${arr[0]}.${arr[1]}.${arr[2]}`; // /24 exact match abstraction
        } else if (addr.kind() === 'ipv6') {
            const arr = (addr as ipaddr.IPv6).toNormalizedString().split(':');
            return `ipv6:${arr.slice(0, 4).join(':')}`; // /64 exact match abstraction
        }
        return null;
    } catch {
        return null;
    }
};
