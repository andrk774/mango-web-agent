"""Check small integer examples by inspecting a restricted expression tree.
No user source is compiled for execution or passed to a Python interpreter.
"""

import ast
import operator

OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
}
FUNCS = {
    "sorted": sorted,
    "min": min,
    "max": max,
    "sum": sum,
    "len": len,
    "abs": abs,
    "int": int,
    "list": list,
    "tuple": tuple,
}


def predict(source, sample):
    tree = ast.parse(source)
    if sum(1 for _ in ast.walk(tree)) > 150:
        raise ValueError
    values = {}
    lines = iter(sample.splitlines())
    output = []

    def calc(node):
        if isinstance(node, ast.Name):
            return values[node.id]
        if (
            isinstance(node, ast.Constant)
            and type(node.value) is int
            and abs(node.value) < 10**20
        ):
            return node.value
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return -calc(node.operand)
        if isinstance(node, (ast.List, ast.Tuple)):
            seq = [calc(x) for x in node.elts]
            if not all(type(x) in (int, float) for x in seq):
                raise ValueError
            return seq
        if isinstance(node, ast.Subscript):
            seq = calc(node.value)
            if not isinstance(seq, (list, tuple)):
                raise ValueError
            return seq[calc(node.slice)]
        if isinstance(node, ast.BinOp):
            a, b = calc(node.left), calc(node.right)
            if not all(type(v) in (int, float) and abs(v) < 10**25 for v in (a, b)):
                raise ValueError
            return OPS[type(node.op)](a, b)
        if isinstance(node, ast.Call) and not node.keywords:
            fn = node.func
            if isinstance(fn, ast.Attribute) and fn.attr == "split" and not node.args:
                v = calc(fn.value)
                if isinstance(v, str):
                    return v.split()
            if isinstance(fn, ast.Name):
                if fn.id == "input" and not node.args:
                    return next(lines)
                if (
                    fn.id == "map"
                    and len(node.args) == 2
                    and isinstance(node.args[0], ast.Name)
                    and node.args[0].id == "int"
                ):
                    return list(map(int, calc(node.args[1])))
                if fn.id in FUNCS:
                    return FUNCS[fn.id](*(calc(v) for v in node.args))
        raise ValueError

    for stmt in tree.body:
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1:
            target = stmt.targets[0]
            value = calc(stmt.value)
            if isinstance(target, ast.Name):
                values[target.id] = value
            elif isinstance(target, ast.Tuple):
                for name, v in zip(target.elts, value, strict=True):
                    if not isinstance(name, ast.Name):
                        raise ValueError
                    values[name.id] = v
            else:
                raise ValueError
        elif isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Call):
            call = stmt.value
            if (
                not isinstance(call.func, ast.Name)
                or call.func.id != "print"
                or call.keywords
            ):
                raise ValueError
            output.append(" ".join(str(calc(item)) for item in call.args))
        else:
            raise ValueError
    if not output:
        raise ValueError
    return "\n".join(output)


def compare(source, raw, expected):
    try:
        actual = predict(source, raw)
    except (
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        StopIteration,
        ArithmeticError,
        RecursionError,
        SyntaxError,
    ):
        return (
            None,
            "Пример не проверен. Поддерживаются простые выражения с числами и print.",
        )
    if actual.strip() == expected.strip():
        return (
            True,
            "Результат совпал с примером. Другие входные данные не проверялись.",
        )
    return (
        False,
        f"На входе {raw[:120]} ожидалось {expected[:120]}, получилось {actual[:120]}. Исправь алгоритм.",
    )
