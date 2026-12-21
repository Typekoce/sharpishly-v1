# Oracle HCM & AI Module (`OracleController` / `OracleModel`)

Zero-dependency SPA module following the Sharpishly MVC conventions (`Object.create(RenderController)`, `app.data`, `app.item()`, and `replaceChildren()`). Field contracts align with the second `OracleModel` version (`cited_policy`, `escalation`, `draft_payload`, `ai_service`, `recommended`, and `kpis.audit_errors`).

## Pre-Smoke-Test Checklist

### Stylesheet (`oracle.css`)
- **Tab visibility:** Keep `.oracle-panel` hidden by default (`display: none`) and shown only with `.is-active`.
- **Tab hover specificity:** Override `#oracle button:hover` `(1,1,1)` with explicit surface, text, and border rules on `#oracle .oracle-tab:hover`:
  ```css
  #oracle .oracle-tab:hover {
      background: var(--oracle-surface-alt);
      color: var(--oracle-text);
      border-color: #94a3b8;
  }
