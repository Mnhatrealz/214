#!/usr/bin/env python3
"""
Shield XYZ Project Validator & Auto-Fixer
Checks Kotlin/JNI/AIDL/XML/Gradle/UI consistency and auto-fixes common issues.
Usage:
  python scripts/check_and_fix.py          # check and auto-fix
  python scripts/check_and_fix.py --check  # read-only verification (CI mode)
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def fix_or_report(path: Path, old: str, new: str, label: str, apply_fix: bool, issues: list[str], fixed: list[str]) -> str:
    content = path.read_text(encoding="utf-8")
    if old in content:
        if apply_fix:
            content = content.replace(old, new)
            path.write_text(content, encoding="utf-8")
            fixed.append(f"[FIXED] {label} in {path.relative_to(ROOT)}")
        else:
            issues.append(f"[ERROR] {label} in {path.relative_to(ROOT)}")
    return content


def main() -> int:
    parser = argparse.ArgumentParser(description="Shield XYZ check & auto-fix tool")
    parser.add_argument("--check", action="store_true", help="Report errors without modifying files")
    args = parser.parse_args()
    apply_fix = not args.check

    issues: list[str] = []
    fixed: list[str] = []

    # 1. Check Kotlin primitive .TYPE pitfalls (Kotlin Int/Long/Float/Boolean do not have .TYPE)
    kt_files = list((ROOT / "app/src").rglob("*.kt"))
    primitive_map = {
        "Int.TYPE": "java.lang.Integer.TYPE",
        "Long.TYPE": "java.lang.Long.TYPE",
        "Float.TYPE": "java.lang.Float.TYPE",
        "Double.TYPE": "java.lang.Double.TYPE",
        "Boolean.TYPE": "java.lang.Boolean.TYPE",
    }
    for kt in kt_files:
        for bad, good in primitive_map.items():
            fix_or_report(kt, bad, good, f"Invalid Kotlin primitive reflection `{bad}`", apply_fix, issues, fixed)

    # 2. Check MainActivity explicit AIDL call & Light Mode bars
    main_kt = ROOT / "app/src/main/java/com/shieldxyz/touch/MainActivity.kt"
    fix_or_report(
        main_kt,
        "engineService?.isRunning == true",
        "engineService?.isRunning() == true",
        "Prefer explicit AIDL method call `isRunning()`",
        apply_fix,
        issues,
        fixed,
    )

    # 3. Check C++ JNI signatures & unused params
    cpp_file = ROOT / "app/src/main/cpp/shield_touch_engine.cpp"
    touch_svc_kt = ROOT / "app/src/main/java/com/shieldxyz/touch/service/TouchEngineService.kt"
    cpp_txt = cpp_file.read_text(encoding="utf-8")
    svc_txt = touch_svc_kt.read_text(encoding="utf-8")

    if "Java_com_shieldxyz_touch_service_TouchEngineService_nativeStartGrabbing" not in cpp_txt:
        issues.append("[ERROR] JNI nativeStartGrabbing symbol mismatch in shield_touch_engine.cpp")
    if "Java_com_shieldxyz_touch_service_TouchEngineService_nativeStopGrabbing" not in cpp_txt:
        issues.append("[ERROR] JNI nativeStopGrabbing symbol mismatch in shield_touch_engine.cpp")
    if 'GetMethodID(cls, "onTouchFrame", "([IIIIJ)V")' not in cpp_txt:
        issues.append("[ERROR] JNI callback signature mismatch for onTouchFrame")
    if "fun onTouchFrame(" not in svc_txt:
        issues.append("[ERROR] Missing onTouchFrame callback in TouchEngineService.kt")

    # 4. Verify AIDL methods implemented in TouchEngineService
    aidl_file = ROOT / "app/src/main/aidl/com/shieldxyz/touch/ITouchEngineService.aidl"
    aidl_txt = aidl_file.read_text(encoding="utf-8")
    aidl_methods = re.findall(r"\b(?:void|boolean|String|int|long)\s+(\w+)\s*\(", aidl_txt)
    for m in aidl_methods:
        if f"override fun {m}(" not in svc_txt:
            issues.append(f"[ERROR] AIDL method `{m}` missing override in TouchEngineService.kt")

    # 5. Parse all XML files
    for xml_path in list((ROOT / "app/src").rglob("*.xml")):
        try:
            ET.parse(xml_path)
        except ET.ParseError as exc:
            issues.append(f"[ERROR] Malformed XML {xml_path.relative_to(ROOT)}: {exc}")

    styles_xml = ROOT / "app/src/main/res/values/styles.xml"
    if "Theme.Material.Light.NoActionBar" not in styles_xml.read_text(encoding="utf-8"):
        issues.append("[ERROR] styles.xml is not using Light theme default")

    # 6. Check WebView UI consistency + Bridge parity
    ui_dir = ROOT / "app/src/main/assets/ui"
    html_file = ui_dir / "index.html"
    css_file = ui_dir / "styles.css"
    js_file = ui_dir / "app.js"

    fix_or_report(
        html_file,
        '<html lang="vi" data-theme="dark">',
        '<html lang="vi" data-theme="light">',
        "index.html default theme should be light",
        apply_fix,
        issues,
        fixed,
    )

    html_txt = html_file.read_text(encoding="utf-8")
    css_txt = css_file.read_text(encoding="utf-8")
    js_txt = js_file.read_text(encoding="utf-8")

    if "user-scalable=no" in html_txt:
        issues.append("[ERROR] index.html disables viewport zoom (user-scalable=no)")
    if "transition: all" in css_txt.lower() or "transition:all" in css_txt.lower():
        issues.append("[ERROR] styles.css contains forbidden `transition: all`")

    html_ids = set(re.findall(r'id="([^"]+)"', html_txt))
    js_ids = set(re.findall(r"getElementById\('([^']+)'\)", js_txt))
    missing_ids = sorted(js_ids - html_ids)
    if missing_ids:
        issues.append(f"[ERROR] JS references missing HTML IDs: {missing_ids}")

    main_txt = main_kt.read_text(encoding="utf-8")
    kotlin_bridge_methods = set(re.findall(r"@JavascriptInterface\s+fun\s+(\w+)\s*\(", main_txt))
    js_bridge_calls = set(re.findall(r"bridge\.(\w+)\s*\(", js_txt))
    missing_bridge = sorted(js_bridge_calls - kotlin_bridge_methods)
    if missing_bridge:
        issues.append(f"[ERROR] JS calls missing @JavascriptInterface methods: {missing_bridge}")

    # 7. JS syntax check if node exists
    node_bin = shutil.which("node") or (r"D:\DuLieu\node.exe" if Path(r"D:\DuLieu\node.exe").exists() else None)
    if node_bin:
        res = subprocess.run([node_bin, "--check", str(js_file)], capture_output=True, text=True)
        if res.returncode != 0:
            issues.append(f"[ERROR] JS syntax check failed: {res.stderr.strip()}")
    else:
        print("[INFO] Node.js not found on PATH; skipped `node --check`")

    for line in fixed:
        print(line)
    for line in issues:
        print(line)

    if issues:
        print(f"\nCheck FAILED with {len(issues)} unresolved error(s).")
        return 1

    print(
        f"\nALL CHECKS PASSED "
        f"(Kotlin={len(kt_files)}, AIDL={len(aidl_methods)}, DOM_IDs={len(js_ids)}, Bridge={len(js_bridge_calls)}, Fixed={len(fixed)})"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
