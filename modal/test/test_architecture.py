"""Architecture rules for Python application schemas."""

import ast
from pathlib import Path


def test_pydantic_models_are_defined_in_schemes() -> None:
    app_root = Path(__file__).parents[1] / "app"
    violations = tuple(
        (path, node.name)
        for path in app_root.rglob("*.py")
        if "schemes" not in path.relative_to(app_root).parts[:3]
        for node in ast.walk(ast.parse(path.read_text()))
        if isinstance(node, ast.ClassDef)
        and any(
            (isinstance(base, ast.Name) and base.id == "BaseModel")
            or (isinstance(base, ast.Attribute) and base.attr == "BaseModel")
            for base in node.bases
        )
    )
    assert not violations, (
        f"Pydantic BaseModel classes must be in app/domains/*/schemes/: {violations}"
    )


def test_external_data_uses_scheme_models() -> None:
    app_root = Path(__file__).parents[1] / "app"
    violations = tuple(
        (path.relative_to(app_root), node.lineno)
        for path in app_root.rglob("*.py")
        if "schemes" not in path.relative_to(app_root).parts[:3]
        for node in ast.walk(ast.parse(path.read_text()))
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id == "isinstance"
            and len(node.args) > 1
            and (
                (
                    isinstance(node.args[1], ast.Name)
                    and node.args[1].id in {"dict", "list"}
                )
                or (
                    isinstance(node.args[1], ast.Tuple)
                    and any(
                        isinstance(element, ast.Name) and element.id in {"dict", "list"}
                        for element in node.args[1].elts
                    )
                )
            )
        )
        or (
            isinstance(node, ast.Subscript)
            and isinstance(node.value, ast.Name)
            and node.value.id == "dict"
            and isinstance(node.slice, ast.Tuple)
            and len(node.slice.elts) == 2
            and isinstance(node.slice.elts[0], ast.Name)
            and node.slice.elts[0].id == "str"
            and isinstance(node.slice.elts[1], ast.Name)
            and node.slice.elts[1].id == "object"
        )
        or (isinstance(node, ast.Name) and node.id == "Any")
        or (
            isinstance(node, ast.Attribute)
            and node.attr == "Any"
            and isinstance(node.value, ast.Name)
            and node.value.id == "typing"
        )
    )
    assert not violations, (
        f"外部データは schemes/ のモデルで model_validate する: {violations}"
    )
