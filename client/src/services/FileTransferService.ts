import { Socket } from 'socket.io-client';

export const CHUNK_SIZE = 64 * 1024; // 64KB chunks for WebRTC DataChannel

export interface TransferProgress {
  percent: number;
  speedBps: number;
}

export class FileTransferService {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private file: File | null = null;
  public fileId: string;
  private chunkIndex = 0;
  private totalChunks = 0;
  private bytesTransferred = 0;
  private startTime = 0;
  private abortSignal = false;

  private aesKey: CryptoKey | null = null;

  private socket: Socket;
  private targetSocketId: string;
  public onProgress: (progress: TransferProgress) => void;
  public onComplete: () => void;
  public onError: (err: string) => void;

  private signalHandler: ((data: any) => void) | null = null;
  private acceptHandler: ((data: any) => void) | null = null;

  constructor(
    socket: Socket,
    targetSocketId: string,
    onProgress: (progress: TransferProgress) => void,
    onComplete: () => void,
    onError: (err: string) => void
  ) {
    this.socket = socket;
    this.targetSocketId = targetSocketId;
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.onError = onError;
    this.fileId = crypto.randomUUID();
    this.setupSocketListeners();
  }

  private setupSocketListeners() {
    this.signalHandler = (data: any) => {
      if (data.fileId === this.fileId && this.pc) {
        console.log('[SENDER] Got answer from receiver');
        this.pc.setRemoteDescription(new RTCSessionDescription(data.signal))
          .catch(err => console.error('[SENDER] setRemoteDescription error:', err));
      }
    };

    this.acceptHandler = (data: any) => {
      console.log('[SENDER] Got transfer:accept for fileId:', data.fileId, 'mine:', this.fileId);
      if (data.fileId === this.fileId) {
        this.startWebRtcConnection();
      }
    };

    this.socket.on('webrtc:signal', this.signalHandler);
    this.socket.on('transfer:accept', this.acceptHandler);
  }

  private startWebRtcConnection() {
    console.log('[SENDER] Creating RTCPeerConnection...');
    this.pc = new RTCPeerConnection();

    // Create data channel BEFORE creating offer
    this.dc = this.pc.createDataChannel('fileTransfer', { ordered: true });
    this.dc.binaryType = 'arraybuffer';

    this.dc.onopen = async () => {
      console.log('[SENDER] DataChannel open! Sharing encryption key...');
      // Export and send AES key first
      if (this.aesKey) {
         const rawKey = await crypto.subtle.exportKey('raw', this.aesKey);
         this.dc!.send(JSON.stringify({ type: 'key', key: Array.from(new Uint8Array(rawKey)) }));
      }
      this.startTime = Date.now();
      this.sendChunk();
    };

    this.dc.onclose = () => {
      console.log('[SENDER] DataChannel closed');
    };

    this.dc.onerror = (e) => {
      console.error('[SENDER] DataChannel error:', e);
      this.cleanup('DataChannel error');
    };

    // Handle ICE candidates - send them inline with the offer/answer
    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        // Send each ICE candidate individually
        this.socket.emit('webrtc:signal', {
          targetSocketId: this.targetSocketId,
          fileId: this.fileId,
          signal: { type: 'candidate', candidate: event.candidate }
        });
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      console.log('[SENDER] ICE state:', this.pc?.iceConnectionState);
      if (this.pc?.iceConnectionState === 'failed' || this.pc?.iceConnectionState === 'disconnected') {
        this.cleanup('ICE connection failed');
      }
    };

    // Create offer
    this.pc.createOffer()
      .then(offer => this.pc!.setLocalDescription(offer))
      .then(() => {
        console.log('[SENDER] Sending offer to receiver');
        this.socket.emit('webrtc:signal', {
          targetSocketId: this.targetSocketId,
          fileId: this.fileId,
          signal: this.pc!.localDescription
        });
      })
      .catch(err => {
        console.error('[SENDER] createOffer error:', err);
        this.cleanup('Failed to create offer');
      });
  }

  public async initiateTransfer(file: File) {
    this.file = file;
    this.totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    
    console.log('[SENDER] Emitting transfer:start, fileId:', this.fileId, 'target:', this.targetSocketId);
    
    // Generate AES-GCM key for this transfer
    this.aesKey = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt']
    );

    return new Promise((resolve, reject) => {
      this.socket.emit('transfer:start', { 
        fileId: this.fileId, 
        name: file.name, 
        size: file.size, 
        targetSocketId: this.targetSocketId
      }, (response: any) => {
        if (response && response.error) {
          return reject(new Error(response.error));
        }
        console.log('[SENDER] transfer:start acknowledged, waiting for accept...');
        resolve(true);
      });
    });
  }

  private async sendChunk() {
    if (this.abortSignal || !this.dc || !this.file || this.dc.readyState !== 'open') return;

    // Backpressure: wait if buffer is too full
    if (this.dc.bufferedAmount > 1024 * 1024) {
      setTimeout(() => this.sendChunk(), 30);
      return;
    }

    const start = this.chunkIndex * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, this.file.size);
    const slice = this.file.slice(start, end);
    const buffer = await slice.arrayBuffer();

    // Encrypt the chunk buffer
    const iv = crypto.getRandomValues(new Uint8Array(12));
    let ciphertext: ArrayBuffer;
    
    try {
      if (!this.aesKey) throw new Error('AES Key missing');
      ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.aesKey, buffer);
    } catch(err) {
      this.cleanup('Encryption failed');
      return;
    }

    // Send metadata as JSON first, then binary data
    const meta = JSON.stringify({
      type: 'chunk',
      fileId: this.fileId,
      chunkIndex: this.chunkIndex,
      totalChunks: this.totalChunks,
      size: buffer.byteLength
    });
    
    try {
      this.dc.send(meta);
      // Combine IV (12 bytes) and Ciphertext
      const combined = new Uint8Array(iv.length + ciphertext.byteLength);
      combined.set(iv, 0);
      combined.set(new Uint8Array(ciphertext), iv.length);
      this.dc.send(combined);
    } catch(e) {
      this.cleanup('Failed to send chunk');
      return;
    }

    this.bytesTransferred += buffer.byteLength;
    this.chunkIndex++;
    
    const percent = Math.min((this.chunkIndex / this.totalChunks) * 100, 100);
    const elapsed = (Date.now() - this.startTime) / 1000;
    const speedBps = elapsed > 0 ? this.bytesTransferred / elapsed : 0;
    
    this.onProgress({ percent, speedBps });

    if (this.chunkIndex >= this.totalChunks) {
      // Send completion message to receiver via DataChannel
      this.dc.send(JSON.stringify({ type: 'done', fileId: this.fileId }));
      // Tell the server so the concurrent transfer counter is decremented
      this.socket.emit('transfer:complete');
      console.log('[SENDER] All chunks sent!');
      setTimeout(() => {
        this.cleanup();
        this.onComplete();
      }, 500);
    } else {
      // Send next chunk immediately (or with small delay for backpressure)
      setTimeout(() => this.sendChunk(), 0);
    }
  }

  public cancelTransfer() {
    this.abortSignal = true;
    this.socket.emit('transfer:abort', { fileId: this.fileId, targetSocketId: this.targetSocketId });
    this.cleanup('Aborted by user');
  }

  private cleanup(errMessage?: string) {
    this.abortSignal = true;
    
    if (this.dc) {
      try { this.dc.close(); } catch(e) {}
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch(e) {}
      this.pc = null;
    }
    this.file = null;

    if (this.signalHandler) this.socket.off('webrtc:signal', this.signalHandler);
    if (this.acceptHandler) this.socket.off('transfer:accept', this.acceptHandler);

    if (errMessage) this.onError(errMessage);
  }
}
