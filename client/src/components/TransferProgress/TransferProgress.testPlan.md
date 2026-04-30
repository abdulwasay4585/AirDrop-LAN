# TransferProgress Component - QA Test Plan

## Objective
Validate that the `TransferProgress` visually displays correct speed logic, dynamically disables the cancel button gracefully during final payload segments, and accurately bounds the DOM re-rendering limits to 10 FPS without dropping frames or triggering UI thrashing.

## Recommended Steps to Verify

### 1. Mock Socket Emitter (Simulation Isolation)
When running tests or Storybooks without full WebRTC connectivity, inject a mock event emitter simulating `socket.io-client`:
```typescript
const mockSocket = new EventEmitter();
```

### 2. Speed Jitter Smoothening (EMA Validation)
1. Initialize the component tracking a mock 100MB file using `totalBytes = 104857600`.
2. Push `transfer:progress` emitting `bytesTransferred: 1000` at exactly `t=0ms`.
3. Pause for `50ms`. Push `bytesTransferred: 5000` at `t=50ms`.
    - **ASSERTION**: Ensure the component did *NOT* re-render (validate DOM element paints remain frozen) due to the strict 100ms throttle boundary!
4. Pause for `100ms`. Push `bytesTransferred: 1000000` at `t=150ms`.
    - **ASSERTION**: Ensure the Hook correctly registers `speedBps` matching the Exponential Moving Average smoothing math (roughly ~8-10MB/s mapped smoothly skipping the earlier jitter).

### 3. Cancel Lockout Threshold
1. Advance the mock connection to send `bytesTransferred` equaling exactly `0.96 * totalBytes` (96%).
2. Wait 100ms.
3. Query the DOM for `button[aria-label="Cancel Transfer"]`.
    - **ASSERTION**: `expect(cancelBtn).toBeDisabled()`.
    - **ASSERTION**: `expect(cancelBtn).toHaveAttribute('title', 'Cannot cancel near completion')`.

### 4. Abort Transition Accuracy
1. Force an abort via the mock emitter: `mockSocket.emit('transfer:abort', { fileId: 'test-123' })`.
2. **ASSERTION**: Verify the progress label immediately snaps from `Transferring` to `Aborted`.
3. **ASSERTION**: Verify the progress bar `<span>` physically maps the Tailwind red coloring attribute (`bg-red-400`), abandoning the generic `bg-blue-500` loading state.
