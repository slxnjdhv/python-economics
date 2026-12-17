# Python for Economics: interactive lessons

Interactive teaching pages for BS Economics students learning Python. Each lesson mixes short explanations, animated widgets and editable Python that runs in the browser through [Pyodide](https://pyodide.org).

| Unit | Topic |
| --- | --- |
| [2.1](unit-2-1/) | Variables, data types, operators, input/output, lists, tuples, sets, dictionaries |
| [2.2](unit-2-2/) | if/elif/else, conditions, for and while loops, range, break/continue, nested loops, comprehensions |

## Files

- `index.html`: course home page
- `unit-2-1/index.html`: Unit 2.1 lesson
- `assets/style.css`: shared styles
- `assets/pyexpr.js`: small Python expression engine used by the instant animations
- `assets/pyrun.js`: editable code cells that run real Python (Pyodide, loaded on first Run)
- `assets/unit21.js`: Unit 2.1 widgets
- `unit-2-2/index.html`: Unit 2.2 lesson
- `assets/unit22.js`: Unit 2.2 widgets

No build step: open `index.html` or serve the folder with `python -m http.server`.

Economic figures in the examples are rounded illustrations, not official statistics.
