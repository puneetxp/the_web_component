/**
 * Shared look of every "the" web component. Colours, radius and font come from CSS custom
 * properties, so each app changes only those:
 *
 *   the-template-studio { --the-primary: #4f46e5; --the-radius: 12px; --the-font: Inter, sans-serif; }
 *
 * Everything else lives inside the component (shadow DOM), so the host page can't break it.
 */
/**
 * Dark values. Status colours and links get lighter defaults, so they stay readable on a dark
 * card; each one can be set with its own `--the-*-dark` variable.
 */
const DARK = `
    --_surface: var(--the-surface-dark, #0f172a); --_surface-2: var(--the-surface-2-dark, #1e293b);
    --_text: var(--the-text-dark, #e2e8f0); --_muted: var(--the-muted-dark, #94a3b8); --_border: var(--the-border-dark, #334155);
    --_good: var(--the-good-dark, #34d399); --_warn: var(--the-warn-dark, #fbbf24); --_bad: var(--the-bad-dark, #f87171);
    --_link: var(--the-link-dark, color-mix(in srgb, var(--_primary) 45%, #ffffff));
  `;

export const THEME_CSS = `
:host {
  --_primary: var(--the-primary, #4f46e5);
  --_on-primary: var(--the-on-primary, #ffffff);
  --_surface: var(--the-surface, #ffffff);
  --_surface-2: var(--the-surface-2, #f8fafc);
  --_text: var(--the-text, #0f172a);
  --_muted: var(--the-muted, #64748b);
  --_border: var(--the-border, #e2e8f0);
  --_good: var(--the-good, #047857);
  --_warn: var(--the-warn, #b45309);
  --_bad: var(--the-bad, #b91c1c);
  --_link: var(--the-link, var(--_primary));
  --_radius: var(--the-radius, 12px);
  --_shadow: var(--the-shadow, 0 1px 2px rgba(15, 23, 42, 0.05));
  --_input-bg: var(--the-input-bg, var(--_surface));
  --_label-color: var(--the-label-color, var(--_muted));
  --_gap: var(--the-gap, 10px);
  display: block;
  /* Layout follows the component's own width (@container), so it fits a phone or a side panel. */
  container-type: inline-size;
  min-width: 0;
  max-width: 100%;
  font: 14px/1.45 var(--the-font, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  color: var(--_text);
}
* { box-sizing: border-box; }
.card { background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius); padding: 14px; box-shadow: var(--_shadow); }
.soft { background: var(--_surface-2); border: 1px solid var(--_border); border-radius: calc(var(--_radius) - 4px); padding: 10px; }
.stack > * + * { margin-top: var(--_gap); }
.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.grid { display: grid; gap: var(--_gap); grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); }
.field-grid { display: grid; gap: calc(var(--_gap) + 2px); grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.field-wide { grid-column: 1 / -1; }
.spread { flex: 1; }
h3 { margin: 0; font-size: 15px; }
h4 { margin: 0 0 4px; font-size: 13px; }
.muted { color: var(--_muted); font-size: 12px; }
.hint { font-size: 11px; color: var(--_muted); margin-top: 2px; }
.good { color: var(--_good); } .warn { color: var(--_warn); } .bad { color: var(--_bad); }
label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--_label-color); }
input, select, textarea {
  font: inherit; color: var(--_text); background: var(--_input-bg);
  border: 1px solid var(--_border); border-radius: calc(var(--_radius) - 4px); padding: 8px 10px; width: 100%;
}
textarea { resize: vertical; min-height: 64px; }
input:focus, select:focus, textarea:focus { outline: 2px solid color-mix(in srgb, var(--_primary) 35%, transparent); border-color: var(--_primary); }
button {
  font: inherit; cursor: pointer; border-radius: calc(var(--_radius) - 4px); padding: 8px 14px;
  border: 1px solid var(--_border); background: var(--_surface); color: var(--_text);
}
button.primary { background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary); }
button.link { border: 0; background: none; color: var(--_link); padding: 4px 6px; }
button:disabled { opacity: .55; cursor: default; }
.notice { border-radius: calc(var(--_radius) - 4px); padding: 8px 10px; font-size: 13px; }
.notice.error { background: color-mix(in srgb, var(--_bad) 10%, transparent); color: var(--_bad); }
.notice.info { background: color-mix(in srgb, var(--_primary) 8%, transparent); }
.notice.ok { background: color-mix(in srgb, var(--_good) 12%, transparent); color: var(--_good); }
.chip { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; border: 1px solid var(--_border); color: var(--_muted); }
.chips-box {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 6px 8px;
  border: 1px solid var(--_border); border-radius: calc(var(--_radius) - 4px);
  background: var(--_input-bg); min-height: 38px;
}
.chips-box:focus-within { outline: 2px solid color-mix(in srgb, var(--_primary) 35%, transparent); border-color: var(--_primary); }
.chips-box input { border: 0; padding: 2px 4px; outline: none; background: transparent; flex: 1; min-width: 120px; width: auto; box-shadow: none; }
.chip-item {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; font-size: 12px;
  background: color-mix(in srgb, var(--_primary) 10%, var(--_surface)); color: var(--_text);
  border: 1px solid color-mix(in srgb, var(--_primary) 25%, var(--_border));
}
.chip-remove { border: 0; background: none; padding: 0 2px; line-height: 1; font-size: 14px; color: var(--_muted); cursor: pointer; }
.chip-remove:hover { color: var(--_bad); }
.checkbox-row { display: flex; align-items: flex-start; gap: 8px; flex-direction: row; font-size: 13px; color: var(--_text); cursor: pointer; }
.checkbox-row input[type="checkbox"] { width: auto; margin-top: 2px; }
.section-head { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--_muted); margin: 4px 0 0; }
.field-col { display: flex; flex-direction: column; gap: 4px; }
.field-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; color: var(--_label-color); }
.mini-btn {
  border: 1px solid var(--_border); background: var(--_surface-2); color: var(--_link);
  border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 600; line-height: 1.4; cursor: pointer;
}
.mini-btn:hover { border-color: var(--_primary); }
.preset-row { display: flex; flex-wrap: wrap; gap: 6px; }
.preset-btn {
  border: 1px solid var(--_border); background: var(--_surface-2); color: var(--_text);
  border-radius: 999px; padding: 5px 11px; font-size: 12px; font-weight: 500; cursor: pointer;
}
.preset-btn.active {
  background: var(--_primary); color: var(--_on-primary); border-color: var(--_primary);
}
.inline-add {
  margin-top: 4px; padding: 10px; border: 1px dashed var(--_border);
  border-radius: calc(var(--_radius) - 4px); background: var(--_surface-2);
}
.empty-prereq {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px;
  font-size: 11px; color: var(--_warn); padding: 4px 8px; border-radius: calc(var(--_radius) - 4px);
  background: color-mix(in srgb, var(--_warn) 10%, transparent);
}
.bar { height: 6px; border-radius: 3px; background: var(--_border); overflow: hidden; }
.bar > span { display: block; height: 100%; background: var(--_primary); }
@media (prefers-color-scheme: dark) {
  :host(:not([theme="light"]):not([no-dark]):not([dark="false"])) {${DARK}}
}
:host([theme="dark"]:not([no-dark]):not([dark="false"])) {${DARK}}
`;
