import path from 'path';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/auth';
import billingRoutes from './routes/billing';
import pairingRoutes from './routes/pairing';
import stripeWebhook from './webhooks/stripeWebhook';
import { LanDiscoveryService } from './discovery/LanDiscoveryService';
import { enforceTransferLimit } from './middleware/enforceTransferLimit';
import { validateLanOnly } from './middleware/validateLanOnly';
import { MAX_CONCURRENT_TRANSFERS } from '@p2p/shared';
import promClient from 'prom-client';
import { SubscriptionSyncService } from './services/SubscriptionSyncService';

const app = express();

// Set critical Content-Security-Policy blocking illicit generic proxy bounds automatically
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', "connect-src 'self' ws: wss:");
  next();
});

// Stripe requires RAW body buffers for signature cryptographic verification mapping
app.use('/api/webhook/stripe', express.raw({ type: 'application/json' }), stripeWebhook);

app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/pairing', pairingRoutes);


// Bounding transfers exactly bridging specific network mappings safely
app.post('/api/transfers/init', validateLanOnly, enforceTransferLimit, (req, res) => {
   res.json({ success: true, message: 'Transfer allowed seamlessly' });
});

// Serve the compiled client frontend statically in production
const clientDistPath = path.join(__dirname, '../../client/dist');
app.use(express.static(clientDistPath));

// Catch-all route to serve the React app (and PWA files) for any unmatched routes
app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' }
});

const discoverySecret = process.env.DISCOVERY_SECRET || 'dev_secret_key';

const discoveryService = new LanDiscoveryService(
  'server-device-id',
  'system',
  'pub_key_mock',
  discoverySecret
);

discoveryService.on('peer:discovered', (data) => {
  console.log(`Discovered local peer: ${data.ip}`);
  io.emit('peer:discovered', data);
});

discoveryService.start();

const activeTransfers = new Map<string, number>();

// Explicit array keeping track of Browser/Mobile peers bypassing pure UDP dgram limits
const webPeers = new Map<string, any>();

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  // Bind to dynamic user identity from handshake args
  const userId = socket.handshake.auth.userId || socket.id;

  const ua = socket.handshake.headers['user-agent'] || '';
  let deviceName = 'Browser Client';
  if (ua.includes('iPhone') || ua.includes('iPad')) deviceName = 'Apple iOS Device';
  else if (ua.includes('Android')) deviceName = 'Android Mobile';
  else if (ua.includes('Macintosh')) deviceName = 'MacBook';
  else if (ua.includes('Windows')) deviceName = 'Windows PC';

  // Use socket.id as the unique peer identifier (IPs are unreliable through Vite proxy)
  const webPeer = {
    ip: socket.id,  // Use socketId as the unique identifier
    deviceId: deviceName,
    userId: userId,
    publicKey: 'browser_pub_key_mock',
    timestamp: Date.now(),
    socketId: socket.id
  };
  
  webPeers.set(socket.id, webPeer);
  socket.broadcast.emit('peer:discovered', webPeer); // Don't send to self

  // Send all OTHER peers to the newly connected socket (exclude self)
  const otherWebPeers = Array.from(webPeers.values()).filter(p => p.socketId !== socket.id);
  const syncPayload = [...discoveryService.getPeers(), ...otherWebPeers];
  socket.emit('peer:sync', syncPayload);

  // ─── TRANSFER EVENTS (routed to specific sockets) ───

  socket.on('transfer:start', (payload, callback) => {
    console.log('[SERVER] transfer:start from', socket.id, 'fileId:', payload.fileId, 'target:', payload.targetSocketId);
    const current = activeTransfers.get(userId) || 0;
    if (current >= MAX_CONCURRENT_TRANSFERS) {
      return callback({ error: 'Max concurrent transfers reached' });
    }
    activeTransfers.set(userId, current + 1);
    
    // Route ONLY to the target socket
    const targetSocketId = payload.targetSocketId;
    if (targetSocketId) {
      io.to(targetSocketId).emit('transfer:incoming', { ...payload, senderSocketId: socket.id });
    } else {
      socket.broadcast.emit('transfer:incoming', { ...payload, senderSocketId: socket.id });
    }
    callback({ success: true });
  });

  socket.on('transfer:abort', (payload) => {
    console.log('[SERVER] transfer:abort from', socket.id);
    const current = activeTransfers.get(userId) || 0;
    if (current > 0) activeTransfers.set(userId, current - 1);
    // Route to specific socket if provided
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('transfer:abort', payload);
    } else {
      socket.broadcast.emit('transfer:abort', payload);
    }
  });

  socket.on('transfer:accept', (payload) => {
    console.log('[SERVER] transfer:accept from', socket.id, '→ routing to', payload.targetSocketId);
    // Route ONLY to the sender's socket
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('transfer:accept', payload);
    } else {
      socket.broadcast.emit('transfer:accept', payload);
    }
  });

  socket.on('transfer:complete', () => {
    console.log('[SERVER] transfer:complete from', socket.id);
    const current = activeTransfers.get(userId) || 0;
    if (current > 0) activeTransfers.set(userId, current - 1);
  });

  socket.on('webrtc:signal', (payload) => {
    console.log('[SERVER] webrtc:signal from', socket.id, '→ routing to', payload.targetSocketId, 'fileId:', payload.fileId);
    // Route ONLY to the target socket
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('webrtc:signal', payload);
    } else {
      socket.broadcast.emit('webrtc:signal', payload);
    }
  });

  // ─── TUNNEL EVENTS ───

  socket.on('tunnel:request', (payload) => {
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('tunnel:request', { ...payload, sourceSocketId: socket.id });
    } else {
      socket.broadcast.emit('tunnel:request', payload);
    }
  });

  socket.on('tunnel:accept', (payload) => {
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('tunnel:accept', { ...payload, sourceSocketId: socket.id });
    } else {
      socket.broadcast.emit('tunnel:accept', payload);
    }
  });

  socket.on('tunnel:reject', (payload) => {
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('tunnel:reject', payload);
    } else {
      socket.broadcast.emit('tunnel:reject', payload);
    }
  });

  socket.on('tunnel:disconnect', (payload) => {
    if (payload.targetSocketId) {
      io.to(payload.targetSocketId).emit('tunnel:disconnect', payload);
    } else {
      socket.broadcast.emit('tunnel:disconnect', payload);
    }
  });

  socket.on('transfer:progress', (payload) => {
    socket.broadcast.emit('transfer:progress', payload); 
    socket.emit('transfer:progress', payload); 
  });

  socket.on('disconnect', () => {
    activeTransfers.delete(userId);
    webPeers.delete(socket.id);
    // Notify remaining clients that this peer disconnected
    io.emit('peer:disconnected', { socketId: socket.id });
    console.log('Client disconnected', socket.id);
  });
});

promClient.collectDefaultMetrics();

app.get('/metrics', async (req, res) => {
   res.set('Content-Type', promClient.register.contentType);
   res.end(await promClient.register.metrics());
});

const syncService = new SubscriptionSyncService();
syncService.startCronJob();

const PORT = process.env.PORT || 3009;
httpServer.listen(PORT, () => {
  console.log(`Server running securely on mapped port ${PORT}`);
});
