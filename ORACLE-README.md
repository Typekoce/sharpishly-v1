# Oracle HCM & AI Module (`OracleController` / `OracleModel`)

Zero-dependency SPA module following the Sharpishly MVC conventions (`Object.create(RenderController)`, `app.data`, `app.item()`, `replaceChildren()`). Field contracts align with the second `OracleModel` version (`cited_policy`, `escalation`, `draft_payload`, `ai_service`, `recommended`, `kpis.audit_errors`).

Co-op role: Application Engineer – Oracle HCM and AI (Job ID 1074381).

---

## 1. Setup

1. Add the files:
   - `oracle.html` (view)
   - `oracle.css` (styles, scoped under `#oracle`)
   - `oracle_controller.js` (`OracleController`)
   - `OracleController.php` and `OracleModel.php`
2. Register the route in `app.navigation()`:
   ```js
   oracle: () => OracleController.init(),
   ```
3. Add the menu link:
   ```html
   <a data-page="oracle">Oracle HCM</a>
   ```
4. Make sure the `jobs`, `logs` and `integration_workflows` tables exist. The module stores everything in them (no new tables).
5. Optional: start the Python AI service. `OracleTransportService` calls `{aiEndpoint}/health`. If it is unreachable, triage still works in "AI Fallback Mode".

### Pre-smoke-test checklist

**Stylesheet (`oracle.css`)**
- Keep `.oracle-panel` hidden by default (`display: none`) and shown only with `.is-active`.
- Override `#oracle button:hover` (specificity 1,1,1) so inactive tabs stay readable on hover:
  ```css
  #oracle .oracle-tab:hover {
      background: var(--oracle-surface-alt);
      color: var(--oracle-text);
      border-color: #94a3b8;
  }
  ```
- If your SPA hides inactive pages with a class or attribute, add `#oracle[hidden], #oracle.hidden { display: none; }`. Otherwise `#oracle { display: grid; }` can override it.

---

## 2. Step-by-step usage

Open **Oracle HCM** from the navigation menu. The page loads the overview, requirements, diagnostics and release lists in one go (a spinner shows in the header while it loads). Use the five tabs to move around.

### Step 1: Check the overview (tab: Overview & Worker Lookup)

1. Read the **KPI cards**: Workflows, Requirements, Releases and Audit Errors.
2. Read the **module badges** (Core HR, Absence, Compensation, Payroll, Journeys / AI) and the OAuth reminder.
3. Check **Recent Integration Workflows** and **Recent Jobs** (latest 5 of each).

> KPIs are counted from the latest rows fetched (workflows 25, requirements/releases 50, audit errors from the last 20 log lines), so they are capped.

### Step 2: Stage a sync payload first (tab: Integration Sync & Reports)

Worker lookup only finds workers who appear in a staged JSON sync payload, so do this before Step 3.

1. Leave **Source System** as `HCM-Sync`.
2. Choose a **preset**:
   - *Valid Assignment JSON*: worker `WRK-1001`.
   - *Invalid Compensation JSON*: negative `deltaAmount` with an empty `currency`, so validation fails.
   - *Absence CSV Extract*: two rows (`WRK-1001`, `WRK-1002`).
3. Click **Validate & Stage**.
4. Read the result badge:
   - **Validated & Staged** (green): the payload is saved with status `staged`.
   - **Validation Failed** (red): the error list is shown. The record is still saved with status `error`.

Validation rules: JSON must parse. A negative `deltaAmount` needs a currency. CSV needs a comma-separated header plus at least one row.

### Step 3: Look up a worker (tab: Overview & Worker Lookup)

1. Enter `WRK-1001` in **Worker Record Lookup** and click **Lookup Worker**.
2. A green badge (`worker_id · status`) and the worker JSON appear.
3. An unknown ID shows `Worker '…' not found.`

Notes:
- IDs are matched case-insensitively against the latest 100 workflows, using `workerId`, `worker_id` or `personNumber` on a JSON object payload.
- CSV syncs store only a row count, so CSV workers cannot be found.
- `WRK-1002` (from the invalid preset) is also returned, with status `error`, because failed payloads are still stored.

### Step 4: Triage a colleague request (tab: AI Triage & Automation)

1. Click a sample button (*Leave Carryover*, *Pay Dispute*, *Org Transfer*), or type your own prompt.
2. Optionally add a **Worker ID**.
3. Click **Triage Request**.
4. The result shows `category · cited policy · AI status`, the routing, and a draft payload (`request_id`, `worker_id`, `prompt_excerpt`).

| Keywords in prompt | Category | Policy | Routing |
|---|---|---|---|
| leave, absence, carry over | Absence & Leave | POL-LEAVE-04 | Self-Service / Digital Assistant |
| pay, salary, dispute | Payroll & Compensation | POL-COMP-02 | Human HR / Payroll Escalation |
| transfer, manager, cost-center | Assignment & Org Change | POL-ORG-03 | Self-Service / Digital Assistant |
| anything else | General HCM Query | POL-HCM-01 | Self-Service / Digital Assistant |

Rules are checked in the order shown. The *Org Transfer* sample contains the word "pay" ("next pay cycle"), so it currently classifies as Payroll & Compensation.

### Step 5: Queue an automation (same tab)

1. Enter a **Workflow ID**, for example `ABSENCE_CARRYOVER_SYNC`.
2. Optionally enter **context** as valid JSON, for example `{"departmentId":"DEPT-ENG","dryRun":true}`. Invalid JSON shows `Context must be valid JSON.`
3. Click **Queue Automation**.
4. The result shows `workflow_id`, `workflow` and `status: queued`. The new row appears under Recent Integration Workflows.

Automations are only queued. Nothing in this module executes them yet.

### Step 6: Generate a report (tab: Integration Sync & Reports)

1. Pick a domain (Workforce, Absence, Payroll, Integrations).
2. Click **Generate Report**.
3. The output includes `domain`, `generated_at`, `workflow_count`, `workflows_by_state` and `job_count`.

The metrics are currently the same for every domain. Only the `domain` label changes.

### Step 7: Capture a requirement (tab: Requirements & Config)

1. Enter the stakeholder team (default `HR`) and choose an HCM module.
2. Enter a **title** and **problem statement** (both required).
3. Leave **Proposed solution** blank to get an auto-suggestion, or write your own.
4. Tick **Automation candidate** if relevant, then click **Save Requirement**.
5. The form clears and the requirement appears in the list below (latest 50).

### Step 8: Apply a module configuration (same tab)

1. Choose a module, then enter a **config key** (for example `carryover_cutoff_days`) and **value** (for example `30`).
2. Click **Apply Configuration**.
3. The stored record is shown (`module`, `config_key`, `config_value`, `status: applied`, `updated_at`).

There is no config list view yet. Applying the same key again adds another row rather than updating the first.

### Step 9: Run a root-cause analysis (tab: Diagnostics & Releases)

1. Optionally enter an incident code (for example `INC-401`). If you leave it blank, one is generated.
2. Describe the **symptom**, for example `401 OAuth token expired on Fusion REST`.
3. Click **Run RCA**.
4. The incident appears in the list with its root cause and recommended action.

| Symptom contains | Root cause |
|---|---|
| currency, comp | Compensation payload missing ISO-4217 currency or violating salary basis rules |
| 401, token, auth | OAuth token expired or scope mismatch on Fusion REST endpoint |
| anything else | Pending supplier/Oracle trace correlation |

Each RCA is logged at `ERROR` level, so it raises the **Audit Errors** KPI. Failed syncs do the same.

### Step 10: Record a quarterly release assessment (same tab)

1. Set the **cycle** (default `26D`) and **impact** (Low, Medium or High).
2. Enter the **feature title** (required), the HCM module and the regression suite (default `REG-CORE-01`).
3. Tick **Adopt Oracle AI capability** if relevant, then click **Record Assessment**.
4. The assessment appears in the list with status `conditional`.

---

## 3. Suggested smoke-test order

1. Open the page and confirm the KPIs and module badges load.
2. Stage *Valid Assignment JSON*, then look up `WRK-1001`.
3. Stage *Invalid Compensation JSON* and confirm the red failure message and the Audit Errors increase.
4. Run all three triage samples and the report.
5. Queue an automation.
6. Save one requirement, one config, one RCA and one release assessment.

---

## 4. Endpoint reference

| UI action | Method & endpoint |
|---|---|
| Load overview | `GET /php/oracle/index` |
| Worker lookup | `GET /php/oracle/user/{id}` |
| List / save requirement | `GET` / `POST /php/oracle/requirements` |
| Apply configuration | `POST /php/oracle/configure` |
| Triage | `POST /php/oracle/triage` |
| Automation | `POST /php/oracle/automate` |
| Report | `GET /php/oracle/reports?domain=` |
| Sync | `POST /php/oracle/sync` |
| List / run RCA | `GET` / `POST /php/oracle/diagnostics` |
| List / save release | `GET` / `POST /php/oracle/releases` |

Validation failures return HTTP 422, a missing worker returns 404, and unexpected errors return 500 with a generic message.

---

## 5. Troubleshooting

| Symptom | Likely cause |
|---|---|
| All tabs show at once | `.oracle-panel` is not hidden by default in `oracle.css` |
| Worker not found | No JSON payload with that worker ID has been staged (CSV rows are never searchable) |
| "AI Fallback Mode" badge | The Python AI service is not reachable at `{aiEndpoint}/health` |
| Empty result box after submitting | The request failed with a network or non-JSON error. Check the browser console |
| Duplicate RCA or config rows | Saves currently insert a new row each time instead of updating |
| Transfer prompt shows Payroll | The word "pay" matches the payroll rule first |