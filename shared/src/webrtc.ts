// Type definitions for WebRTC Signaling and File Chunks

export interface WebRTCSignal {
  type: 'offer' | 'answer' | 'candidate';
  targetIp: string;
  sourceIp: string;
  signal: any; // Raw simple-peer RTCSessionDescriptionInit / RTCIceCandidate
}

export interface ChunkAck {
  type: 'ack';
  fileId: string;
  chunkIndex: number;
}

export interface TransferAbort {
  type: 'abort';
  fileId: string;
}

// Memory tracking limits
export const MAX_CONCURRENT_TRANSFERS = 3;
export const CHUNK_SIZE = 128 * 1024; // 128KB
export const MAX_BUFFER_AMOUNT = 2 * 1024 * 1024; // 2MB
