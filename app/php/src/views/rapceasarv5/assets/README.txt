RAP CEASAR — FIXED ENHANCED BUILD

1. Extract this folder.
2. Keep index.html beside the rap-ceasar-assets folder.
3. Open index.html in a modern browser, or serve the folder from your local web server.

FIX INCLUDED:
The view subclasses (HeaderView, HeroView, and other BaseView-derived views)
were calling this.render(template) from inside their own render() overrides.
That re-entered the override recursively until the browser threw
"RangeError: Maximum call stack size exceeded".
Those template insertions now call super.render(template), which delegates
once to BaseView.render() and writes the HTML into the view root.

The inline JavaScript passed a syntax check after the patch.
