export type HeadingListener = (heading: number) => void;

export interface CompassState {
  heading: number;
  hasReading: boolean;
  absolute: boolean;
}

const SMOOTHING = 0.18;

export class Compass {
  private listeners = new Set<HeadingListener>();
  private rawHandler: ((e: DeviceOrientationEvent) => void) | null = null;
  private eventName: 'deviceorientationabsolute' | 'deviceorientation' = 'deviceorientationabsolute';
  private listening = false;

  state: CompassState = { heading: 0, hasReading: false, absolute: false };

  on(fn: HeadingListener): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  async requestPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
    const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
    if (D && typeof D.requestPermission === 'function') {
      try {
        const result = await D.requestPermission();
        return result === 'granted' ? 'granted' : 'denied';
      } catch {
        return 'denied';
      }
    }
    if ('DeviceOrientationEvent' in window) return 'granted';
    return 'unsupported';
  }

  start(): void {
    if (this.listening) return;
    this.rawHandler = (e: DeviceOrientationEvent) => this.handle(e);
    const hasAbsolute = Object.prototype.hasOwnProperty.call(window, 'ondeviceorientationabsolute');
    if (hasAbsolute) {
      this.eventName = 'deviceorientationabsolute';
      window.addEventListener('deviceorientationabsolute' as 'deviceorientation', this.rawHandler as EventListener, true);
      this.state.absolute = true;
    } else {
      this.eventName = 'deviceorientation';
      window.addEventListener('deviceorientation', this.rawHandler, true);
      this.state.absolute = false;
    }
    this.listening = true;
  }

  stop(): void {
    if (!this.listening || !this.rawHandler) return;
    window.removeEventListener(this.eventName, this.rawHandler as EventListener, true);
    this.rawHandler = null;
    this.listening = false;
  }

  private handle(e: DeviceOrientationEvent): void {
    let heading: number | null = null;
    const ev = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
    if (typeof ev.webkitCompassHeading === 'number' && !Number.isNaN(ev.webkitCompassHeading)) {
      heading = ev.webkitCompassHeading;
      this.state.absolute = true;
    } else if (typeof e.alpha === 'number' && !Number.isNaN(e.alpha)) {
      heading = (360 - e.alpha) % 360;
    }
    if (heading == null) return;

    if (!this.state.hasReading) {
      this.state.heading = heading;
      this.state.hasReading = true;
    } else {
      let diff = heading - this.state.heading;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      this.state.heading = (this.state.heading + diff * SMOOTHING + 360) % 360;
    }
    for (const fn of this.listeners) fn(this.state.heading);
  }

  current(): number {
    return this.state.heading;
  }
}
