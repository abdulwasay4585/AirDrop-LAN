import React, { useEffect, useRef, useState } from 'react';
import { XCircle, Download, CheckCircle, StopCircle } from 'lucide-react';
import { FileReceiveService } from '../../services/FileReceiveService';
import { Socket } from 'socket.io-client';

interface ReceiveProgressProps {
  fileId: string;
  fileName: string;
  totalBytes: number;
  onCancel: () => void;
  socket?: Socket | null;
  senderSocketId: string;
}

const formatSpeed = (bps: number) => {
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
};

export const ReceiveProgress: React.FC<ReceiveProgressProps> = ({
  fileId,
  fileName,
  totalBytes,
  onCancel,
  socket,
  senderSocketId
}) => {
  const [percent, setPercent] = useState(0);
  const [speedBps, setSpeedBps] = useState(0);
  const [isAborted, setIsAborted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  
  const receiveService = useRef<FileReceiveService | null>(null);

  useEffect(() => {
     if (socket && senderSocketId && !receiveService.current) {
        console.log('[ReceiveProgress] Auto-accepting file:', fileName, 'fileId:', fileId);
        receiveService.current = new FileReceiveService(
          socket, 
          senderSocketId,
          fileId,
          fileName,
          (progress) => {
             setPercent(progress.percent);
             setSpeedBps(progress.speedBps);
          }, 
          (_file) => {
             setIsFinished(true);
             setPercent(100);
          }, 
          (_err) => {
             setIsAborted(true);
          }
        );

        // Auto-accept immediately for parallel receiving
        receiveService.current.acceptTransfer();
     }
     
     return () => {
         // Only clean up listeners, don't emit abort (component unmount is not user-cancel)
         if (receiveService.current) {
           receiveService.current = null;
         }
     };
  }, [socket, senderSocketId, fileId, fileName]);

  const handleStop = () => {
    if (receiveService.current) {
      receiveService.current.cancelTransfer();
      receiveService.current = null;
    }
    setIsAborted(true);
  };

  return (
    <div className="bg-surface-l dark:bg-surface/80 border border-border-l dark:border-border-d/50 rounded-2xl shadow-sm p-5 w-full flex flex-col gap-3 group transition-all hover:shadow-md hover:border-teal-100 dark:hover:border-indigo-900/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 overflow-hidden">
           <div className={`p-2 rounded-xl shrink-0 ${isFinished ? 'bg-signal-50 dark:bg-signal-d800/50 text-signal-500 dark:text-signal-400' : isAborted ? 'bg-amber-warn-l dark:bg-amber-warn/50 text-amber-warn' : 'bg-teal-50 dark:bg-teal-d900/50 text-teal-500 dark:text-teal-400'}`}>
             {isFinished ? <CheckCircle size={20} /> : <Download size={20} />}
           </div>
           <div className="flex flex-col truncate">
              <span className="font-bold text-sm text-foreground-l dark:text-foreground truncate" title={fileName}>{fileName}</span>
              <span className="text-[11px] font-medium text-muted-l dark:text-muted">{(totalBytes / (1024 * 1024)).toFixed(2)} MB</span>
           </div>
        </div>
        <div className="flex items-center gap-2">
          {!isFinished && !isAborted && (
            <button
              onClick={handleStop}
              aria-label="Stop Receiving"
              className="relative z-10 cursor-pointer flex items-center gap-1.5 px-3 py-1.5 bg-amber-warn-l dark:bg-amber-warn/30 hover:bg-amber-warn-l dark:hover:bg-amber-warn/50 text-amber-warn dark:text-amber-warn text-xs font-bold rounded-lg transition-colors border border-amber-warn-l dark:border-amber-warn-l/50"
              title="Stop receiving this file"
            >
              <StopCircle size={14} />
              Stop
            </button>
          )}
          {(isFinished || isAborted) && (
            <button
              onClick={onCancel}
              aria-label="Dismiss"
              className="relative z-10 cursor-pointer p-2 rounded-full transition-colors text-muted hover:bg-raised-l dark:hover:bg-raised hover:text-muted-l dark:hover:text-muted"
              title="Dismiss"
            >
              <XCircle size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5 mt-1">
        <div className="flex justify-between text-xs font-bold tracking-wide uppercase text-muted-l dark:text-muted">
           <span>{isAborted ? 'Stopped' : isFinished ? 'Downloaded ✓' : 'Receiving'}</span>
           <span className={isFinished ? 'text-signal-600 dark:text-signal-400' : isAborted ? 'text-amber-warn' : 'text-teal-600 dark:text-teal-400'}>{percent.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full bg-raised-l dark:bg-raised/50 rounded-full overflow-hidden shadow-inner">
           <div 
             className={`h-full transition-all duration-100 ease-linear rounded-full ${isAborted ? 'bg-amber-warn-l' : isFinished ? 'bg-signal-500' : 'bg-teal-400'}`}
             style={{ width: `${percent}%` }}
             role="progressbar"
             aria-valuenow={percent}
             aria-valuemin={0}
             aria-valuemax={100}
           />
        </div>
      </div>

      {!isFinished && !isAborted && (
        <div className="flex justify-between text-xs text-gray-500 font-medium pt-1">
           <span>{formatSpeed(speedBps)}</span>
        </div>
      )}
    </div>
  );
};
