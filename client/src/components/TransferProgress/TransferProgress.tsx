import React, { useEffect, useRef, useState } from 'react';
import { XCircle, FileIcon, CheckCircle } from 'lucide-react';
import { FileTransferService } from '../../services/FileTransferService';
import { Socket } from 'socket.io-client';

interface TransferProgressProps {
  fileName: string;
  totalBytes: number;
  onCancel: () => void;
  onFinished: () => void; // Called when transfer completes so next file can start
  fileObject?: File;
  socket?: Socket | null;
  targetSocketId?: string | null;
  isActive: boolean; // Only the active file starts its WebRTC transfer
}

const formatSpeed = (bps: number) => {
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
};

export const TransferProgress: React.FC<TransferProgressProps> = ({
  fileName,
  totalBytes,
  onCancel,
  onFinished,
  fileObject,
  socket,
  targetSocketId,
  isActive
}) => {
  const [percent, setPercent] = useState(0);
  const [speedBps, setSpeedBps] = useState(0);
  const [isAborted, setIsAborted] = useState(false);
  const [isFinished, setIsFinished] = useState(false);

  const transferService = useRef<FileTransferService | null>(null);
  const hasStarted = useRef(false);

  useEffect(() => {
     // Only start when this file is the active one
     if (isActive && fileObject && socket && targetSocketId && !hasStarted.current) {
        hasStarted.current = true;
        console.log('[TransferProgress] Starting transfer for:', fileName);
        
        transferService.current = new FileTransferService(
          socket, 
          targetSocketId,
          (progress) => {
            setPercent(progress.percent);
            setSpeedBps(progress.speedBps);
          }, 
          () => {
            setIsFinished(true);
            setPercent(100);
            onFinished(); // Signal parent to start next file
          }, 
          (err: string) => {
            console.error('[TransferProgress] Error:', err);
            setIsAborted(true);
            onFinished(); // Signal parent to start next file even on error
          }
        );
        
        transferService.current.initiateTransfer(fileObject).catch((err) => {
          console.error('[TransferProgress] initiateTransfer failed:', err);
          setIsAborted(true);
          onFinished();
        });
     }
  }, [isActive, fileObject, socket, targetSocketId]);

  return (
    <div className="bg-white dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700/50 rounded-2xl shadow-sm p-5 w-full flex flex-col gap-3 group transition-all hover:shadow-md hover:border-indigo-100 dark:hover:border-indigo-900/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 overflow-hidden">
           <div className={`p-2 rounded-xl shrink-0 ${isFinished ? 'bg-emerald-50 dark:bg-emerald-900/50 text-emerald-500 dark:text-emerald-400' : 'bg-indigo-50 dark:bg-indigo-900/50 text-indigo-500 dark:text-indigo-400'}`}>
             {isFinished ? <CheckCircle size={20} /> : <FileIcon size={20} />}
           </div>
           <div className="flex flex-col truncate">
              <span className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate" title={fileName}>{fileName}</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{(totalBytes / (1024 * 1024)).toFixed(2)} MB</span>
           </div>
        </div>
        {!isFinished && !isAborted && isActive && (
          <button
            onClick={() => {
              if (transferService.current) transferService.current.cancelTransfer();
              onCancel();
            }}
            aria-label="Cancel Transfer"
            className="relative z-10 cursor-pointer p-2 rounded-full transition-colors focus:ring-2 focus:ring-red-500 focus:outline-none text-slate-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 dark:hover:text-red-400"
            title="Cancel Transfer"
          >
            <XCircle size={18} />
          </button>
        )}
      </div>

      <div className="space-y-1.5 mt-1">
        <div className="flex justify-between text-xs font-bold tracking-wide uppercase text-slate-500 dark:text-slate-400">
           <span>{isAborted ? 'Failed' : isFinished ? 'Sent ✓' : !isActive ? 'Queued' : percent > 0 ? 'Transferring' : 'Waiting for Accept...'}</span>
           <span className={isFinished ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}>{percent.toFixed(1)}%</span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700/50 rounded-full overflow-hidden shadow-inner">
           <div 
             className={`h-full transition-all duration-100 ease-linear rounded-full ${isAborted ? 'bg-red-400' : isFinished ? 'bg-emerald-500' : !isActive ? 'bg-slate-300 dark:bg-slate-600' : 'bg-blue-500'}`}
             style={{ width: `${percent}%` }}
             role="progressbar"
             aria-valuenow={percent}
             aria-valuemin={0}
             aria-valuemax={100}
           />
        </div>
      </div>

      {!isFinished && !isAborted && isActive && (
        <div className="flex justify-between text-xs text-gray-500 font-medium pt-1">
           <span>{formatSpeed(speedBps)}</span>
        </div>
      )}
    </div>
  );
};
