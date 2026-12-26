# Simulation core

The v0.1 interactive simulation currently runs in `frontend/src/sim.ts` so the browser can run without a backend.

Next engineering step: port the same track sampling, vehicle integration, and observation definitions into a Python package and add parity tests. Keep units in SI (metres, seconds, radians, m/s) at the simulation boundary.
