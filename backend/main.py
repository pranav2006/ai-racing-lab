from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="AI Racing Lab API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok", "service": "ai-racing-lab-api", "version": "0.1.0"}

@app.get("/api/v1/capabilities")
def capabilities():
    return {
        "simulation": "browser-prototype",
        "training": "planned",
        "observation_modes": ["structured_state", "vision"],
        "algorithms": ["PPO", "SAC"],
    }
