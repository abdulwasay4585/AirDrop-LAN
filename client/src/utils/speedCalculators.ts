/**
 * Calculates Exponential Moving Average (EMA) of speed samples
 * @param samples Array of recent throughput speeds (bytes per second)
 * @param smoothing Smoothing factor (alpha) between 0 and 1
 */
export function calculateSpeed(samples: number[], smoothing: number = 0.2): number {
  if (!samples.length) return 0;
  
  let ema = samples[0];
  for (let i = 1; i < samples.length; i++) {
    ema = (samples[i] * smoothing) + (ema * (1 - smoothing));
  }
  return ema;
}
