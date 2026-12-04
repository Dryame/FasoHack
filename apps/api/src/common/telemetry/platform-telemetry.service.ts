import { Injectable } from '@nestjs/common';

export type UxDeviceType = 'MOBILE' | 'DESKTOP';

interface HttpSample {
  path: string;
  statusCode: number;
  durationMs: number;
  ts: number;
}

interface UxSample {
  path: string;
  loadMs: number;
  deviceType: UxDeviceType;
  ts: number;
}

const MAX_SAMPLES = 500;
const SLOW_PAGE_THRESHOLD_MS = 1500;

@Injectable()
export class PlatformTelemetryService {
  private readonly httpSamples: HttpSample[] = [];
  private readonly uxSamples: UxSample[] = [];
  private totalRequests = 0;
  private total4xx = 0;
  private total5xx = 0;

  recordHttp(pathName: string, statusCode: number, durationMs: number): void {
    this.totalRequests += 1;
    if (statusCode >= 500) {
      this.total5xx += 1;
    } else if (statusCode >= 400) {
      this.total4xx += 1;
    }

    this.httpSamples.push({
      path: pathName.split('?')[0].slice(0, 120),
      statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      ts: Date.now(),
    });
    if (this.httpSamples.length > MAX_SAMPLES) {
      this.httpSamples.shift();
    }
  }

  recordUx(pathName: string, loadMs: number, deviceType: UxDeviceType): void {
    this.uxSamples.push({
      path: pathName.split('?')[0].slice(0, 120),
      loadMs: Math.max(0, Math.round(loadMs)),
      deviceType,
      ts: Date.now(),
    });
    if (this.uxSamples.length > MAX_SAMPLES) {
      this.uxSamples.shift();
    }
  }

  getApiSnapshot() {
    const durations = this.httpSamples.map((s) => s.durationMs).sort((a, b) => a - b);
    const percentile = (p: number): number => {
      if (durations.length === 0) return 0;
      const idx = Math.min(durations.length - 1, Math.floor((p / 100) * durations.length));
      return durations[idx];
    };
    const sampleCount = this.httpSamples.length;
    const recent5xx = this.httpSamples.filter((s) => s.statusCode >= 500).length;
    const errorRate5xxPct =
      sampleCount > 0 ? Math.round((recent5xx / sampleCount) * 1000) / 10 : 0;
    const errorRate4xxPct =
      this.totalRequests > 0 ? Math.round((this.total4xx / this.totalRequests) * 1000) / 10 : 0;

    return {
      totalRequests: this.totalRequests,
      total4xx: this.total4xx,
      total5xx: this.total5xx,
      sampleCount,
      p50Ms: percentile(50),
      p95Ms: percentile(95),
      errorRate4xxPct,
      errorRate5xxPct,
    };
  }

  getUxSnapshot() {
    const total = this.uxSamples.length;
    const mobileCount = this.uxSamples.filter((u) => u.deviceType === 'MOBILE').length;
    const avgLoadMs =
      total > 0
        ? Math.round(this.uxSamples.reduce((acc, item) => acc + item.loadMs, 0) / total)
        : 0;

    const slowByPath = new Map<string, { path: string; count: number; maxLoadMs: number }>();
    for (const s of this.uxSamples) {
      if (s.loadMs >= SLOW_PAGE_THRESHOLD_MS) {
        const cur = slowByPath.get(s.path) ?? { path: s.path, count: 0, maxLoadMs: 0 };
        cur.count += 1;
        cur.maxLoadMs = Math.max(cur.maxLoadMs, s.loadMs);
        slowByPath.set(s.path, cur);
      }
    }

    return {
      samplesCount: total,
      mobileSharePct: total > 0 ? Math.round((mobileCount / total) * 1000) / 10 : 0,
      desktopSharePct: total > 0 ? Math.round(((total - mobileCount) / total) * 1000) / 10 : 0,
      avgPageLoadMs: avgLoadMs,
      slowPages: Array.from(slowByPath.values()).slice(0, 10),
    };
  }
}
