import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { calculateSpeed } from '../utils/speedCalculators';

interface TransferProgressData {
  fileId: string;
  bytesTransferred: number;
}

export function useTransferProgress(fileId: string, totalBytes: number) {
  const [progressState, setProgressState] = useState<{
    percent: number;
    speedBps: number;
    etaSeconds: number;
    isAborted: boolean;
  }>({ percent: 0, speedBps: 0, etaSeconds: 0, isAborted: false });

  const socketRef = useRef<Socket | null>(null);
  const bytesRef = useRef<number>(0);
  
  // Animation frame + speed calculation tracking
  const lastStateFlushRef = useRef<number>(Date.now());
  const lastBytesRef = useRef<number>(0);
  const speedSamplesRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const isAbortedRef = useRef<boolean>(false);

  useEffect(() => {
    const socket = io();
    socketRef.current = socket;

    socket.on('transfer:progress', (data: TransferProgressData) => {
      if (data.fileId === fileId) {
        bytesRef.current = data.bytesTransferred;
      }
    });

    socket.on('transfer:abort', (data: { fileId: string }) => {
      if (data.fileId === fileId) {
        isAbortedRef.current = true;
        flushState(); 
      }
    });

    const flushState = () => {
       const now = Date.now();
       const deltaMs = now - lastStateFlushRef.current;
       
       // Enforce 100ms threshold (10 FPS)
       if (deltaMs >= 100 || isAbortedRef.current || bytesRef.current === totalBytes) {
          const deltaBytes = bytesRef.current - lastBytesRef.current;
          const currentSpeed = (deltaBytes / deltaMs) * 1000; // bps

          // Maintain recent 10 samples for EMA prediction
          speedSamplesRef.current.push(currentSpeed);
          if (speedSamplesRef.current.length > 10) speedSamplesRef.current.shift();
          
          const emaSpeed = calculateSpeed(speedSamplesRef.current, 0.3);
          const percent = Math.min((bytesRef.current / totalBytes) * 100, 100);
          
          const remainingBytes = totalBytes - bytesRef.current;
          const etaSeconds = emaSpeed > 0 ? remainingBytes / emaSpeed : 0;

          setProgressState({
             percent,
             speedBps: emaSpeed,
             etaSeconds: Math.max(0, Math.ceil(etaSeconds)),
             isAborted: isAbortedRef.current
          });

          lastStateFlushRef.current = now;
          lastBytesRef.current = bytesRef.current;
       }

       if (!isAbortedRef.current && bytesRef.current < totalBytes) {
          rafRef.current = requestAnimationFrame(flushState);
       }
    };

    rafRef.current = requestAnimationFrame(flushState);

    return () => {
      socket.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [fileId, totalBytes]);

  return progressState;
}
