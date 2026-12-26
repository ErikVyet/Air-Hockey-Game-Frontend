// Lightweight Web Audio API sound synthesizer for Air Hockey (zero external asset loading)

class SoundEngine {
    private ctx: AudioContext | null = null;
    private lastCollisionSoundAt = 0;

    private ensureContext(): AudioContext | null {
        if (typeof window === "undefined") return null;
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
        return this.ctx;
    }

    unlock(): void {
        this.ensureContext();
    }

    private toGain(masterVolume: number, multiplier: number): number {
        const normalized = Math.max(0, Math.min(100, masterVolume)) / 100;
        return normalized * multiplier;
    }

    playCollision(kind: "striker" | "wall" | "post", intensity: number, masterVolume: number): void {
        if (masterVolume <= 0) return;

        // Avoid stacking overlapping sounds within 28ms
        const nowMs = performance.now();
        if (nowMs - this.lastCollisionSoundAt < 28) return;
        this.lastCollisionSoundAt = nowMs;

        const ctx = this.ensureContext();
        if (!ctx) return;

        const clampedIntensity = Math.max(0.15, Math.min(1, intensity));
        const gainPeak = this.toGain(masterVolume, 0.28 * clampedIntensity);
        if (gainPeak <= 0.001) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        if (kind === "striker") {
            // Crisp arcade striker clack
            osc.type = "triangle";
            osc.frequency.setValueAtTime(320 + clampedIntensity * 180, now);
            osc.frequency.exponentialRampToValueAtTime(110, now + 0.065);
        } else if (kind === "post") {
            // Sharp metallic goal-post ping
            osc.type = "sine";
            osc.frequency.setValueAtTime(680 + clampedIntensity * 160, now);
            osc.frequency.exponentialRampToValueAtTime(290, now + 0.09);
        } else {
            // Hollow table rim bounce
            osc.type = "sine";
            osc.frequency.setValueAtTime(210 + clampedIntensity * 90, now);
            osc.frequency.exponentialRampToValueAtTime(85, now + 0.055);
        }

        gain.gain.setValueAtTime(gainPeak, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
    }

    playGoal(masterVolume: number): void {
        if (masterVolume <= 0) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        const notes = [440, 554.37, 659.25, 880];
        const baseGain = this.toGain(masterVolume, 0.22);
        const now = ctx.currentTime;

        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const start = now + idx * 0.075;
            osc.type = "triangle";
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.linearRampToValueAtTime(baseGain, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.28);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.3);
        });
    }

    playCountdown(isStart: boolean, masterVolume: number): void {
        if (masterVolume <= 0) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(isStart ? 880 : 520, now);
        const duration = isStart ? 0.24 : 0.11;
        const peak = this.toGain(masterVolume, isStart ? 0.22 : 0.14);

        gain.gain.setValueAtTime(peak, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.01);
    }

    playMatchEnd(masterVolume: number): void {
        if (masterVolume <= 0) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        const notes = [523.25, 659.25, 783.99, 1046.5];
        const baseGain = this.toGain(masterVolume, 0.2);
        const now = ctx.currentTime;

        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const start = now + idx * 0.1;
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, start);

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.linearRampToValueAtTime(baseGain, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.45);
        });
    }
}

export const soundEngine = new SoundEngine();
