"""Create versioned game archives from the checked-out sources, without modifying Pages."""

from argparse import ArgumentParser
import base64
import hashlib
import io
from pathlib import Path
import re
import subprocess
import zipfile

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]


def source(path):
    return (ROOT / path).read_text(encoding="utf-8")


def asset(name, data, ext):
    digest = hashlib.sha256(data).digest()
    version = base64.urlsafe_b64encode(digest).decode()[:8]
    return f"assets/{name}-{version}.{ext}"


def font(data):
    target = io.BytesIO()
    loaded = TTFont(io.BytesIO(data), recalcTimestamp=False)
    loaded.flavor = "woff2"
    loaded.save(target)
    return target.getvalue()


def adapt_portal(script, platform):
    if script.count("localStorage.") != 4:
        raise ValueError("Review changed save-slot access")
    script = script.replace("localStorage.", "portal.storage.")
    persist = "function persist() {"
    favorite = "portal.storage.setItem(slot,JSON.stringify({...current,favorites}))"
    if script.count(persist) != 1 or script.count(favorite) != 1:
        raise ValueError("Review in-memory profile initialization and favorite edits")
    script = script.replace(persist, """portal.storage.capture(JSON.stringify({...save,chapterId:chapters[save.chapter].id}));
function persist() {""")
    script = script.replace(favorite, "portal.storage.setItem(slot,JSON.stringify({...current,favorites}),true)")
    sound = "const audible=unlocked && !document.hidden && !pageAway && !save.muted;"
    if script.count(sound) != 1:
        raise ValueError("Review audio and pause transitions")
    script = script.replace(sound, """portal.gameplay(!pageAway && view==='fight' && !dialog && !match?.done);
  const audible=unlocked && !document.hidden && !pageAway && !save.muted && !portal.suspended;""")
    script = script.replace("if (document.hidden) pause();", "if (document.hidden || portal.suspended) pause();")
    startup = source("tools/portal/save.js") + "\n" + source(f"tools/portal/{platform}.js")
    return startup + "\nconst portal = await connectPortal();\n" + script + """
portal.ready(hidden => {
  if (hidden) blurGame();
  game.inert = hidden;
  syncMusic();
});
"""


def package(platform="xsenplay", vk_bridge=None):
    html = source("index.html")
    scripts = re.findall(r'<script src="([\w-]+\.js)"></script>', html)
    if not scripts or scripts[-1] != "app.js" or scripts.count("offline.js") != 1:
        raise ValueError("Review game entry scripts before packaging")
    # The original scripts share one global lexical environment. Preserve the
    # source order and load them as a single module after XsenPlay selects storage.
    scripts.remove("offline.js")
    script = "\n;\n".join(source(path) for path in scripts)
    # The stylesheet now lives in assets/. URLs carried by custom properties
    # resolve against that sheet, not against the document that set the property.
    relative = "'url(assets/'+tile.dataset.scenery+'.webp)'"
    if script.count(relative) != 1:
        raise ValueError("Review the trial strip's background URL")
    script = script.replace(relative, """'url("'+new URL('assets/'+tile.dataset.scenery+'.webp',document.baseURI).href+'")'""")
    if platform in {"yandex", "vk"}:
        script = adapt_portal(script, platform)
    module = script.encode()
    subprocess.run(["node", "--input-type=module", "--check"], input=module, check=True)
    entry = asset("eclipse", module, "js")
    html = re.sub(r'  <script src="[\w-]+\.js"></script>\n', "", html)
    if "<script" in html or html.count("</body>") != 1:
        raise ValueError("Unexpected HTML layout")
    html = html.replace("</body>", f'  <script type="module" crossorigin src="./{entry}"></script>\n</body>')
    # Hosted releases never install the Pages service worker. Its manifest
    # intentionally pins old files and cannot be used for signed-in sessions.
    html = html.replace(".ttf", ".woff2").replace("font/ttf", "font/woff2")
    css = source("style.css").replace("url(assets/", "url(./").replace(".ttf", ".woff2").encode()
    sheet = asset("style", css, "css")
    html = html.replace('href="style.css"', f'href="./{sheet}"')
    output = {"index.html": html.encode(), "manifest.webmanifest": source("manifest.webmanifest").encode(),
              entry: module, sheet: css}
    if platform in {"yandex", "vk"}:
        sdk = "/sdk.js"
        if platform == "vk":
            if not vk_bridge:
                raise ValueError("Use --vk-bridge <path to installed @vkontakte/vk-bridge>")
            import json
            info = json.loads((vk_bridge / "package.json").read_text(encoding="utf8"))
            if info.get("name") != "@vkontakte/vk-bridge" or info.get("version") != "3.1.0":
                raise ValueError("Use @vkontakte/vk-bridge@3.1.0")
            bridge = (vk_bridge / "dist/browser.min.js").read_bytes()
            sdk = asset("vk-bridge", bridge, "js")
            output[sdk] = bridge
            output["assets/vk-license.txt"] = (vk_bridge / "LICENSE").read_bytes()
        html = html.replace("</head>", f'  <script src="{sdk}"></script>\n</head>')
        output["index.html"] = html.encode()
    for path in (ROOT / "assets").rglob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(ROOT).as_posix()
        if path.suffix == ".ttf":
            output[relative[:-4] + ".woff2"] = font(path.read_bytes())
        elif relative == "assets/CREDITS.md":
            output["assets/CREDITS.txt"] = source(relative).encode()
        elif path.suffix in {".webp", ".png", ".mp3", ".woff", ".woff2", ".txt"}:
            output[relative] = source(relative).encode() if path.suffix == ".txt" else path.read_bytes()
        else:
            raise ValueError("Unexpected asset: " + relative)
    for path in re.findall(r'(?:href|src)="(?:\./)?([^"]+)"', html):
        if platform == "yandex" and path == "/sdk.js":
            continue
        if path not in output:
            raise ValueError("Dangling relative URL: " + path)
    return output


def build(destination, platform, vk_bridge):
    files = package(platform, vk_bridge)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(destination, "w") as archive:
        for name, payload in sorted(files.items()):
            member = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            member.external_attr = 0o100644 << 16
            archive.writestr(member, payload, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
    with zipfile.ZipFile(destination) as archive:
        if bad := archive.testzip():
            raise ValueError("ZIP check failed: " + bad)
    print(destination, len(files), "files,", destination.stat().st_size, "bytes, SHA-256",
          hashlib.sha256(destination.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="path to the output ZIP file")
    parser.add_argument("--platform", choices=["xsenplay", "yandex", "vk", "android"], default="xsenplay")
    parser.add_argument("--vk-bridge", type=Path)
    args = parser.parse_args()
    build(args.destination, args.platform, args.vk_bridge)
