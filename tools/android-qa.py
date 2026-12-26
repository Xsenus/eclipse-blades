"""Package the offline client into an isolated, temporarily signed Android QA build."""

from argparse import ArgumentParser
import hashlib
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import tempfile
import zipfile

from release import package

SOURCE = Path(__file__).resolve().parent / "android"


def build(sdk, destination):
    tools = sdk / "build-tools/35.0.0"
    android = sdk / "platforms/android-35/android.jar"
    signer = tools / "lib/apksigner.jar"
    extension = ".exe" if os.name == "nt" else ""
    destination.parent.mkdir(parents=True, exist_ok=True)
    files = package("android")
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        directory = Path(temp)

        def run(*args, env=None):
            subprocess.run(args, cwd=directory, check=True, env=env)

        for path in ("classes", "dex", "res/drawable-nodpi"):
            (directory / path).mkdir(parents=True)
        (directory / "res/drawable-nodpi/reina.png").write_bytes(files["assets/icons/reina-192.png"])
        aapt2 = tools / ("aapt2" + extension)
        run(aapt2, "compile", "--dir", "res", "-o", "compiled.zip")
        run(aapt2, "link", "-I", android, "--manifest", SOURCE / "AndroidManifest.xml",
            "-o", "resources.apk", "compiled.zip")
        run("javac", "--release", "11", "-encoding", "UTF-8", "-classpath", android, "-d", "classes",
            SOURCE / "GameActivity.java")
        run("java", "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--min-api", "26",
            "--lib", android, "--output", "dex", *sorted((directory / "classes").rglob("*.class")))
        # Repack instead of appending. aapt2 may use non-standard timestamps,
        # which cause header mismatches when only the central directory changes.
        with zipfile.ZipFile(directory / "resources.apk") as resources, \
                zipfile.ZipFile(directory / "base.apk", "w") as apk:
            for entry in resources.infolist():
                apk.writestr(entry.filename, resources.read(entry), compress_type=entry.compress_type)
            for path, data in files.items():
                apk.writestr("assets/" + path, data, compress_type=zipfile.ZIP_DEFLATED)
            apk.write(directory / "dex/classes.dex", "classes.dex")
        run(tools / ("zipalign" + extension), "-f", "4", "base.apk", "aligned.apk")

        # No release keystore or reusable credential is accepted.
        signing = dict(os.environ, QA_PASSWORD=secrets.token_urlsafe(30))
        run("keytool", "-genkeypair", "-alias", "preview", "-keystore", "local.p12",
            "-storetype", "PKCS12", "-storepass:env", "QA_PASSWORD", "-keyalg", "RSA",
            "-keysize", "2048", "-dname", "CN=Eclipse Local QA", "-validity", "30", env=signing)
        run("java", "-jar", signer, "sign", "--ks", "local.p12", "--ks-pass", "env:QA_PASSWORD",
            "--out", "qa.apk", "aligned.apk", env=signing)
        run("java", "-jar", signer, "verify", "--verbose", "--print-certs", "qa.apk")
        run(tools / ("zipalign" + extension), "-c", "4", "qa.apk")
        with zipfile.ZipFile(directory / "qa.apk") as apk:
            if apk.testzip() or not apk.read("classes.dex"):
                raise ValueError("APK verification failed")
            for path, data in files.items():
                if apk.read("assets/" + path) != data:
                    raise ValueError("Incorrect APK asset: " + path)
        shutil.copyfile(directory / "qa.apk", destination)
    print(destination, destination.stat().st_size, "bytes, SHA-256",
          hashlib.sha256(destination.read_bytes()).hexdigest())


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--sdk", type=Path, required=True, help="Android SDK with API 35 and build-tools 35.0.0")
    opts = parser.parse_args()
    build(opts.sdk.resolve(), opts.destination.resolve())
