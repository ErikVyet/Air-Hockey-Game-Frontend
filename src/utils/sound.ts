// Web Audio API AudioBuffer sound engine backed by preloaded static WAV assets in /sounds/

export type SoundEffect =
    | "striker-hit"
    | "wall-bounce"
    | "post-hit"
    | "goal"
    | "countdown-tick"
    | "countdown-start"
    | "match-end"
    | "ui-click";

const SOUND_PATHS: Record<SoundEffect, string> = {
    "striker-hit": "/sounds/striker-hit.wav",
    "wall-bounce": "/sounds/wall-bounce.wav",
    "post-hit": "/sounds/post-hit.wav",
    goal: "/sounds/goal.wav",
    "countdown-tick": "/sounds/countdown-tick.wav",
    "countdown-start": "/sounds/countdown-start.wav",
    "match-end": "/sounds/match-end.wav",
    "ui-click": "/sounds/ui-click.wav",
};

class SoundEngine {
    private ctx: AudioContext | null = null;
    private rawBuffers = new Map<SoundEffect, ArrayBuffer>();
    private decodedBuffers = new Map<SoundEffect, AudioBuffer>();
    private decodingInFlight = new Set<SoundEffect>();
    private preloadStarted = false;
    private lastCollisionSoundAt = 0;
    private lastUiClickAt = 0;

    private ensureContext(): AudioContext | null {
        if (typeof window === "undefined") return null;
        if (!this.ctx) {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return null;
            try {
                this.ctx = new AudioCtx();
            } catch {
                return null;
            }
        }
        if (this.ctx.state === "suspended") {
            this.ctx.resume().catch(() => {});
        }
        this.decodeAvailableBuffers();
        return this.ctx;
    }

    /**
     * Fetches all static sound files from /sounds/*.wav into memory ahead of time.
     * Decoding into Web Audio AudioBuffers happens as soon as an AudioContext is unlocked.
     */
    preload(): void {
        if (typeof window === "undefined" || this.preloadStarted) return;
        this.preloadStarted = true;

        (Object.entries(SOUND_PATHS) as [SoundEffect, string][]).forEach(([id, url]) => {
            fetch(url)
                .then((res) => (res.ok ? res.arrayBuffer() : null))
                .then((arrayBuf) => {
                    if (!arrayBuf) return;
                    this.rawBuffers.set(id, arrayBuf);
                    if (this.ctx) {
                        this.decodeSingle(id, arrayBuf);
                    }
                })
                .catch(() => {
                    // Ignore transient network errors; fallback tone handles playback gracefully
                });
        });
    }

    private decodeAvailableBuffers(): void {
        if (!this.ctx) return;
        this.rawBuffers.forEach((raw, id) => {
            if (!this.decodedBuffers.has(id) && !this.decodingInFlight.has(id)) {
                this.decodeSingle(id, raw);
            }
        });
    }

    private decodeSingle(id: SoundEffect, raw: ArrayBuffer): void {
        if (!this.ctx || this.decodingInFlight.has(id)) return;
        this.decodingInFlight.add(id);

        // Slice a copy because decodeAudioData detaches the passed ArrayBuffer
        this.ctx
            .decodeAudioData(raw.slice(0))
            .then((audioBuf) => {
                this.decodedBuffers.set(id, audioBuf);
            })
            .catch(() => {})
            .finally(() => {
                this.decodingInFlight.delete(id);
            });
    }

    unlock(): void {
        this.preload();
        this.ensureContext();
    }

    private toGain(masterVolume: number, multiplier: number): number {
        const normalized = Math.max(0, Math.min(100, masterVolume)) / 100;
        return normalized * multiplier;
    }

    private playDecoded(id: SoundEffect, gainValue: number, playbackRate = 1): boolean {
        const ctx = this.ensureContext();
        if (!ctx || gainValue <= 0.001) return false;

        const buffer = this.decodedBuffers.get(id);
        if (!buffer) return false;

        try {
            const source = ctx.createBufferSource();
            const gain = ctx.createGain();
            source.buffer = buffer;
            source.playbackRate.value = playbackRate;
            gain.gain.value = gainValue;

            source.connect(gain);
            gain.connect(ctx.destination);
            source.start(0);
            return true;
        } catch {
            return false;
        }
    }

    private playFallbackTone(freqStart: number, freqEnd: number, duration: number, gainPeak: number): void {
        const ctx = this.ensureContext();
        if (!ctx || gainPeak <= 0.001) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freqStart, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

        gain.gain.setValueAtTime(gainPeak, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.01);
    }

    playCollision(kind: "striker" | "wall" | "post", intensity: number, masterVolume: number): void {
        if (masterVolume <= 0) return;

        const nowMs = performance.now();
        if (nowMs - this.lastCollisionSoundAt < 28) return;
        this.lastCollisionSoundAt = nowMs;

        const clampedIntensity = Math.max(0.18, Math.min(1, intensity));
        const effectId: SoundEffect =
            kind === "striker" ? "striker-hit" : kind === "post" ? "post-hit" : "wall-bounce";
        const gain = this.toGain(masterVolume, (0.28 + clampedIntensity * 0.62) * 0.85);
        // Slight ±4% pitch variation keeps fast rallies sounding organic
        const playbackRate = 0.96 + Math.random() * 0.08;

        if (!this.playDecoded(effectId, gain, playbackRate)) {
            const fallbackFreq = kind === "post" ? 680 : kind === "striker" ? 360 : 220;
            this.playFallbackTone(fallbackFreq, fallbackFreq * 0.4, 0.07, gain * 0.35);
        }
    }

    playGoal(masterVolume: number): void {
        if (masterVolume <= 0) return;
        const gain = this.toGain(masterVolume, 0.85);
        if (!this.playDecoded("goal", gain, 1)) {
            this.playFallbackTone(523, 880, 0.25, gain * 0.3);
        }
    }

    playCountdown(isStart: boolean, masterVolume: number): void {
        if (masterVolume <= 0) return;
        const id: SoundEffect = isStart ? "countdown-start" : "countdown-tick";
        const gain = this.toGain(masterVolume, isStart ? 0.78 : 0.58);
        if (!this.playDecoded(id, gain, 1)) {
            this.playFallbackTone(isStart ? 880 : 540, isStart ? 880 : 480, isStart ? 0.22 : 0.1, gain * 0.3);
        }
    }

    playMatchEnd(masterVolume: number): void {
        if (masterVolume <= 0) return;
        const gain = this.toGain(masterVolume, 0.82);
        if (!this.playDecoded("match-end", gain, 1)) {
            this.playFallbackTone(523, 1046, 0.35, gain * 0.3);
        }
    }

    playUIClick(masterVolume: number): void {
        if (masterVolume <= 0) return;
        const nowMs = performance.now();
        if (nowMs - this.lastUiClickAt < 45) return;
        this.lastUiClickAt = nowMs;

        const gain = this.toGain(masterVolume, 0.45);
        if (!this.playDecoded("ui-click", gain, 1)) {
            this.playFallbackTone(780, 480, 0.035, gain * 0.25);
        }
    }
}

export const soundEngine = new SoundEngine();
