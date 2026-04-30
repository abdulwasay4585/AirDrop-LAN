import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import jsQR from 'jsqr';
import { X, QrCode, ScanLine } from 'lucide-react';

interface QrPairingModalProps {
   mode: 'share' | 'scan';
   socketId?: string;   // The current device's socket ID (for share mode)
   deviceName?: string; // The current device name
   onPaired?: (peerSocketId: string) => void; // Called when a peer is successfully paired
   onCancel: () => void;
}

export const QrPairingModal: React.FC<QrPairingModalProps> = ({ mode, socketId, deviceName, onPaired, onCancel }) => {
   const [error, setError] = useState('');
   const [scanned, setScanned] = useState(false);
   const videoRef = useRef<HTMLVideoElement>(null);
   const canvasRef = useRef<HTMLCanvasElement>(null);
   const scanLoopRef = useRef(true);

   // QR payload is a URL so native cameras can open it
   const qrPayload = mode === 'share' && socketId 
     ? `${window.location.origin}/?pair=${socketId}&device=${encodeURIComponent(deviceName || 'Unknown Device')}&ts=${Date.now()}`
     : null;

   useEffect(() => {
       if (mode === 'scan') {
           let stream: MediaStream;
           scanLoopRef.current = true;

           navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
               .then(s => {
                   stream = s;
                   if (videoRef.current) {
                        videoRef.current.srcObject = s;
                        videoRef.current.setAttribute('playsinline', 'true');
                        videoRef.current.play();
                        requestAnimationFrame(scanTick);
                   }
               }).catch(() => setError('Camera access denied. Please allow camera permission and try again.'));
           
           return () => {
               scanLoopRef.current = false;
               if (stream) stream.getTracks().forEach(t => t.stop());
           };
       }
   }, [mode]);

   const scanTick = () => {
       if (!scanLoopRef.current) return;
       
       if (videoRef.current && videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
           const canvas = canvasRef.current;
           const ctx = canvas?.getContext('2d');
           if (canvas && ctx) {
               canvas.height = videoRef.current.videoHeight;
               canvas.width = videoRef.current.videoWidth;
               ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
               const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
               
               const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
               if (code) {
                   try {
                       let payloadSocketId: string | null = null;
                       let payloadTs: number | null = null;

                       // Try to parse as URL (new format)
                       try {
                           const url = new URL(code.data);
                           payloadSocketId = url.searchParams.get('pair');
                           payloadTs = url.searchParams.get('ts') ? parseInt(url.searchParams.get('ts') as string) : null;
                       } catch(e) {
                           // Fallback for old JSON format
                           const payload = JSON.parse(code.data);
                           if (payload.type === 'p2p-pair') {
                               payloadSocketId = payload.socketId;
                               payloadTs = payload.ts;
                           }
                       }

                       if (payloadSocketId) {
                          // Check if QR is not too old (5 minutes max)
                          if (payloadTs && Date.now() - payloadTs > 5 * 60 * 1000) {
                            setError('QR code has expired. Please generate a new one.');
                            return;
                          }
                          setScanned(true);
                          scanLoopRef.current = false;
                          onPaired?.(payloadSocketId);
                          return; 
                       }
                   } catch {
                       // Not our QR code, keep scanning
                   }
               }
           }
       }
       if (scanLoopRef.current) requestAnimationFrame(scanTick);
   };

   return (
       <div className="fixed inset-0 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
           <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 max-w-sm w-full font-sans border border-slate-100 dark:border-slate-800 relative animate-in fade-in zoom-in-95 duration-200">
               <button 
                  onClick={onCancel}
                  className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                  aria-label="Close modal"
               >
                  <X className="w-5 h-5" />
               </button>

               <h2 className="text-xl font-bold mb-1 text-slate-800 dark:text-slate-100 pr-8">
                 {mode === 'share' ? 'Share Connection' : 'Scan to Connect'}
               </h2>
               <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                 {mode === 'share' 
                   ? 'Show this QR code to the other device to connect instantly' 
                   : 'Point your camera at the QR code on the other device'}
               </p>
               
               {error && <div className="text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-500/10 p-3 rounded-lg text-sm mb-4 border border-red-100 dark:border-red-500/20">{error}</div>}

               {mode === 'share' && (
                   <div className="flex flex-col items-center gap-4">
                     <div className="border-4 border-dashed border-slate-200 dark:border-slate-700/50 p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex items-center justify-center">
                       {qrPayload ? (
                           <div className="p-3 bg-white rounded-xl shadow-sm">
                             <QRCodeSVG value={qrPayload} size={200} level="H" includeMargin />
                           </div>
                       ) : (
                           <div className="text-slate-400 dark:text-slate-500 font-medium animate-pulse p-8">Generating QR Code...</div>
                       )}
                     </div>
                     <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                       <QrCode size={14} />
                       <span>Scan this with another device's camera</span>
                     </div>
                   </div>
               )}

               {mode === 'scan' && (
                   <div className="flex flex-col items-center gap-3">
                     <div className="relative overflow-hidden rounded-xl bg-black/10 dark:bg-black/40 aspect-square w-full shadow-inner">
                         <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" />
                         <canvas ref={canvasRef} className="hidden" />
                         {/* Scanner reticle overlay */}
                         <div className="absolute inset-[15%] border-2 border-white/70 shadow-[0_0_0_4000px_rgba(0,0,0,0.4)] border-dashed rounded-xl" />
                         {/* Animated scan line */}
                         <div className="absolute inset-[15%] flex items-center justify-center">
                           <ScanLine className="w-8 h-8 text-emerald-400 animate-pulse" />
                         </div>
                     </div>
                     {scanned && (
                       <div className="text-emerald-500 font-bold text-sm animate-in fade-in">
                         ✓ QR Code scanned — connecting...
                       </div>
                     )}
                   </div>
               )}

               <button onClick={onCancel} className="mt-5 w-full py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shadow-sm cursor-pointer">
                   {mode === 'scan' ? 'Cancel Scan' : 'Close'}
               </button>
           </div>
       </div>
   );
};
