# Frontend Showcase Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing SmartPrep frontend into a polished project-showcase console suitable for interview demonstration.

**Architecture:** Keep the current Vanilla JS + Tailwind CDN single-page app. Improve the global shell, shared CSS primitives, and the three page renderers without changing backend APIs or LLM configuration.

**Tech Stack:** HTML, CSS, Vanilla JavaScript, Tailwind CDN, existing Node-based frontend tests.

## Global Constraints

- Do not modify `backend/config.py`, `.env`, API keys, certificates, or CI/CD files.
- Do not introduce React, Vue, Vite, or new external UI libraries.
- Treat workflow backend snapshots as authoritative for progress rendering.
- Preserve Q&A history in `localStorage`.
- Preserve workflow history from backend SQLite records.
- Keep edits scoped to frontend files and planning docs.

---

### Task 1: Global Shell And Shared Styles

**Files:**
- Modify: `frontend/index.html`
- Modify: `frontend/css/style.css`

**Interfaces:**
- Consumes: existing hash navigation and `#main-content`.
- Produces: reusable CSS utility classes for page headers, cards, stats, badges, modal panels, and responsive layout.

- [ ] Update `index.html` body shell to support desktop sidebar and mobile-friendly layout.
- [ ] Add script cache-busting versions for changed frontend scripts.
- [ ] Add shared CSS classes for `.app-shell`, `.sidebar`, `.content-shell`, `.page-header`, `.metric-card`, `.surface-card`, `.status-badge`, `.modal-panel`, and responsive behavior.
- [ ] Verify with `node --check` after JS changes in later tasks.

### Task 2: Knowledge Base Showcase Page

**Files:**
- Modify: `frontend/js/knowledge.js`

**Interfaces:**
- Consumes: `GET /api/v1/knowledge`, `GET /api/v1/knowledge/{id}`, `POST /api/v1/knowledge/upload`, `POST /api/v1/knowledge/manual`, `DELETE /api/v1/knowledge/{id}`.
- Produces: a knowledge page with summary metrics, clearer document list, and improved chunk preview.

- [ ] Render page header with import/manual actions.
- [ ] Add summary metrics derived from `knowledgeDocs`.
- [ ] Preserve empty state and document actions.
- [ ] Improve chunk preview modal with document metadata and readable chunk cards.
- [ ] Run `node --check frontend/js/knowledge.js`.

### Task 3: Q&A Showcase Page

**Files:**
- Modify: `frontend/js/qa.js`

**Interfaces:**
- Consumes: `POST /api/v1/qa/ask`, `localStorage` key `smartprep.qaHistory`.
- Produces: a Q&A page with one active answer, stronger evidence presentation, and preserved history interactions.

- [ ] Render a two-column desktop layout with active answer and history.
- [ ] Preserve mobile fallback to a single column.
- [ ] Render source documents as evidence blocks under the knowledge-base answer.
- [ ] Keep current-answer clearing before each new answer.
- [ ] Preserve delete-one and clear-all history actions.
- [ ] Run `node --check frontend/js/qa.js`.
- [ ] Run `node frontend/js/qa-history-storage.test.js`.

### Task 4: Workflow Showcase Page

**Files:**
- Modify: `frontend/js/workflow.js`

**Interfaces:**
- Consumes: `POST /api/v1/workflow/interview-prep`, `GET /api/v1/workflow/runs`, `GET /api/v1/workflow/runs/{id}`, `DELETE /api/v1/workflow/runs/{id}`.
- Produces: a workflow page with clearer JD input, backend-driven progress, staged results, and readable history.

- [ ] Render workflow as a showcase process: JD input, progress, result, history.
- [ ] Keep progress rendering from full backend snapshots.
- [ ] Improve result cards for skills, coverage, study plan, and mock questions.
- [ ] Preserve failed run rendering and history detail loading.
- [ ] Run `node --check frontend/js/workflow.js`.
- [ ] Run `node frontend/js/workflow-status.test.js`.

### Task 5: Final Verification

**Files:**
- Review: `frontend/index.html`
- Review: `frontend/css/style.css`
- Review: `frontend/js/knowledge.js`
- Review: `frontend/js/qa.js`
- Review: `frontend/js/workflow.js`

**Interfaces:**
- Consumes: all outputs from Tasks 1-4.
- Produces: verified frontend optimization.

- [ ] Run JS syntax checks for all modified frontend JS files.
- [ ] Run existing frontend tests.
- [ ] Inspect changed files for accidental backend/config edits.
- [ ] Report exact files changed and verification results.
