import { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';

export interface Peer {
  ip: string;
  deviceId: string;
  userId: string;
  publicKey: string;
  timestamp: number;
  socketId?: string;
}

export const useLanPeers = () => {
  const [peers, setPeers] = useState<Peer[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const s = io();
    setSocket(s); // Triggers a re-render so children get the real socket

    let debounceTimer: ReturnType<typeof setTimeout>;
    const incomingPeersMap = new Map<string, Peer>();

    const updateUI = () => {
      setPeers(Array.from(incomingPeersMap.values()));
    };

    s.on('peer:sync', (initialPeers: Peer[]) => {
      initialPeers.forEach(p => incomingPeersMap.set(p.socketId || p.ip, p));
      updateUI();
    });

    s.on('peer:discovered', (peer: Peer) => {
      incomingPeersMap.set(peer.socketId || peer.ip, peer);
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(updateUI, 200);
    });

    s.on('peer:disconnected', (data: { socketId: string }) => {
      incomingPeersMap.delete(data.socketId);
      updateUI();
    });

    return () => {
      clearTimeout(debounceTimer);
      s.disconnect();
    };
  }, []);

  return { peers, socket };
};
