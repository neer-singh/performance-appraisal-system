import argparse
import ast
import json
import sys
from pathlib import Path


def executable_lines(function: ast.FunctionDef | ast.AsyncFunctionDef) -> set[int]:
    lines: set[int] = set()

    def collect(node: ast.AST) -> None:
        if isinstance(node, ast.stmt):
            lines.add(node.lineno)
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node is not function:
                return
        for child in ast.iter_child_nodes(node):
            collect(child)

    for statement in function.body:
        collect(statement)
    return lines


def check_function_coverage(report_path: Path, threshold: float) -> tuple[int, int]:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    analytics_root = Path(__file__).resolve().parents[1]
    covered_functions = 0
    total_functions = 0

    for file_name, file_report in report["files"].items():
        source_path = Path(file_name)
        if not source_path.is_absolute():
            source_path = Path.cwd() / source_path
            if not source_path.is_file():
                source_path = analytics_root / file_name
        if not source_path.is_file():
            continue

        source_path = source_path.resolve()
        if "AnalyticsService" not in source_path.parts or "app" not in source_path.parts:
            continue

        tree = ast.parse(source_path.read_text(encoding="utf-8"), filename=str(source_path))
        executed_lines = set(file_report["executed_lines"])
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                total_functions += 1
                if executable_lines(node) & executed_lines:
                    covered_functions += 1

    percentage = 0.0 if total_functions == 0 else covered_functions * 100 / total_functions
    print(f"Function coverage: {percentage:.2f}% ({covered_functions}/{total_functions})")
    if total_functions == 0:
        print("No AnalyticsService application functions were found in the coverage report.", file=sys.stderr)
        return covered_functions, total_functions
    if percentage < threshold:
        print(f"Function coverage is below the required {threshold:.2f}%.", file=sys.stderr)
        return covered_functions, total_functions
    return covered_functions, total_functions


def main() -> int:
    parser = argparse.ArgumentParser(description="Enforce Python function coverage from a coverage.py JSON report.")
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--fail-under", type=float, default=85.0)
    args = parser.parse_args()

    if not 0 <= args.fail_under <= 100:
        parser.error("--fail-under must be between 0 and 100.")
    covered, total = check_function_coverage(args.report, args.fail_under)
    return 0 if total > 0 and covered * 100 / total >= args.fail_under else 1


if __name__ == "__main__":
    raise SystemExit(main())
