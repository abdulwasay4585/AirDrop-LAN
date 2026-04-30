import dgram from 'dgram';
import net from 'net';
import { EventEmitter } from 'events';
// @ts-ignore
import mdns from 'multicast-dns';
import { getValidInterfaces, getSubnetIPs } from '../utils/network';
import { DiscoveryMessage, signMessage, verifySignedMessage } from './protocol';

export class LanDiscoveryService extends EventEmitter {
  private mdnsInstance: any;
  private udpSocket: dgram.Socket;
  private verifiedPeers = new Map<string, DiscoveryMessage>();
  private activeIntervals: NodeJS.Timeout[] = [];
  
  constructor(private deviceId: string, private userId: string, private publicKey: string, private secret: string) {
    super();
    this.udpSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  }

  public getPeers() {
    return Array.from(this.verifiedPeers.entries()).map(([ip, payload]) => ({ ip, ...payload }));
  }

  public start() {
    this.startMDNS();
    this.startUDPBroadcast();
    this.startActiveScan();
  }

  public stop() {
    this.activeIntervals.forEach(clearInterval);
    this.activeIntervals = [];
    if (this.mdnsInstance) this.mdnsInstance.destroy();
    if (this.udpSocket) this.udpSocket.close();
  }

  private getMessage(): DiscoveryMessage {
    return {
      deviceId: this.deviceId,
      userId: this.userId,
      publicKey: this.publicKey,
      timestamp: Date.now()
    };
  }

  private startMDNS() {
    this.mdnsInstance = mdns();
    this.mdnsInstance.on('response', (response: any) => {
      for (const answer of response.answers) {
        if (answer.name === '_p2p-file._tcp.local' && answer.type === 'A') {
           // Ensure it's not our own interfaces responding
           const interfaces = getValidInterfaces().map(i => i.address);
           if (!interfaces.includes(answer.data)) {
             this.validatePeer(answer.data);
           }
        }
      }
    });

    // Query for peers on startup
    this.mdnsInstance.query({
      questions: [{ name: '_p2p-file._tcp.local', type: 'A' }]
    });

    const interval = setInterval(() => {
      const interfaces = getValidInterfaces();
      for (const iface of interfaces) {
        this.mdnsInstance.response({
          answers: [{
            name: '_p2p-file._tcp.local',
            type: 'A',
            ttl: 300,
            data: iface.address
          }]
        });
      }
    }, 10000);
    this.activeIntervals.push(interval);
  }

  private startUDPBroadcast() {
    this.udpSocket.on('message', (msg, rinfo) => {
      const parsed = verifySignedMessage(msg.toString(), this.secret);
      if (parsed && parsed.deviceId !== this.deviceId) {
        this.validatePeer(rinfo.address, parsed);
      }
    });

    this.udpSocket.bind(17891, () => {
      this.udpSocket.setBroadcast(true);
    });

    const interval = setInterval(() => {
      const msg = this.getMessage();
      const signed = signMessage(msg, this.secret);
      const buffer = Buffer.from(JSON.stringify({ payload: msg, signature: signed }));

      const interfaces = getValidInterfaces();
      for (const iface of interfaces) {
        const parts = iface.address.split('.');
        if (parts.length === 4) {
          const broadcastIp = `${parts[0]}.${parts[1]}.${parts[2]}.255`;
          this.udpSocket.send(buffer, 0, buffer.length, 17891, broadcastIp);
        }
      }
    }, 5000);
    this.activeIntervals.push(interval);
  }

  private async startActiveScan() {
    const scanAll = async () => {
      const interfaces = getValidInterfaces();
      if (!interfaces.length) return;

      const allIPs: string[] = [];
      for (const iface of interfaces) {
        allIPs.push(...getSubnetIPs(iface.address));
      }

      // Max 50 concurrent TCP probes
      const limit = 50;
      for (let i = 0; i < allIPs.length; i += limit) {
        const batch = allIPs.slice(i, i + limit);
        await Promise.all(batch.map(ip => this.scanHost(ip)));
      }
    };
    
    scanAll();
    const interval = setInterval(scanAll, 30000);
    this.activeIntervals.push(interval);
  }

  private async scanHost(ip: string, retries = 0): Promise<void> {
    try {
      const reachable = await this.checkTcpPort(ip, 3000, 2000);
      if (reachable) {
        this.validatePeer(ip);
      }
    } catch (e: any) {
      if (retries < 2 && (e.code === 'ECONNRESET' || e.code === 'ECONNREFUSED')) {
        const backoff = Math.pow(2, retries) * 1000;
        await new Promise(r => setTimeout(r, backoff));
        return this.scanHost(ip, retries + 1);
      }
    }
  }

  private checkTcpPort(host: string, port: number, timeout: number): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      socket.setTimeout(timeout);

      const cleanup = () => {
        socket.destroy();
      };

      socket.on('connect', () => {
        cleanup();
        resolve(true); 
      });

      socket.on('timeout', () => {
        cleanup();
        reject(new Error('TIMEOUT'));
      });

      socket.on('error', (err) => {
        cleanup();
        reject(err);
      });

      socket.connect(port, host);
    });
  }

  private validatePeer(ip: string, prevalidatedPayload?: DiscoveryMessage) {
    if (this.verifiedPeers.has(ip)) return;

    this.checkTcpPort(ip, 3000, 2000).then(success => {
      if (success) {
        const payload = prevalidatedPayload || {
          deviceId: 'unknown-device-' + ip,
          userId: 'anonymous',
          publicKey: 'none',
          timestamp: Date.now()
        };
        
        this.verifiedPeers.set(ip, payload);
        this.emit('peer:discovered', { ip, payload });
      }
    }).catch(() => {});
  }
}
