<<<<<<< HEAD
# AI Racing Lab

An open-source, browser-first autonomous motorsport research playground. The initial release is a playable 2D prototype; the architecture is intended to grow toward multi-track reinforcement learning, camera-based driving, 2.5D/3D circuits, and a community track editor.

## v0.1 features

- Browser-based top-down simulator
- Three selectable prototype circuits
- Keyboard driving (WASD or arrow keys)
- Simplified balanced bicycle-model dynamics
- Track boundaries, off-track state, lap timer and telemetry
- Structured observation preview: lateral offset, heading error, curvature and lookahead samples
- Follow-car camera and racing-line visualization toggle
- FastAPI health/capabilities scaffold

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173).

Optional API scaffold:

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API health check: http://localhost:8000/health

## Controls

- W / Up: throttle
- S / Down: brake
- A / Left: steer left
- D / Right: steer right
- Start driving / Pause: start or pause simulation
- Reset: return to the start line

## Current model limitations

This is an engineering prototype, not a validated motorsport simulator. It uses a kinematic bicycle model with a simplified speed-dependent lateral grip/yaw-rate limit. It does not yet model tyre slip curves, load transfer, suspension, aerodynamic downforce, drivetrain gearing, weather, or elevation/banking. The AI button is a UI placeholder; no agent is trained in v0.1. The racing-line overlay currently displays the track centerline, not an optimized racing line.

## Roadmap

1. Extract a shared simulation specification and port the physics to Python.
2. Add tests and deterministic simulation stepping.
3. Add a baseline Pure Pursuit driver.
4. Expose a Gymnasium environment and train PPO.
5. Add image observations and a CNN policy.
6. Add procedural track generation and held-out track evaluation.
7. Add racing-line optimization and vehicle setup adaptation.
8. Add elevation/banking and 3D rendering.
9. Add a browser track editor, user accounts and cloud training.

## Repository layout

```text
frontend/       React + TypeScript browser simulator
backend/        FastAPI scaffold
simulation/     Simulation architecture notes
```

## License

MIT for original project code. Third-party datasets, circuit geometry, fonts, and assets must retain their respective licenses and attribution. No official Formula One affiliation is implied.
=======
# ai-racing-lab
>>>>>>> 24887550845518658f36a340476cf9337192a0cb
