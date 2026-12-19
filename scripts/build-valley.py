"""导入、验证、导出苹果镇 Godot 工程。所有构建产物只写入 release/valley。"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile


ROOT = Path(__file__).resolve().parents[1]
PROJECT = ROOT / "godot"
OUT = ROOT / "release" / "valley"
PACKAGES = {
    "macOS": OUT / "macOS" / "苹果镇.app",
    "Windows": OUT / "Windows" / "FourBridges.exe",
    "Web": OUT / "web" / "index.html",
}
TESTS = ("routes", "rooms", "combat", "checkpoints", "controls", "journey")


def godot():
    if os.getenv("GODOT"):
        return os.environ["GODOT"]
    for name in ("godot", "godot4"):
        found = shutil.which(name)
        if found:
            return found
    for parent in (Path.home() / "Tools/Godot", Path("/Applications")):
        binary = parent / "Godot.app/Contents/MacOS/Godot"
        if binary.is_file():
            return str(binary)
    raise SystemExit("需要 Godot 4.8。可以用 GODOT 指定可执行文件。")


def invoke(*args, test=False):
    # 引擎有时在脚本加载失败后仍返回 0，测试还要检查完成行。
    with tempfile.TemporaryDirectory(prefix="valley-build-") as log:
        command = [godot(), "--headless", "--path", str(PROJECT),
                   "--log-file", str(Path(log) / "godot.log"), *args]
        result = subprocess.run(command, cwd=ROOT, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, text=True, errors="replace")
    output = result.stdout
    if (result.returncode or "ERROR:" in output or
            (test and "checks, 0 failures" not in output)):
        sys.stderr.write(output)
        raise SystemExit(result.returncode or 1)
    for line in output.splitlines():
        if "WARNING:" in line or (test and not line.startswith("Godot Engine")):
            print(line, flush=True)


def distribute(target):
    path = PACKAGES[target]
    path.parent.mkdir(exist_ok=True, parents=True)
    print(f"正在导出 {target}…", flush=True)
    invoke("--export-release", target, str(path))
    if not path.exists():
        raise SystemExit(f"未找到导出文件 {path}")
    for source in ("OFL.txt", "GODOT.txt"):
        shutil.copy2(PROJECT / "art" / source, path.parent / source)
    if target == "Windows":
        archive = OUT / "FourBridges-Windows-x64.zip"
        files = [path, path.with_suffix(".pck"), path.parent / "OFL.txt", path.parent / "GODOT.txt"]
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
            for file in files:
                bundle.write(file, "FourBridges/" + file.name)
        with zipfile.ZipFile(archive) as bundle:
            if bundle.testzip() is not None:
                raise SystemExit("Windows 压缩包校验失败")
    elif target == "macOS" and sys.platform == "darwin":
        subprocess.run(["codesign", "--verify", "--deep", "--strict", path], check=True)
    elif target == "Web":
        for ext in (".js", ".pck", ".wasm"):
            if not path.with_suffix(ext).is_file():
                raise SystemExit(f"网页缺少 {ext} 资源")
        html = path.read_text(encoding="utf-8").replace('lang="en"', 'lang="zh-CN"')
        html = html.replace("Your browser does not support the canvas tag.", "请用支持画布的浏览器打开。")
        html = html.replace("Your browser does not support JavaScript.", "请在浏览器中开启 JavaScript。")
        template = 'const engine = new Engine(GODOT_CONFIG);'
        if template not in html or 'engine.startGame({' not in html:
            raise SystemExit("Godot 网页模板有变化，无法挂接本地存档")
        adapter = (PROJECT / "web/save.js").read_text(encoding="utf-8")
        start = """const recordsReady = prepareValleyStorage(GODOT_CONFIG);
const engine = new Engine(GODOT_CONFIG);
async function startValleyGame(options) {
    await recordsReady;
    return engine.startGame(options);
}"""
        html = html.replace("engine.startGame({", "startValleyGame({")
        html = html.replace(template, adapter + "\n" + start)
        path.write_text(html, encoding="utf-8")
        # 内嵌页不支持 Service Worker。Godot 4.8 即使关闭 PWA 也会尝试注册更新回调。
        runtime = path.with_suffix(".js")
        code = runtime.read_text(encoding="utf-8")
        callback = "function _godot_js_pwa_cb(p_update_cb){"
        if callback in code:
            code = code.replace(callback, callback + "if(globalThis.valleyRecords)return;", 1)
            runtime.write_text(code, encoding="utf-8")
    print(path.relative_to(ROOT), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=[*PACKAGES, "all"], default="all")
    parser.add_argument("--test-only", action="store_true", help="只运行测试，不导出")
    parser.add_argument("--test", action="store_true", help="导出前运行测试")
    options = parser.parse_args()
    invoke("--import")
    if options.test_only or options.test:
        for test in TESTS:
            invoke("-s", f"res://tests/{test}.gd", test=True)
    if not options.test_only:
        for target in (PACKAGES if options.target == "all" else [options.target]):
            distribute(target)


if __name__ == "__main__":
    main()
