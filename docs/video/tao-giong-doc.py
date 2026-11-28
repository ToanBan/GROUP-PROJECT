"""Generate Vietnamese voice-over per scene from loi-thoai-adam.txt using edge-tts.

Usage: python -X utf8 tao-giong-doc.py <script.txt> <out_dir> [voice] [rate]
"""
import asyncio
import re
import sys
from pathlib import Path

import edge_tts

src, out = Path(sys.argv[1]), Path(sys.argv[2])
voice = sys.argv[3] if len(sys.argv) > 3 else "vi-VN-NamMinhNeural"
rate = sys.argv[4] if len(sys.argv) > 4 else "+0%"
out.mkdir(parents=True, exist_ok=True)

scenes = []
for block in re.split(r"\n(?=\[)", src.read_text(encoding="utf-8").strip()):
    header, _, body = block.partition("\n")
    scenes.append((header.strip("[] "), " ".join(body.split())))


async def render(index, title, text):
    for attempt in range(4):
        sub = edge_tts.SubMaker()
        audio = bytearray()
        try:
            async for chunk in edge_tts.Communicate(text, voice, rate=rate, pitch="-4Hz").stream():
                if chunk["type"] == "audio":
                    audio += chunk["data"]
                elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                    sub.feed(chunk)
            break
        except edge_tts.exceptions.NoAudioReceived:
            print(f"  canh-{index}: no audio (attempt {attempt + 1}), retrying...", flush=True)
            await asyncio.sleep(2)
    else:
        raise SystemExit(f"canh-{index} failed: {title}\n{text}")
    (out / f"canh-{index}.mp3").write_bytes(audio)
    (out / f"canh-{index}.srt").write_text(sub.get_srt(), encoding="utf-8")
    # edge-tts streams 24 kHz / 48 kbit/s mono MP3 → 6000 bytes per second.
    return index, title, len(audio) / 6000, bytes(audio)


async def main():
    results = [await render(i, t, x) for i, (t, x) in enumerate(scenes, 1)]
    (out / "loi-thoai-day-du.mp3").write_bytes(b"".join(r[3] for r in results))
    total = 0.0
    for index, title, seconds, _ in results:
        total += seconds
        print(f"canh-{index}.mp3  {seconds:5.1f}s  {title}")
    print(f"TONG: {total:.1f}s ({int(total // 60)}:{int(total % 60):02d})")


asyncio.run(main())
