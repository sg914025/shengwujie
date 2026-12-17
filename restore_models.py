"""张轩博 · 仅从有权使用的本地目录按清单恢复，默认只检查，不联网。"""
import argparse, hashlib, json, shutil
from pathlib import Path

BASE = Path(__file__).resolve().parent
def digest(path):
    if not path.is_file():
        return None
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--from-dir", type=Path, help="含声无界、安卓采集端的本地项目根目录")
    args = parser.parse_args()
    entries = json.loads((BASE / "models.sha256.json").read_text("utf-8"))
    missing = 0
    for key, expected in entries.items():
        dest = (BASE / key).resolve()
        if not any(dest.is_relative_to(folder) for folder in (BASE / "声无界/models", BASE / "安卓采集端/assets/csl")):
            raise ValueError(key)
        if digest(dest) == expected:
            print("OK", key)
            continue
        if args.from_dir and not dest.exists():
            origin = (args.from_dir / key).resolve()
            if origin.is_relative_to(args.from_dir.resolve()) and digest(origin) == expected:
                dest.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(origin, dest)
                if digest(dest) == expected:
                    print("已恢复", key)
                    continue
        print("缺失或校验不符，已跳过", key)
        missing += 1
    print("可选文件未就绪", missing, "/", len(entries))
    return int(bool(missing))

if __name__ == "__main__":
    raise SystemExit(main())
