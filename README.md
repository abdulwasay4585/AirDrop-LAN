# AirDrop LAN (E2E Encrypted)

## Overview
AirDrop LAN is a secure, high-speed, peer-to-peer file transfer platform designed for local networks. It allows devices connected to the same Wi-Fi or LAN to transfer files instantly without requiring internet access, cloud storage, or physical cables.

This project leverages WebRTC for direct device-to-device communication and Socket.io for real-time signaling, ensuring efficient and reliable transfers.

---

## Key Features

- **High-Speed Transfers**  
  Direct P2P communication using WebRTC ensures maximum LAN bandwidth utilization.

- **End-to-End Encryption (E2E)**  
  Files are encrypted before transmission for secure data exchange.

- **No Internet Required**  
  Works entirely on local networks.

- **Automatic Peer Discovery**  
  Instantly detects devices connected to the same network.

- **QR Code Pairing**  
  Connect devices quickly using camera-based scanning.

- **Multi-File Support**  
  Send multiple files with queue-based processing.

- **Efficient Memory Handling**  
  File chunking prevents crashes and ensures smooth transfers.

- **Transfer Control**  
  Abort ongoing transfers anytime with proper cleanup.

---

## Tech Stack

### Frontend
- React.js
- Vite
- Tailwind CSS

### Backend
- Node.js
- Express.js
- Socket.io

### Core Technologies
- WebRTC (RTCPeerConnection, RTCDataChannel)
- QR Code Integration

---

## How It Works

1. Devices connect to the same LAN.
2. The signaling server (Socket.io) establishes communication.
3. WebRTC creates a direct peer-to-peer connection.
4. Files are split into chunks and transmitted securely.
5. Receiver reconstructs and downloads the file automatically.

---

## Security

- End-to-End Encryption using AES-GCM
- No third-party servers involved in file transfer
- Direct device communication minimizes attack surface

---

## Future Improvements

- Folder Transfer Support
- Resume Interrupted Transfers
- Transfer Analytics Dashboard
- Group File Broadcasting (One-to-Many)

---

## Installation & Setup

### 1. Clone Repository
```bash
git clone https://github.com/your-username/airdrop-lan.git
cd airdrop-lan
