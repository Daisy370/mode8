# SmartPrep Frontend Showcase Optimization Design

## Goal

Optimize the existing frontend so SmartPrep works better as an interview showcase project. The page should help an interviewer quickly understand what the system does, why the result is trustworthy, and which backend capabilities are being demonstrated.

This is not a technology-stack migration. The first version keeps the current Vanilla JS + Tailwind CDN architecture and improves layout, state presentation, information hierarchy, and visual consistency.

## Success Criteria

- The three main modules feel like one coherent product: Knowledge Base, Q&A, and Interview Workflow.
- The UI clearly exposes the project's technical value: local RAG, answer sources, persistent history, and DAG workflow progress.
- Loading, empty, failed, and completed states are visually distinct and reliable.
- Existing Q&A history and workflow history behavior still works after refresh.
- The app remains usable on desktop and narrow screens.
- No backend API, LLM config, or secret handling changes are required.

## Recommended Approach

Use a focused "project showcase console" redesign.

Compared with a pure visual refresh, this approach improves the parts interviewers will judge: clarity, credibility, and explainability. Compared with a React/Vue rewrite, it avoids large migration risk and keeps effort on the product experience.

## Scope

In scope:

- `frontend/index.html`
- `frontend/css/style.css`
- `frontend/js/knowledge.js`
- `frontend/js/qa.js`
- `frontend/js/workflow.js`

Out of scope:

- Backend API changes
- LLM provider changes
- `.env`, API keys, certificates, or CI/CD files
- React/Vue/Vite migration
- New external UI libraries

## Information Architecture

### Global Shell

Keep the left sidebar and single-page hash routing. Improve the shell so it looks like a deliberate product console:

- Sidebar with clear Chinese labels and short product subtitle.
- Main content with constrained width on large screens for readability.
- Consistent page headers: title, short description, and optional primary action.
- Consistent section rhythm: overview, action area, result/history area.

### Knowledge Base Page

Purpose: show that the project has a real local knowledge layer.

Planned structure:

1. Summary strip
   - Total documents
   - Total chunks
   - Supported file types
   - Latest import date when available

2. Actions
   - Manual entry
   - File import

3. Document list
   - File type, title, chunk count, created date
   - Clear actions: view chunks, delete

4. Chunk preview modal
   - Better title and metadata
   - Scrollable chunk list
   - Markdown rendering preserved

### Q&A Page

Purpose: show that answers are grounded in the knowledge base and do not hallucinate when local evidence is missing.

Planned structure:

1. Current question panel
   - Input and submit action
   - Clear loading state

2. Answer area
   - One active answer at a time
   - Knowledge base answer first
   - Source documents shown as collapsible evidence blocks
   - Web/LLM answer section visually separate if present

3. History sidebar
   - Recent questions
   - Delete one item
   - Clear all
   - Click to open a readable detail view

### Interview Workflow Page

Purpose: show that the workflow is a real backend process, not a decorative progress list.

Planned structure:

1. JD input area
   - Compact explanation
   - Large textarea
   - Start button and validation messages

2. Workflow progress
   - Five DAG nodes rendered from backend status snapshots
   - Clear pending/running/done/failed states
   - Status badges and stable icons

3. Results
   - Extracted skills
   - Knowledge coverage
   - Study plan
   - Mock interview questions
   - Failed run details when applicable

4. History
   - Recent workflow runs
   - Status badge
   - Click to restore result detail
   - Delete run action preserved

## Visual Direction

Use a restrained technical dashboard style:

- Neutral background, white surfaces, subtle borders.
- Avoid decorative gradients and oversized marketing sections.
- Use color only for meaning: success, warning, error, running, neutral.
- Keep card radius moderate and consistent.
- Keep information dense enough for interview demonstration, but not cramped.

## State Model

The frontend should treat backend state as authoritative:

- Workflow progress renders from `/api/v1/workflow/runs/{run_id}` snapshots.
- Q&A history remains stored in `localStorage` for the current origin.
- Workflow history remains loaded from backend SQLite records.
- UI components should re-render whole sections when state changes instead of relying on scattered partial DOM mutation.

## Error Handling

Each module should show user-visible, specific failure states:

- Knowledge import failure: show API error text in the modal status area.
- Q&A failure: replace loading card with an error card.
- Workflow failure: show failed progress and backend error details.
- Empty states should explain what data is missing and what action is available.

## Testing And Verification

Implementation should be verified with:

- `node --check frontend/js/knowledge.js`
- `node --check frontend/js/qa.js`
- `node --check frontend/js/workflow.js`
- Existing frontend tests:
  - `node frontend/js/qa-history-storage.test.js`
  - `node frontend/js/workflow-status.test.js`
- Manual browser checks:
  - Knowledge page renders with existing documents
  - Q&A page keeps history after refresh
  - Workflow progress updates from backend run snapshots
  - Workflow history detail can be opened
  - Narrow viewport does not overlap text or controls

## Documentation Note

The project previously had `README.md` and `ARCHITECTURE.md`, but no `/docs` directory. This design introduces `docs/superpowers/specs/` for planning notes only. If the implementation changes user-visible workflows significantly, `README.md` should be updated afterward to match the new frontend behavior.
