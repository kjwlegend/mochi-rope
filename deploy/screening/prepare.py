"""Assemble the offline player or rebuild the public site from release assets.

Only the explicitly listed public files can enter the archives or web root.
Requires Python 3.10+. Web preparation also needs ffmpeg with libx264.
"""
import argparse
import json
import shutil
import subprocess
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
PLAYER = "Mochi-Rope-Rush-Player.zip"
FILMS = "Mochi-Rope-Rush-Films.zip"
ALBUM = "Mochi-Rope-Rush-OST.zip"
TITLES = ("01-wallride", "02-three-stars", "03-rebound")
TRACKS = ("flowpiano", "candy", "frost", "sakura", "dash", "starlight", "desert", "bamboo", "neon", "reef")
TEMPLATE = ("index.html", "style.css", "play.js")
ART = (
    "mochi.png", "library.js", "gameplay.js", "wall.jpg", "bounce.jpg", "shafts.jpg", "art-reel.jpg",
    *(f"art-{track}.jpg" for track in TRACKS),
)
FILES = (
    "blind-50s.mp3", "gameplay-50s.mp3",
    *(f"art/{name}" for name in ART),
    *(f"masters/{stem}.{ext}" for stem in TITLES for ext in ("mp4", "jpg")),
    *(f"soundtrack/{track}.wav" for track in TRACKS),
    *(f"gameplay/{track}.wav" for track in TRACKS),
)


def bundle(directory):
    directory.mkdir(parents=True, exist_ok=True)
    dest = directory / PLAYER
    stage = dest.with_suffix(".part")
    with ZipFile(stage, "w") as z:
        for name in (*TEMPLATE, *FILES):
            path = ROOT / "promo/rush" / name
            if name in TEMPLATE:
                path = HERE / name
            if name.startswith("soundtrack/"):
                path = ROOT / "exports/rush" / path.name
            kind = ZIP_STORED if path.suffix in {".mp4", ".mp3", ".jpg", ".png"} else ZIP_DEFLATED
            z.write(path, name, compress_type=kind, compresslevel=1 if kind == ZIP_DEFLATED else None)
        z.writestr("README.txt", "团子飞索 · MOCHI ROPE\n\n完整解压后，用浏览器打开 index.html。三支短片和十首原声都能离线播放。\n"
                   "masters 是原片与封面，soundtrack 是原声 WAV，gameplay 收录各地图的五秒实机混音。\n"
                   "进入在线游戏或下载整套 ZIP 需要网络连接。\nhttps://mochi.kjwlabs.com/\n")
    with ZipFile(stage) as z:
        if z.testzip() is not None or len(z.namelist()) != len(TEMPLATE) + len(FILES) + 1:
            raise ValueError("Offline package verification failed")
    stage.replace(dest)
    print(dest, dest.stat().st_size)


def ffmpeg(src, dst, options):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", src, *options, dst], check=True)


def web(directory, out):
    if out.exists() and any(out.iterdir()):
        raise ValueError("Choose an empty destination to avoid mixing releases")
    out.mkdir(parents=True, exist_ok=True)
    for folder in ("masters", "art", "gameplay", "soundtrack", "audio", "downloads", "stream", "lite"):
        (out / folder).mkdir()
    for name in TEMPLATE:
        shutil.copyfile(HERE / name, out / name)
    with ZipFile(directory / PLAYER) as z:
        for name in FILES:
            with z.open(name) as src, (out / name).open("wb") as dest:
                shutil.copyfileobj(src, dest)
    for package in [FILMS, ALBUM]:
        shutil.copyfile(directory / package, out / "downloads" / package)
    data = (out / "art/library.js").read_text().split("=", 1)[1].strip().rstrip(";")
    titles = {t["id"]: t["title"] for t in json.loads(data)["tracks"]}
    with ZipFile(directory / ALBUM) as z:
        for i, track in enumerate(TRACKS, 1):
            with z.open(f"{i:02d} {titles[track]}.mp3") as src, (out / "audio" / (track + ".mp3")).open("wb") as dest:
                shutil.copyfileobj(src, dest)

    for stem in TITLES:
        ffmpeg(out / f"masters/{stem}.mp4", out / f"stream/{stem}.mp4", [
            "-map", "0:v:0", "-map", "0:a:0", "-map_metadata", "-1", "-c:v", "libx264",
            "-preset", "slow", "-threads", "6", "-crf", "20", "-pix_fmt", "yuv420p",
            "-maxrate", "4900k", "-bufsize", "4500k", "-g", "60", "-keyint_min", "30",
            "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709",
            "-c:a", "copy", "-movflags", "+faststart+write_colr",
        ])
        ffmpeg(out / f"masters/{stem}.mp4", out / f"lite/{stem}.mp4", [
            "-map", "0:v", "-map", "0:a", "-map_metadata", "-1", "-vf",
            "scale='if(gt(iw,ih),960,540)':'if(gt(iw,ih),540,960)':flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-threads", "5", "-preset", "slow", "-crf", "22",
            "-maxrate", "1250k", "-bufsize", "1200k", "-g", "60", "-keyint_min", "30",
            "-colorspace", "bt709", "-color_trc", "bt709", "-color_primaries", "bt709",
            "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart+write_colr",
        ])
        ffmpeg(out / f"masters/{stem}.jpg", out / f"art/{stem}.jpg",
               ["-vf", "scale='min(1280,iw)':-2:flags=lanczos", "-q:v", "3", "-frames:v", "1"])

    for name in ("reel", *TRACKS):
        cover = out / f"art/art-{name}.jpg"
        tmp = cover.with_suffix(".small.jpg")
        ffmpeg(cover, tmp, ["-vf", "scale=384:-2:flags=lanczos", "-q:v", "3", "-frames:v", "1"])
        tmp.replace(cover)
    print(f"Ready: {out}, {sum(p.is_file() for p in out.rglob('*'))} files")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action", choices=("web", "bundle"))
    cli.add_argument("--packages", type=Path, default=ROOT / "exports")
    cli.add_argument("--out", type=Path, help="Empty destination for the public promo directory")
    args = cli.parse_args()
    if args.action == "bundle":
        bundle(args.packages)
    elif args.out:
        web(args.packages, args.out)
    else:
        cli.error("web requires --out")
