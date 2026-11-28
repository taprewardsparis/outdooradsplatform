/**
 * Front camera, health only (Day 1). Frames are read into a hidden <video> element that is never
 * drawn, copied, stored or sent anywhere (decision #15). Day 2 adds on-device counting here.
 */
export type CameraState = "off" | "live" | "unavailable" | "denied";

export class Camera {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private lastFrameAt = 0;
  private lastTime = -1;
  private frameSeen = false;
  private poll: number | null = null;
  private samples = 0;
  private freshSamples = 0;
  private everStalled = false;
  state: CameraState = "off";

  constructor(private stallMs: number) {}

  async start(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
    } catch (err) {
      const name = (err as DOMException)?.name;
      this.state = name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable";
      throw err;
    }
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.srcObject = this.stream;
    this.video = v;
    await v.play().catch(() => undefined);
    // Count real decoded frames where supported (Chrome, Safari 15.4+); otherwise fall back to currentTime.
    if ("requestVideoFrameCallback" in v) {
      const onFrame = () => {
        this.frameSeen = true;
        if (this.video === v) v.requestVideoFrameCallback(onFrame);
      };
      v.requestVideoFrameCallback(onFrame);
    }
    this.lastFrameAt = performance.now();
    this.state = "live";
    this.poll = window.setInterval(() => this.tick(), 250);
  }

  private tick() {
    if (!this.video || !this.stream) return;
    const now = performance.now();
    const track = this.stream.getVideoTracks()[0];
    const t = this.video.currentTime;
    const newFrame = "requestVideoFrameCallback" in this.video ? this.frameSeen : t !== this.lastTime;
    this.frameSeen = false;
    const fresh = !!track && track.readyState === "live" && !track.muted && newFrame;
    if (fresh) {
      this.lastTime = t;
      this.lastFrameAt = now;
    }
    this.samples++;
    if (fresh) this.freshSamples++;
    const stalled = now - this.lastFrameAt > this.stallMs;
    if (stalled) this.everStalled = true;
    this.state = stalled ? "unavailable" : "live";
  }

  /** Start a per-play measurement window. */
  beginPlay() {
    this.samples = 0;
    this.freshSamples = 0;
    this.everStalled = this.state !== "live";
  }

  /** Summary of the play window: worst status seen and share of fresh frames. */
  endPlay(): { status: "live" | "unavailable" | "denied"; freshRatio: number } {
    if (this.state === "denied") return { status: "denied", freshRatio: 0 };
    const ratio = this.samples === 0 ? 0 : this.freshSamples / this.samples;
    return { status: this.everStalled || this.state !== "live" ? "unavailable" : "live", freshRatio: Math.min(1, ratio) };
  }

  freshRatioNow(): number {
    return this.samples === 0 ? 0 : this.freshSamples / this.samples;
  }

  /** True only when every track has actually ended (camera light off). */
  isReleased(): boolean {
    return !this.stream || this.stream.getTracks().every((t) => t.readyState === "ended");
  }

  stop() {
    if (this.poll !== null) window.clearInterval(this.poll);
    this.poll = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
    this.video = null;
    if (this.state !== "denied") this.state = "off";
  }
}
