# Optional themes

`material-*.css` are the Material 3 theme exports (gold / olive palette) in light, dark and
contrast variants. They define `--md-sys-color-*` variables under a class (`.light`, `.dark`,
`.light-high-contrast`, ...) and are **not imported anywhere**, so they have no effect today.

To trial one later, import the file and map the `--color-*` tokens in `../tokens.css` to the
`--md-sys-color-*` values. Do this in one place only; pages must never reference `--md-sys-*` directly.
