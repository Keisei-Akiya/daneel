"""Architecture rules for Python application schemas."""

import ast
from pathlib import Path


def test_pydantic_models_are_defined_in_schemes() -> None:
    app_root = Path(__file__).parents[1] / "app"
    violations = tuple(
        (path, node.name)
        for path in app_root.rglob("*.py")
        if "schemes" not in path.relative_to(app_root).parts
        for node in ast.walk(ast.parse(path.read_text()))
        if isinstance(node, ast.ClassDef)
        and any(
            (isinstance(base, ast.Name) and base.id == "BaseModel")
            or (isinstance(base, ast.Attribute) and base.attr == "BaseModel")
            for base in node.bases
        )
    )
    assert not violations, f"Pydantic BaseModel classes must be in app/schemes/: {violations}"
