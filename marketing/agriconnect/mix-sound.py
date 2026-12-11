# Mix a music track and the earshot effects onto the AgriConnect promo (same method as the Safri promo).
# usage: python mix-sound.py MUSIC START_S SFX_DIR VIDEO OUT.mp4 [TARGET_LUFS]
#   MUSIC   a music file; START_S where in it the 26 s excerpt begins (on a downbeat)
#   SFX_DIR folder with intro.wav, land.wav, refuse.wav, tick_1..4.wav, logo.wav (from sound-spec.json via earshot)
#   MUSIC can be the earshot loop (sfx/music.wav, START 0): it is looped to fill the video.
import subprocess, sys, numpy as np
MUSIC, START, D, VIDEO, OUT = sys.argv[1], float(sys.argv[2]), sys.argv[3], sys.argv[4], sys.argv[5]
SR, DUR = 48000, 26.0
TARGET = float(sys.argv[6]) if len(sys.argv) > 6 else -14.0          # optional 6th arg: loudness target (LUFS)

def load(p, af="anull", ss=None, t=None, loop=False):
    cmd = ["ffmpeg", "-v", "error"] + (["-stream_loop", "-1"] if loop else []) + (["-ss", str(ss)] if ss is not None else []) + (["-t", str(t)] if t else []) + \
          ["-i", p, "-af", af, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).copy()
def db(x): return 20 * np.log10(max(float(x), 1e-9))
def rms50(x):
    n = int(SR * 0.05); k = len(x) // n
    return 20 * np.log10(np.sqrt((x[:k * n] ** 2).reshape(k, n).mean(axis=1)) + 1e-9) if k else np.array([db(np.sqrt(np.mean(x ** 2)))])

N = int(SR * DUR); t = np.arange(N) / SR
music = load(MUSIC, ss=START, t=DUR, loop=True)[:N]
music = np.pad(music, ((0, N - len(music)), (0, 0)))
music *= 10 ** ((-22 - np.median(rms50(music.mean(axis=1)))) / 20)          # music body at -22 dB (50 ms median)

LOGO_HIT = 22.55                                                             # the end logo's peak frame
env = np.clip(t / 0.25, 0, 1) * np.clip((DUR - t) / 2.8, 0, 1)
stop = np.ones(N)                                                            # the "stop" before the logo: music -9 dB for 0.4 s, back on the hit
dip = (t > LOGO_HIT - 0.45) & (t < LOGO_HIT)
stop[dip] = 10 ** (-9 / 20)
stop = np.convolve(stop, np.ones(int(SR * 0.04)) / int(SR * 0.04), mode="same")   # 40 ms ramps, no clicks
music *= (env * stop)[:, None]

CUES = [("intro.wav", 0.25, 16), ("land.wav", 10.45, 16), ("refuse.wav", 11.72, 12),
        ("tick_1.wav", 14.55, 8), ("tick_2.wav", 15.00, 8), ("tick_3.wav", 15.45, 8), ("tick_4.wav", 15.90, 8),
        ("logo.wav", LOGO_HIT - 0.36, 18)]                                    # logo.wav peaks 0.36 s in
mix = music.copy()
for f, st, over in CUES:
    x = load(f"{D}/{f}", "lowpass=f=7000,afade=t=in:d=0.002" if f.startswith("tick") else "anull")
    a = int(st * SR); w = music[a - SR:a] if a >= SR else music[SR:2 * SR]
    g = float(np.median(rms50(w.mean(axis=1)))) + over - float(np.max(rms50(x.mean(axis=1))))
    g = min(g, -1 - db(np.abs(x).max()))
    mix[a:a + len(x)] += x[:max(0, N - a)] * 10 ** (g / 20)
    print(f"{st:6.2f}s {f:11s} gain {g:+5.1f} dB")

subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_f32le", "_raw.wav"], input=mix.astype(np.float32).tobytes(), check=True)
I = float(subprocess.run(["ffmpeg", "-hide_banner", "-i", "_raw.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr.split("I:")[-1].split("LUFS")[0])
gain = TARGET + 0.4 - I                                                      # the limiter takes back a little
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "_raw.wav", "-af", f"volume={gain:.2f}dB,alimiter=limit=0.75:attack=1:release=80:level=false",
                "-c:a", "pcm_s24le", OUT.replace(".mp4", ".wav")], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", VIDEO, "-i", OUT.replace(".mp4", ".wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT], check=True)
m = subprocess.run(["ffmpeg", "-hide_banner", "-i", OUT, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
print(OUT, "| loudness", m.split("I:")[-1].split("LUFS")[0].strip(), "LUFS | true peak", m.split("Peak:")[-1].split("dBFS")[0].strip(), "dBFS")
