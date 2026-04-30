import React from 'react';
import { Wifi, User } from 'lucide-react';
import type { Peer } from '../../hooks/useLanPeers';

export interface PeerListProps {
  peers: Peer[];
  isLoading?: boolean;
  onPeerSelect?: (socketId: string | null) => void;
  activePeerSocketId?: string | null;
  pendingPeerSocketId?: string | null;
  onPendingPeerSelect?: (socketId: string | null) => void;
  socket?: any;
}

export const PeerList: React.FC<PeerListProps> = ({ peers, isLoading, onPeerSelect, activePeerSocketId, pendingPeerSocketId, onPendingPeerSelect, socket }) => {

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center animate-pulse">
         <Wifi className="w-12 h-12 text-blue-100 dark:text-indigo-900/50 mb-4" />
         <p className="text-slate-500 dark:text-slate-400 font-medium tracking-wide text-sm">Discovering Local LAN Peers...</p>
      </div>
    );
  }

  // Filter out self from peer list
  const otherPeers = peers.filter(p => p.socketId !== socket?.id);

  if (otherPeers.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-900 flex flex-col items-center gap-3">
         <Wifi className="w-8 h-8 text-slate-300 dark:text-slate-600" />
         No other devices found on this network.
      </div>
    );
  }

  const handleConnect = (peer: Peer) => {
    const peerSocketId = peer.socketId!;
    
    if (activePeerSocketId === peerSocketId) {
      // Toggle off session
      if (socket) {
        const myDevice = peers.find(p => p.socketId === socket?.id) || { deviceId: 'A Local Device' };
        socket.emit('tunnel:disconnect', { targetSocketId: peerSocketId, sourceDevice: myDevice.deviceId });
      }
      if (onPeerSelect) onPeerSelect(null);
      return;
    }
    
    // Broadcast notification to target peer
    if (socket) {
      const myDevice = peers.find(p => p.socketId === socket?.id) || { deviceId: 'A Local Device' };
      socket.emit('tunnel:request', { targetSocketId: peerSocketId, sourceDevice: myDevice.deviceId });
      if (onPendingPeerSelect) onPendingPeerSelect(peerSocketId);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full" role="list">
      {otherPeers.map(peer => (
        <div 
          key={peer.socketId} 
          tabIndex={0}
          role="listitem"
          className="bg-white dark:bg-slate-800/80 rounded-2xl shadow-sm hover:shadow-md transition-all p-5 flex flex-col gap-4 border border-slate-100 dark:border-slate-700/50 focus:outline-none focus:ring-2 focus:ring-indigo-500 group"
          onKeyDown={(e) => {
             if (e.key === 'Enter' || e.key === ' ') {
               e.preventDefault();
               handleConnect(peer);
             }
          }}
        >
          <div className="flex justify-between items-start">
            <h3 className="font-bold text-base text-slate-800 dark:text-slate-100 break-all">{peer.deviceId}</h3>
            <div className="flex flex-col items-end shrink-0 ml-2">
              <span className="flex items-center text-emerald-500 dark:text-emerald-400 font-bold text-xs gap-1 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-500/20 shadow-sm" aria-label="Online status">
                <span className="w-1.5 h-1.5 bg-emerald-500 dark:bg-emerald-400 rounded-full animate-pulse mr-0.5 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
                ONLINE
              </span>
            </div>
          </div>
          
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 grid grid-cols-1 gap-2.5 bg-slate-50/50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
            <span className="flex items-center gap-2">
               <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-label="Device" />
               {peer.deviceId}
            </span>
             <span className="flex items-center gap-2">
               <Wifi className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" aria-label="Signal Strength" />
               Secure Sync Link
            </span>
          </div>
          
          <button 
             className={`mt-1 py-2 px-4 rounded-xl text-sm font-bold transition-all focus:ring-2 focus:ring-offset-1 focus:outline-none focus:ring-indigo-500 flex items-center justify-center gap-2 ${pendingPeerSocketId === peer.socketId ? 'bg-slate-100 dark:bg-slate-700 text-slate-400 dark:text-slate-500 cursor-wait' : activePeerSocketId === peer.socketId ? 'bg-emerald-500 text-white hover:bg-emerald-600 shadow-md shadow-emerald-500/20' : 'bg-indigo-50 dark:bg-indigo-900/40 hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-500 text-indigo-600 dark:text-indigo-400 cursor-pointer border border-indigo-100 dark:border-indigo-800/50 shadow-sm hover:shadow-indigo-500/20'}`}
             onClick={(e) => { e.stopPropagation(); handleConnect(peer); }}
             aria-busy={pendingPeerSocketId === peer.socketId}
          >
            {pendingPeerSocketId === peer.socketId ? <><Wifi className="w-4 h-4 animate-ping absolute" /><span className="opacity-0">Wait</span>Waiting for Accept...</> : activePeerSocketId === peer.socketId ? 'Secure Tunnel Active' : 'Initiate Secure Tunnel'}
          </button>
        </div>
      ))}
    </div>
  );
};
