#!/usr/bin/env python3
"""Install the bundled Codex Skill offline without replacing an existing copy."""

import os
from pathlib import Path
import shutil
import sys


def main():
    source = Path(__file__).resolve().parents[1] / "skills" / "vault-desktop"
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex").expanduser()
    dest = home / "skills" / source.name
    files = ("SKILL.md", "agents/openai.yaml", "references/propose.md")
    for name in files:
        path = source / name
        if not path.is_file() or path.is_symlink() or path.resolve() != path:
            sys.exit(f"Missing or unexpected source file: {path}")
    try:
        dest.mkdir(parents=True, mode=0o700)
    except FileExistsError:
        sys.exit(f"Already exists: {dest}. No files were changed.")
    try:
        for name in files:
            target = dest / name
            target.parent.mkdir(exist_ok=True)
            with target.open("xb") as out:
                out.write((source / name).read_bytes())
    except OSError:
        shutil.rmtree(dest, ignore_errors=True)
        raise
    print(f"Installed {dest}. Restart Codex to load $vault-desktop.")


if __name__ == "__main__":
    if len(sys.argv) != 1:
        sys.exit("Usage: python3 scripts/install-skill.py")
    main()
