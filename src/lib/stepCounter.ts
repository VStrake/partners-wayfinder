export type StepListener = () => void;

export class StepCounter {
  private listeners = new Set<StepListener>();
  private handler: ((e: DeviceMotionEvent) => void) | null = null;
  private listening = false;

  private mean = 9.81;
  private lastMag = 9.81;
  private peak = 9.81;
  private trend: 'up' | 'down' = 'up';
  private lastStepAt = 0;

  // Tuned to be conservative: a real walking step takes ~500ms and produces
  // a clear acceleration peak well above the resting mean. Lower thresholds
  // here cause double-counting from arm swing / phone bob.
  private readonly minStepIntervalMs = 420;
  private readonly thresholdAboveMean = 3.0;
  private readonly meanAlpha = 0.04;

  on(fn: StepListener): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  async requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    const M = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (M && typeof M.requestPermission === 'function') {
      try {
        const result = await M.requestPermission();
        return result === 'granted' ? 'granted' : 'denied';
      } catch {
        return 'denied';
      }
    }
    if ('DeviceMotionEvent' in window) return 'granted';
    return 'unsupported';
  }

  start(): void {
    if (this.listening) return;
    this.handler = (e: DeviceMotionEvent) => this.handle(e);
    window.addEventListener('devicemotion', this.handler);
    this.listening = true;
  }

  stop(): void {
    if (!this.listening || !this.handler) return;
    window.removeEventListener('devicemotion', this.handler);
    this.handler = null;
    this.listening = false;
  }

  private handle(e: DeviceMotionEvent): void {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);

    this.mean = this.mean * (1 - this.meanAlpha) + mag * this.meanAlpha;

    if (mag > this.lastMag) {
      this.trend = 'up';
      if (mag > this.peak) this.peak = mag;
    } else if (mag < this.lastMag && this.trend === 'up') {
      const now = performance.now();
      if (
        this.peak > this.mean + this.thresholdAboveMean &&
        now - this.lastStepAt > this.minStepIntervalMs
      ) {
        this.lastStepAt = now;
        for (const fn of this.listeners) fn();
      }
      this.trend = 'down';
      this.peak = mag;
    }
    this.lastMag = mag;
  }
}
