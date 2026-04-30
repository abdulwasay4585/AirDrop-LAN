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
    <div className="bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/50 rounded-2xl shadow-sm p-5 w-full flex flex-col gap-3 group transition-all hover:shadow-md hover:border-indigo-100 dark:hover:border-indigo-900/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 overflow-hidden">
           <div className={`p-2 rounded-xl shrink-0 ${isFinished ? 'bg-emerald-50 dark:bg-emerald-900/50 text-emerald-500 dark:text-emerald-400' : isAborted ? 'bg-red-50 dark:bg-red-900/50 text-red-400' : 'bg-cyan-50 dark:bg-cyan-900/50 text-cyan-500 dark:text-cyan-400'}`}>
             {isFinished ? <CheckCircle size={20} /> : <Download size={20} />}
           </div>
           <div className="flex flex-col truncate">
              <span className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate" title={fileName}>{fileName}</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{(totalBytes / (1024 * 1024)).toFixed(2)} MB</span>
           </div>
        </div>
        <div className="flex items-center gap-2">
          {!isFinished && !isAborted && (
            <button
              onClick={handleStop}
              aria-label="Stop Receiving"
              className="relative z-10 cursor-pointer flex items-center gap-1.5 px-3 py-1.5 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-500 dark:text-red-400 text-xs font-bold rounded-lg transition-colors border border-red-100 dark:border-red-800/50"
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
              className="relative z-10 cursor-pointer p-2 rounded-full transition-colors text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 dark:hover:text-slate-300"
              title="Dismiss"
            >
              <XCircle size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-1.5 mt-1">
        <div className="flex justify-between text-xs font-bold tracking-wide uppercase text-slate-500 dark:text-slate-400">
           <span>{isAborted ? 'Stopped' : isFinished ? 'Downloaded ✓' : 'Receiving'}</span>
           <span className={isFinished ? 'text-emerald-600 dark:text-emerald-400' : isAborted ? 'text-red-400' : 'text-cyan-600 dark:text-cyan-400'}>{percent.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700/50 rounded-full overflow-hidden shadow-inner">
           <div 
             className={`h-full transition-all duration-100 ease-linear rounded-full ${isAborted ? 'bg-red-400' : isFinished ? 'bg-emerald-500' : 'bg-cyan-400'}`}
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
