# Repository Guidelines

## Project Structure & Module Organization
This repository is a small Node.js battery simulation package, not a monorepo. The core runtime lives in `simulator.js`, which starts a Modbus TCP server and updates the in-memory battery state once per second. `client.js` is a polling terminal client that reads the same register map and prints a live status view. Runtime configuration examples live in `battery_config.yaml`; dependency state is tracked in `package.json` and `pnpm-lock.yaml`.

## Build, Test, and Development Commands
- `pnpm install`: install dependencies from `package.json`.
- `node simulator.js`: start the Modbus simulator on port `1502`.
- `node client.js`: connect to the local simulator and print telemetry.
- `node api.js`: start the HTTP/WebSocket bridge for browser clients on port `3000`.
- `pnpm test`: run the Node test suite in `tests/`.

Run the simulator in one terminal and either the CLI client or the API server in another when developing locally.

## Coding Style & Naming Conventions
Use CommonJS (`require`, `module.exports` if added) to match the current codebase. Follow the existing formatting in `simulator.js` and `client.js`: 2-space indentation, semicolons, and descriptive camelCase names such as `targetPower`, `registersToBuffer`, and `pollBatteryData`. Prefer `const` by default and `let` only for mutable state.

Keep Modbus register mappings and scaling factors explicit in code comments when changing them.

## Testing Guidelines
There is no automated test suite yet. For now, validate changes by running `node simulator.js` and `node client.js` together and confirming the client output matches the expected register behavior. When adding tests, place them in a new `tests/` directory and use names like `simulator.test.js`.

## Commit & Pull Request Guidelines
Git history is not available in this workspace, so no repository-specific commit convention can be inferred. Use short, imperative commit messages such as `Add HVAC power loss to meter output`. PRs should describe the behavioral change, note any Modbus register or YAML config changes, and include terminal output or screenshots when the client display changes.

## Configuration Notes
Keep `battery_config.yaml` synchronized with server behavior, especially `modbus_port` and charge/discharge curves. Do not commit secrets; this project currently uses only local config and package metadata.
