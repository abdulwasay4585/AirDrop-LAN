import os from 'os';

export function getValidInterfaces() {
  const nets = os.networkInterfaces();
  const validInterfaces: { name: string; address: string; netmask: string; mac: string; cidr: string }[] = [];

  const excludePattern = /^(docker|wg|tun|lo)/i;

  for (const name of Object.keys(nets)) {
    if (excludePattern.test(name)) continue;
    
    for (const net of nets[name]!) {
      // Node 18+ uses family: 'IPv4' (string) 
      // Older uses family: 4 (number)
      const isV4 = net.family === 'IPv4' || net.family === 4 as unknown as string;
      
      if (isV4 && !net.internal) {
        validInterfaces.push({
          name,
          address: net.address,
          netmask: net.netmask,
          mac: net.mac,
          cidr: net.cidr || `${net.address}/24`
        });
      }
    }
  }

  return validInterfaces;
}

export function getSubnetIPs(baseIp: string): string[] {
  // very simple fallback assuming 255.255.255.0 locally
  const parts = baseIp.split('.');
  if (parts.length !== 4) return [];
  const ips: string[] = [];
  for (let i = 1; i <= 254; i++) {
    // don't include self
    const ip = `${parts[0]}.${parts[1]}.${parts[2]}.${i}`;
    if (ip !== baseIp) {
      ips.push(ip);
    }
  }
  return ips;
}
