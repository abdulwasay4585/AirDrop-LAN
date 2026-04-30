import { useState, useCallback, useEffect } from 'react';
import { Network, QrCode, MonitorDown, Send, FileUp, ShieldCheck, Sun, Moon, Zap, UserCircle, XCircle } from 'lucide-react';
import { QrPairingModal } from './components/QrPairingModal/QrPairingModal';
import { PeerList } from './components/PeerList/PeerList';
import { TransferProgress } from './components/TransferProgress/TransferProgress';
import { ReceiveProgress } from './components/TransferProgress/ReceiveProgress';
import { useLanPeers } from './hooks/useLanPeers';

function App() {
  const [pairingMode, setPairingMode] = useState<'share' | 'scan' | null>(null);
  const [activeTab, setActiveTab] = useState<'lan' | 'optical'>('lan');
  const [isDragging, setIsDragging] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [activeTransferIndex, setActiveTransferIndex] = useState(0);
  const { peers, socket } = useLanPeers();
  const [activePeerSocketId, setActivePeerSocketId] = useState<string | null>(null);
  const [pendingPeerSocketId, setPendingPeerSocketId] = useState<string | null>(null);
  const [incomingTransfers, setIncomingTransfers] = useState<{name: string, fileId: string, size: number, senderSocketId: string}[]>([]);
  const [toastMessage, setToastMessage] = useState<{title: string, message: string, type?: 'info'|'success'|'error'} | null>(null);
  const [incomingRequest, setIncomingRequest] = useState<{sourceSocketId: string, sourceDevice: string} | null>(null);
  
  // Theme Toggle Structure
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark' || 
      (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    if (socket) {
      socket.on('tunnel:request', (data: { sourceSocketId: string, sourceDevice: string }) => {
        setIncomingRequest(data);
      });
      
      socket.on('tunnel:accept', (data: { sourceSocketId: string, sourceDevice: string }) => {
        setActivePeerSocketId(data.sourceSocketId);
        setPendingPeerSocketId(null);
        setToastMessage({ title: 'Connection Established', message: `${data.sourceDevice} accepted your tunnel.`, type: 'success' });
        setTimeout(() => setToastMessage(null), 4000);
      });

      socket.on('tunnel:reject', (data: { sourceSocketId: string, sourceDevice: string }) => {
        setPendingPeerSocketId(null);
        setToastMessage({ title: 'Connection Declined', message: `${data.sourceDevice} rejected your tunnel.`, type: 'error' });
        setTimeout(() => setToastMessage(null), 4000);
      });

      socket.on('tunnel:disconnect', (data: { sourceSocketId: string, sourceDevice: string }) => {
        setActivePeerSocketId(current => {
          if (current === data.sourceSocketId) {
            setToastMessage({ title: 'Disconnected', message: `${data.sourceDevice} closed the connection.`, type: 'info' });
            setTimeout(() => setToastMessage(null), 4000);
            return null;
          }
          return current;
        });
      });

      socket.on('transfer:incoming', (payload: { fileId: string, name: string, size: number, senderSocketId: string }) => {
        console.log('[App] Got transfer:incoming', payload);
        setIncomingTransfers(prev => {
          if (prev.find(t => t.fileId === payload.fileId)) return prev;
          return [...prev, payload];
        });
      });
    }
    return () => {
      if (socket) {
        socket.off('tunnel:request');
        socket.off('tunnel:accept');
        socket.off('tunnel:reject');
        socket.off('tunnel:disconnect');
        socket.off('transfer:incoming');
      }
    };
  }, [socket]);

  const onQrPaired = useCallback((peerSocketId: string) => {
    console.log('[QR] Paired with socket:', peerSocketId);
    // Establish a tunnel connection with the scanned peer
    if (socket) {
      const myDevice = peers.find(p => p.socketId === socket?.id) || { deviceId: 'A Local Device' };
      socket.emit('tunnel:request', { targetSocketId: peerSocketId, sourceDevice: myDevice.deviceId });
      setPendingPeerSocketId(peerSocketId);
    }
    setPairingMode(null);
    setToastMessage({ title: 'QR Paired', message: 'Connecting to scanned device...', type: 'info' });
    setTimeout(() => setToastMessage(null), 4000);
  }, [socket, peers]);

  // Handle native camera QR scans via URL parameters
  useEffect(() => {
    if (socket && peers.length > 0) { // Wait for socket and basic init
      const params = new URLSearchParams(window.location.search);
      const pairSocketId = params.get('pair');
      if (pairSocketId) {
        // Clear the URL so we don't try to re-pair on reload
        window.history.replaceState({}, document.title, window.location.pathname);
        // Add a slight delay to ensure socket is fully ready and peer list is somewhat populated
        setTimeout(() => onQrPaired(pairSocketId), 500);
      }
    }
  }, [socket, peers.length > 0, onQrPaired]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setStagedFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files)]);
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-blue-200 dark:selection:bg-indigo-500 transition-colors duration-300">
      
      {/* Premium Header */}
      <nav className="glass-panel sticky top-0 z-30 px-4 md:px-8 py-4 flex items-center justify-between shadow-sm dark:shadow-slate-900/50">
        <div className="flex items-center gap-3 md:gap-4">
          <div className="bg-gradient-to-br from-blue-600 to-indigo-600 text-white p-2 md:p-2.5 rounded-xl md:rounded-2xl shadow-lg shadow-indigo-200/50 dark:shadow-indigo-900/50 hover:rotate-3 hover:scale-105 transition-transform duration-300">
            <Network className="w-5 h-5 md:w-6 md:h-6" />
          </div>
          <div className="flex flex-col justify-center">
            <h1 className="text-lg md:text-xl font-extrabold tracking-tight text-slate-800 dark:text-white leading-tight">Air<span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">Drop</span> LAN</h1>
            <p className="text-[9px] md:text-[11px] uppercase tracking-wider text-slate-400 font-bold mt-0.5"><ShieldCheck className="w-3 h-3 inline mr-1 text-emerald-500 mb-0.5" />E2E Encrypted</p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-4">
          
          {/* User Feature Acccount Settings mapping Billing Constraints */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
             <Zap className="w-3.5 h-3.5 text-amber-500" />
             <span className="text-xs font-bold text-amber-700 dark:text-amber-500">Premium Active</span>
          </div>

          <button 
           onClick={() => setIsDarkMode(!isDarkMode)}
           className="p-2.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-amber-300 transition-colors bg-slate-100 dark:bg-slate-800 rounded-full shadow-inner"
          >
           {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button className="p-2 text-slate-400 hover:text-indigo-500 transition-colors">
            <UserCircle className="w-6 h-6" />
          </button>

          <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1"></div>

          <button 
           onClick={() => setPairingMode('share')}
           className="hidden lg:flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-200 dark:hover:border-indigo-500 hover:text-blue-600 dark:hover:text-indigo-400 hover:bg-blue-50 dark:hover:bg-slate-800/50 rounded-xl transition-all shadow-sm group"
          >
            <QrCode className="w-4 h-4 group-hover:scale-110 transition-transform" /> Optical Share
          </button>
          
          <button 
           onClick={() => setPairingMode('scan')}
           className="flex items-center gap-2 px-3 py-2 md:px-5 md:py-2.5 text-xs md:text-sm font-bold bg-slate-900 dark:bg-indigo-600 text-white hover:bg-indigo-600 dark:hover:bg-indigo-500 hover:-translate-y-0.5 rounded-xl shadow-lg shadow-slate-200 dark:shadow-indigo-900/40 transition-all duration-300 active:scale-95 group"
          >
            <MonitorDown className="w-4 h-4 md:w-5 md:h-5 group-hover:animate-pulse" /> <span className="hidden sm:inline">Scan Device</span>
          </button>
        </div>
      </nav>

      {/* Main Structure Layout */}
      <main className="max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-10">
         <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            
            {/* Left Bound - Peers & Signaling */}
            <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-6 animate-in slide-in-from-left duration-700 fade-in fill-mode-both">
                <div className="bg-white dark:bg-slate-900/50 rounded-2xl md:rounded-3xl shadow-xl dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)] border border-slate-100 dark:border-slate-800/80 focus-within:ring-2 overflow-hidden transition-all duration-300 hover:shadow-2xl">
                    <div className="border-b border-slate-50 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/80 p-4 md:p-5 px-5 md:px-8 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
                        <h2 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 text-base md:text-lg">
                           <Network className="w-5 h-5 text-indigo-500 dark:text-indigo-400" /> Active Local Peers
                        </h2>
                        <div className="flex bg-slate-100/80 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200/50 dark:border-slate-700">
                           <button onClick={() => setActiveTab('lan')} className={`px-3 md:px-4 py-1.5 text-[10px] md:text-xs tracking-wide font-bold rounded-lg transition-all duration-300 ${activeTab === 'lan' ? 'bg-white dark:bg-slate-950 shadow-sm text-indigo-600 dark:text-indigo-400 scale-105' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>LAN Mode</button>
                           <button onClick={() => setActiveTab('optical')} className={`px-3 md:px-4 py-1.5 text-[10px] md:text-xs tracking-wide font-bold rounded-lg transition-all duration-300 ${activeTab === 'optical' ? 'bg-white dark:bg-slate-950 shadow-sm text-indigo-600 dark:text-indigo-400 scale-105' : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'}`}>Optical Handshakes</button>
                        </div>
                    </div>
                    
                    <div className="p-10 flex flex-col items-center justify-center min-h-[420px] bg-gradient-to-b from-white dark:from-slate-900 to-slate-50/50 dark:to-slate-900/50">
                        {activeTab === 'optical' ? (
                            <div className="max-w-sm flex flex-col items-center justify-center text-center animate-in fade-in zoom-in duration-500">
                                <div className="bg-emerald-50 dark:bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 p-5 rounded-3xl mb-6 shadow-inner ring-1 ring-emerald-100 dark:ring-emerald-500/20">
                                  <QrCode className="w-12 h-12" />
                                </div>
                                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-3">Physical Secure Bridges</h3>
                                <p className="text-slate-500 dark:text-slate-400 leading-relaxed font-medium">Optical limits avoid complex LAN discovery natively enforcing physical proximity via HMAC arrays.</p>
                            </div>
                        ) : (
                           <div className="w-full h-full">
                              <PeerList 
                                 peers={peers} 
                                 isLoading={peers.length === 0} 
                                 activePeerSocketId={activePeerSocketId}
                                 onPeerSelect={setActivePeerSocketId}
                                 pendingPeerSocketId={pendingPeerSocketId}
                                 onPendingPeerSelect={setPendingPeerSocketId}
                                 socket={socket}
                              />
                           </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Right Bound - Transfers & Dropzone */}
            <div className="lg:col-span-5 xl:col-span-4 flex flex-col h-full animate-in slide-in-from-right duration-700 fade-in fill-mode-both">
                <div className="bg-white dark:bg-slate-900/50 rounded-2xl md:rounded-3xl shadow-xl dark:shadow-[0_8px_30px_rgb(0,0,0,0.2)] border border-slate-100 dark:border-slate-800/80 flex flex-col flex-1 overflow-hidden transition-all duration-300 hover:shadow-2xl">
                    <div className="border-b border-slate-50 dark:border-slate-800/80 p-4 md:p-5 px-5 md:px-8 bg-white/50 dark:bg-slate-900/80">
                        <h2 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2.5 text-base md:text-lg">
                           <Send className="w-5 h-5 text-emerald-500 dark:text-emerald-400" /> Transfer Queues
                        </h2>
                    </div>
                    <div className="p-4 md:p-6 flex-1 flex flex-col">
                        <div 
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={`flex-1 min-h-[160px] max-h-[220px] mb-6 border-2 border-dashed rounded-2xl p-4 md:p-6 flex flex-col items-center justify-center text-center transition-all duration-300 ${isDragging ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 scale-[1.02] shadow-inner rotate-1' : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/50 dark:hover:bg-slate-800/50'}`}
                        >
                            <input 
                              type="file" 
                              id="file-upload" 
                              multiple 
                              className="hidden cursor-pointer" 
                              onChange={(e) => {
                                 const fileList = e.target.files;
                                 if (fileList && fileList.length > 0) {
                                   const newFiles = Array.from(fileList);
                                   setStagedFiles(prev => [...prev, ...newFiles]);
                                 }
                                 
                                 // Clear value asynchronously to prevent DOM un-linking before React state processes
                                 setTimeout(() => {
                                   e.target.value = ''; 
                                 }, 0);
                              }} 
                            />
                            <div className={`p-4 rounded-full mb-3 transition-colors duration-300 ${isDragging ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 animate-bounce' : 'bg-white dark:bg-slate-800 text-slate-300 dark:text-slate-600 shadow-sm text-center mx-auto hover:text-indigo-500 hover:rotate-12 transition-all'}`}>
                               <FileUp className="w-8 h-8" />
                            </div>
                            <h3 className={`font-bold text-md mb-2 ${isDragging ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-400'}`}>
                               {isDragging ? 'Drop to Queue!' : 'Drag & Drop files'}
                            </h3>
                            <label htmlFor="file-upload" className="cursor-pointer px-5 py-2 mt-1 bg-indigo-500 hover:bg-indigo-600 text-white font-bold rounded-xl transition-all hover:-translate-y-0.5 shadow-[0_4px_10px_rgba(99,102,241,0.3)] text-sm inline-block">
                               Browse Files...
                            </label>
                        </div>
                        
                        {/* Staged Files UI */}
                        {stagedFiles.length > 0 && (
                          <div className="mb-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl p-4 border border-slate-200 dark:border-slate-800">
                             <div className="flex justify-between items-center mb-3">
                               <h3 className="font-bold text-sm text-slate-700 dark:text-slate-300">Staged Files ({stagedFiles.length})</h3>
                               <button 
                                 disabled={!activePeerSocketId}
                                 onClick={() => {
                                    setQueuedFiles(prev => [...prev, ...stagedFiles]);
                                    setStagedFiles([]);
                                 }}
                                 className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg transition-all shadow-md"
                               >
                                 {activePeerSocketId ? 'Send Files' : 'Select a Peer First'}
                               </button>
                             </div>
                             <div className="flex flex-col gap-2 max-h-[140px] overflow-y-auto pr-1">
                               {stagedFiles.map((f, i) => (
                                 <div key={i} className="flex justify-between items-center bg-white dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-700/50 shadow-sm animate-in fade-in slide-in-from-bottom-2">
                                   <div className="flex items-center gap-2 overflow-hidden">
                                      <FileUp className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                      <span className="text-xs font-bold truncate text-slate-600 dark:text-slate-300 max-w-[160px] md:max-w-[200px]">{f.name}</span>
                                   </div>
                                   <div className="flex items-center gap-3 shrink-0">
                                      <span className="text-[10px] font-medium text-slate-400">{(f.size / (1024*1024)).toFixed(2)} MB</span>
                                      <button onClick={() => setStagedFiles(prev => prev.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-red-500 transition-colors">
                                        <XCircle className="w-4 h-4" />
                                      </button>
                                   </div>
                                 </div>
                               ))}
                             </div>
                          </div>
                        )}
                        
                        {/* Real-time Transfer Queues bound securely to WebRTC limits */}
                        <div className="flex-1 overflow-y-auto w-full flex flex-col gap-3">
                            {queuedFiles.length === 0 && stagedFiles.length === 0 && incomingTransfers.length === 0 ? (
                               <p className="text-sm font-medium text-slate-400 dark:text-slate-600 text-center mt-6">
                                  No active WebRTC DataChannels mapping files
                               </p>
                            ) : (
                               <>
                                 {/* Outgoing Files */}
                                 {queuedFiles.map((file, i) => (
                                     <TransferProgress 
                                        key={`out-${file.name}-${i}`} 
                                        fileName={file.name} 
                                        totalBytes={file.size} 
                                        fileObject={file}
                                        socket={socket}
                                        targetSocketId={activePeerSocketId}
                                        isActive={i === activeTransferIndex}
                                        onFinished={() => setActiveTransferIndex(prev => prev + 1)}
                                        onCancel={() => {
                                          setQueuedFiles(prev => prev.filter((_, idx) => idx !== i));
                                          if (i === activeTransferIndex) setActiveTransferIndex(prev => prev + 1);
                                        }} 
                                     />
                                 ))}
                                 
                                 {/* Incoming Files */}
                                 {incomingTransfers.map((transfer) => (
                                     <ReceiveProgress
                                       key={`in-${transfer.fileId}`}
                                       fileId={transfer.fileId}
                                       fileName={transfer.name}
                                       totalBytes={transfer.size}
                                       socket={socket}
                                       senderSocketId={transfer.senderSocketId}
                                       onCancel={() => setIncomingTransfers(prev => prev.filter(t => t.fileId !== transfer.fileId))}
                                     />
                                 ))}
                               </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

         </div>
      </main>

      {pairingMode && (
         <QrPairingModal 
            mode={pairingMode} 
            socketId={socket?.id}
            deviceName={peers.find(p => p.socketId === socket?.id)?.deviceId}
            onPaired={onQrPaired}
            onCancel={() => setPairingMode(null)}
         />
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed top-24 md:top-20 right-4 z-50 animate-in fade-in slide-in-from-top-5 duration-300">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-[0_8px_30px_rgb(0,0,0,0.12)] rounded-xl p-4 flex gap-3 items-start max-w-sm">
             <div className={`p-2 rounded-lg ${toastMessage.type === 'error' ? 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400' : toastMessage.type === 'success' ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400' : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400'}`}>
               <ShieldCheck className="w-5 h-5" />
             </div>
             <div className="pt-0.5">
               <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">{toastMessage.title}</h4>
               <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-relaxed">{toastMessage.message}</p>
             </div>
          </div>
        </div>
      )}

      {/* Interactive Handshake Request Toast */}
      {incomingRequest && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 md:bottom-auto md:left-auto md:top-20 md:right-4 md:translate-x-0 z-50 animate-in fade-in slide-in-from-bottom-5 md:slide-in-from-top-5 duration-300">
          <div className="bg-white dark:bg-slate-800 border-2 border-indigo-500/20 shadow-[0_20px_50px_rgba(99,102,241,0.2)] rounded-2xl p-5 w-[340px] flex flex-col gap-4">
             <div className="flex gap-3 items-start">
               <div className="bg-indigo-100 dark:bg-indigo-900/50 p-2.5 rounded-xl text-indigo-600 dark:text-indigo-400">
                 <Network className="w-6 h-6 animate-pulse" />
               </div>
               <div className="pt-0.5">
                 <h4 className="font-bold text-slate-800 dark:text-slate-100 text-[15px] leading-tight">Incoming Request</h4>
                 <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 font-medium">{incomingRequest.sourceDevice} wants to connect</p>
               </div>
             </div>
             <div className="flex gap-2 w-full pt-1">
               <button 
                 onClick={() => {
                   setIncomingRequest(null);
                    if (socket) {
                      const myDevice = peers.find(p => p.socketId === socket?.id) || { deviceId: 'A Local Device' };
                      socket.emit('tunnel:reject', { targetSocketId: incomingRequest.sourceSocketId, sourceDevice: myDevice.deviceId });
                    }
                  }}
                  className="flex-1 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400 text-slate-600 dark:text-slate-300 font-bold text-sm rounded-xl transition-colors"
                >
                  Decline
                </button>
                <button 
                  onClick={() => {
                    setActivePeerSocketId(incomingRequest.sourceSocketId);
                    setIncomingRequest(null);
                    if (socket) {
                      const myDevice = peers.find(p => p.socketId === socket?.id) || { deviceId: 'A Local Device' };
                      socket.emit('tunnel:accept', { targetSocketId: incomingRequest.sourceSocketId, sourceDevice: myDevice.deviceId });
                    }
                  }}
                  className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm rounded-xl shadow-md shadow-indigo-500/20 transition-all hover:-translate-y-0.5"
                >
                  Accept
                </button>
             </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App;
