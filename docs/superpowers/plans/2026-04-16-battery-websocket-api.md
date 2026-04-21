# Battery WebSocket API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose the simulator state to browser clients through `GET /api/battery` and `WebSocket /ws` without exposing Modbus directly.

**Architecture:** Add a small Node HTTP server that polls the local Modbus simulator, parses registers through a shared module, serves the latest snapshot over HTTP, and broadcasts updates over WebSocket. Keep register decoding in one shared file so the terminal client and API stay consistent.

**Tech Stack:** Node.js, `modbus-serial`, `express`, `ws`, `vitest`

---

### Task 1: Shared register parser

**Files:**
- Create: `battery-data.js`
- Modify: `client.js`
- Test: `tests/battery-data.test.js`

- [ ] Write failing parser tests for representative register payloads.
- [ ] Run the tests and confirm they fail for missing parser module.
- [ ] Implement the minimal parser and register-buffer helper.
- [ ] Update `client.js` to consume the shared parser.
- [ ] Re-run tests and confirm they pass.

### Task 2: API and WebSocket server

**Files:**
- Create: `api.js`
- Modify: `package.json`

- [ ] Add runtime dependencies and scripts for the API server.
- [ ] Implement a polling loop that reads Modbus registers and stores the latest snapshot.
- [ ] Add `GET /api/battery` returning the latest JSON snapshot.
- [ ] Add `WebSocket /ws` that sends the latest snapshot on connect and on each poll update.
- [ ] Return a clear startup/error state when the simulator is unavailable.

### Task 3: Verification

**Files:**
- Modify: `AGENTS.md`

- [ ] Update contributor commands for the new API process.
- [ ] Run unit tests.
- [ ] Start the simulator and API together and verify `GET /api/battery` and `WebSocket /ws` both emit data.
