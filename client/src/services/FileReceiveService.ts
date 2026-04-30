import { Socket } from 'socket.io-client';
// CHUNK_SIZE import removed

export class FileReceiveService {
  private pc: RTCPeerConnection | null = null;
  private receivedBuffer: ArrayBuffer[] = [];
  private totalBytesReceived = 0;
  private expectedChunks = 0;
  // pendingMeta removed
  private startTime = 0;
  private aesKey: CryptoKey | null = null;
  public fileId: string;
  private fileName: string;
  private socket: Socket;
  private senderSocketId: string;
  public onProgress: (progress: { percent: number, speedBps: number }) => void;
  public onComplete: (file: File) => void;
  public onError: (err: string) => void;

  private signalHandler: ((data: any) => void) | null = null;
  private abortHandler: ((data: any) => void) | null = null;

  constructor(
    socket: Socket,
    senderSocketId: string,
    fileId: string,
    fileName: string,
    onProgress: (progress: { percent: number, speedBps: number }) => void,
    onComplete: (file: File) => void,
    onError: (err: string) => void
  ) {
    this.socket = socket;
    this.senderSocketId = senderSocketId;
    this.fileId = fileId;
    this.fileName = fileName;
    this.onProgress = onProgress;
    this.onComplete = onComplete;
    this.onError = onError;
    this.setupSocketListeners();
  }

  private setupSocketListeners() {
    this.signalHandler = (data: any) => {
      if (data.fileId !== this.fileId) return;
      
      console.log('[RECEIVER] Got webrtc:signal, type:', data.signal?.type);
      
      if (data.signal?.type === 'offer' && !this.pc) {
        this.answerOffer(data.signal);
      } else if (data.signal?.type === 'candidate' && this.pc) {
        this.pc.addIceCandidate(new RTCIceCandidate(data.signal.candidate))
          .catch(err => console.error('[RECEIVER] addIceCandidate error:', err));
      }
    };

    this.abortHandler = (data: any) => {
      if (data.fileId === this.fileId) {
        this.cleanup('Transfer aborted by sender');
      }
    };

    this.socket.on('webrtc:signal', this.signalHandler);
    this.socket.on('transfer:abort', this.abortHandler);
  }

  public acceptTransfer() {
    console.log('[RECEIVER] Sending transfer:accept, fileId:', this.fileId, 'to sender:', this.senderSocketId);
    this.socket.emit('transfer:accept', { 
      fileId: this.fileId, 
      targetSocketId: this.senderSocketId
    });
  }

  public cancelTransfer() {
    this.socket.emit('transfer:abort', { fileId: this.fileId, targetSocketId: this.senderSocketId });
    this.cleanup('Aborted by user');
  }

  private answerOffer(offer: RTCSessionDescriptionInit) {
    console.log('[RECEIVER] Creating RTCPeerConnection to answer offer...');
    this.pc = new RTCPeerConnection();

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket.emit('webrtc:signal', {
          targetSocketId: this.senderSocketId,
          fileId: this.fileId,
          signal: { type: 'candidate', candidate: event.candidate }
        });
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      console.log('[RECEIVER] ICE state:', this.pc?.iceConnectionState);
    };

    // Listen for the data channel from the sender
    this.pc.ondatachannel = (event) => {
      console.log('[RECEIVER] Got DataChannel!');
      const dc = event.channel;
      dc.binaryType = 'arraybuffer';

      dc.onopen = () => {
        console.log('[RECEIVER] DataChannel open, ready to receive!');
        this.startTime = Date.now();
      };

      dc.onmessage = (msgEvent) => {
        if (typeof msgEvent.data === 'string') {
          try {
            const meta = JSON.parse(msgEvent.data);
            if (meta.type === 'key') {
              console.log('[RECEIVER] Received AES encryption key!');
              const rawKey = new Uint8Array(meta.key);
              crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt'])
                .then(key => this.aesKey = key)
                .catch(err => console.error('[RECEIVER] Failed to import key:', err));
            } else if (meta.type === 'chunk') {
              if (this.expectedChunks === 0) {
                this.expectedChunks = meta.totalChunks;
              }
            } else if (meta.type === 'done') {
              console.log('[RECEIVER] Got done signal, finalizing...');
              this.finalizeDownload();
            }
          } catch(e) {
            console.error('[RECEIVER] Parse error:', e);
          }
        } else if (msgEvent.data instanceof ArrayBuffer) {
          if (!this.aesKey) {
            console.error('[RECEIVER] Received encrypted chunk but no AES key is set!');
            return;
          }

          const combined = new Uint8Array(msgEvent.data);
          const iv = combined.slice(0, 12);
          const ciphertext = combined.slice(12);

          crypto.subtle.decrypt({ name: 'AES-GCM', iv }, this.aesKey, ciphertext)
            .then(decryptedBuffer => {
               this.receivedBuffer.push(decryptedBuffer);
               this.totalBytesReceived += decryptedBuffer.byteLength;

               const percent = this.expectedChunks > 0 
                 ? Math.min((this.receivedBuffer.length / this.expectedChunks) * 100, 100) 
                 : 0;
               const elapsed = (Date.now() - this.startTime) / 1000;
               const speedBps = elapsed > 0 ? this.totalBytesReceived / elapsed : 0;
               this.onProgress({ percent, speedBps });
            })
            .catch(err => {
               console.error('[RECEIVER] Decryption failed for chunk:', err);
               this.cleanup('Decryption failed');
            });
        }
      };

      dc.onerror = (e) => {
        console.error('[RECEIVER] DataChannel error:', e);
        this.cleanup('DataChannel error');
      };

      dc.onclose = () => {
        console.log('[RECEIVER] DataChannel closed');
      };
    };

    // Set remote description (the offer) and create answer
    this.pc.setRemoteDescription(new RTCSessionDescription(offer))
      .then(() => this.pc!.createAnswer())
      .then(answer => this.pc!.setLocalDescription(answer))
      .then(() => {
        console.log('[RECEIVER] Sending answer to sender');
        this.socket.emit('webrtc:signal', {
          targetSocketId: this.senderSocketId,
          fileId: this.fileId,
          signal: this.pc!.localDescription
        });
      })
      .catch(err => {
        console.error('[RECEIVER] Answer error:', err);
        this.cleanup('Failed to create answer');
      });
  }

  private finalizeDownload() {
    console.log('[RECEIVER] Finalizing download:', this.receivedBuffer.length, 'chunks,', this.totalBytesReceived, 'bytes');
    
    const blob = new Blob(this.receivedBuffer, { type: 'application/octet-stream' });
    
    // Trigger browser download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    
    const rawFile = new File(this.receivedBuffer, this.fileName, { type: 'application/octet-stream' });
    this.onProgress({ percent: 100, speedBps: 0 });
    this.onComplete(rawFile);
    this.cleanup();
  }

  private cleanup(errMessage?: string) {
    if (this.pc) {
      try { this.pc.close(); } catch(e) {}
      this.pc = null;
    }
    this.receivedBuffer = [];
    
    if (this.signalHandler) this.socket.off('webrtc:signal', this.signalHandler);
    if (this.abortHandler) this.socket.off('transfer:abort', this.abortHandler);
    
    if (errMessage) this.onError(errMessage);
  }
}
