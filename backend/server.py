from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import httpx
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Any
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

EMERGENT_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

# ─────────────────────────────────────────────────────────────
# Models
# ─────────────────────────────────────────────────────────────
class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None


class Coord(BaseModel):
    lat: float
    lon: float
    alt: float = 0


class Spot(BaseModel):
    id: str = Field(default_factory=lambda: f"spot_{uuid.uuid4().hex[:10]}")
    name: str
    target: str = ""
    country: str = "fr"
    color: str = "#00f0ff"
    obs: Coord
    tgt: Coord
    mid: List[Coord] = Field(default_factory=list)
    dist_km: float = 0
    azimut: Optional[float] = None
    type: str = "montagne_pyrenees"
    criteria: dict = Field(default_factory=dict)
    particularites: dict = Field(default_factory=dict)
    custom: bool = False


class JournalEntry(BaseModel):
    id: str = Field(default_factory=lambda: f"jr_{uuid.uuid4().hex[:10]}")
    spot_id: str = ""
    spot_name: str = ""
    date: str = ""
    result: str = ""  # vu / partiel / rate
    score: Optional[int] = None
    comment: str = ""
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


# ─────────────────────────────────────────────────────────────
# Auth helpers
# ─────────────────────────────────────────────────────────────
async def get_current_user(request: Request) -> User:
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")

    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user_doc = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user_doc)


# ─────────────────────────────────────────────────────────────
# Auth routes
# ─────────────────────────────────────────────────────────────
@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    session_id = request.headers.get("X-Session-ID")
    if not session_id:
        raise HTTPException(status_code=400, detail="Missing X-Session-ID")

    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(EMERGENT_SESSION_URL, headers={"X-Session-ID": session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")
    data = r.json()

    email = data["email"]
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data.get("name", existing.get("name")),
                      "picture": data.get("picture", existing.get("picture"))}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": data.get("name", ""),
            "picture": data.get("picture", ""),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        await seed_default_spots(user_id)

    session_token = data["session_token"]
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    response.set_cookie(
        key="session_token", value=session_token, httponly=True,
        secure=True, samesite="none", path="/", max_age=7 * 24 * 3600,
    )
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return User(**user_doc)


@api_router.get("/auth/me", response_model=User)
async def auth_me(user: User = Depends(get_current_user)):
    return user


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


# ─────────────────────────────────────────────────────────────
# Spots CRUD
# ─────────────────────────────────────────────────────────────
@api_router.get("/spots", response_model=List[Spot])
async def list_spots(user: User = Depends(get_current_user)):
    docs = await db.spots.find({"user_id": user.user_id}, {"_id": 0, "user_id": 0}).to_list(500)
    return [Spot(**d) for d in docs]


@api_router.post("/spots", response_model=Spot)
async def create_spot(spot: Spot, user: User = Depends(get_current_user)):
    doc = spot.model_dump()
    doc["user_id"] = user.user_id
    await db.spots.insert_one(doc)
    return spot


@api_router.put("/spots/{spot_id}", response_model=Spot)
async def update_spot(spot_id: str, spot: Spot, user: User = Depends(get_current_user)):
    doc = spot.model_dump()
    doc["id"] = spot_id
    doc["user_id"] = user.user_id
    res = await db.spots.update_one({"id": spot_id, "user_id": user.user_id}, {"$set": doc})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Spot not found")
    return Spot(**doc)


@api_router.delete("/spots/{spot_id}")
async def delete_spot(spot_id: str, user: User = Depends(get_current_user)):
    res = await db.spots.delete_one({"id": spot_id, "user_id": user.user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Spot not found")
    return {"ok": True}


# ─────────────────────────────────────────────────────────────
# Journal
# ─────────────────────────────────────────────────────────────
@api_router.get("/journal", response_model=List[JournalEntry])
async def list_journal(user: User = Depends(get_current_user)):
    docs = await db.journal.find({"user_id": user.user_id}, {"_id": 0, "user_id": 0}).sort("created_at", -1).to_list(200)
    return [JournalEntry(**d) for d in docs]


@api_router.post("/journal", response_model=JournalEntry)
async def create_journal(entry: JournalEntry, user: User = Depends(get_current_user)):
    doc = entry.model_dump()
    doc["user_id"] = user.user_id
    await db.journal.insert_one(doc)
    return entry


DEFAULT_SPOTS = [
    {"name": "Pic du Midi de Bigorre", "target": "Pic du Canigou", "country": "fr", "color": "#00f0ff",
     "obs": {"lat": 42.9369, "lon": 0.1411, "alt": 2877}, "tgt": {"lat": 42.5192, "lon": 2.4567, "alt": 2784},
     "dist_km": 190, "type": "montagne_pyrenees", "particularites": {"mistral": False, "dust": True}},
    {"name": "Mont Ventoux", "target": "Monte Cinto (Corse)", "country": "fr", "color": "#ff00e5",
     "obs": {"lat": 44.1739, "lon": 5.2786, "alt": 1910}, "tgt": {"lat": 42.3796, "lon": 8.9226, "alt": 2706},
     "dist_km": 305, "type": "mediterranee_corse", "particularites": {"mistral": True, "dust": True}},
    {"name": "Crêt de la Perdrix (Pilat)", "target": "Barre des Écrins", "country": "fr", "color": "#39ff14",
     "obs": {"lat": 45.3908, "lon": 4.5747, "alt": 1432}, "tgt": {"lat": 44.9219, "lon": 6.3585, "alt": 4102},
     "dist_km": 150, "type": "montagne_pyrenees", "particularites": {"mistral": False, "dust": False}},
    {"name": "Aiguille du Midi", "target": "Cervin / Matterhorn", "country": "fr", "color": "#ffe600",
     "obs": {"lat": 45.8786, "lon": 6.8873, "alt": 3842}, "tgt": {"lat": 45.9763, "lon": 7.6586, "alt": 4478},
     "dist_km": 61, "type": "montagne_pyrenees", "particularites": {"mistral": False, "dust": False}},
    {"name": "Puy de Dôme", "target": "Mont Blanc", "country": "fr", "color": "#a5f3fc",
     "obs": {"lat": 45.7723, "lon": 2.9647, "alt": 1465}, "tgt": {"lat": 45.8326, "lon": 6.8652, "alt": 4808},
     "dist_km": 305, "type": "montagne_pyrenees", "particularites": {"mistral": False, "dust": False}},
    {"name": "Canigou", "target": "Montserrat (Espagne)", "country": "fr", "color": "#fbbf24",
     "obs": {"lat": 42.5192, "lon": 2.4567, "alt": 2784}, "tgt": {"lat": 41.5926, "lon": 1.8380, "alt": 1236},
     "dist_km": 120, "type": "montagne_pyrenees", "particularites": {"mistral": False, "dust": True}},
]


async def seed_default_spots(user_id: str):
    docs = []
    for s in DEFAULT_SPOTS:
        d = dict(s)
        d["id"] = f"spot_{uuid.uuid4().hex[:10]}"
        d["user_id"] = user_id
        docs.append(d)
    if docs:
        await db.spots.insert_many(docs)


@api_router.get("/")
async def root():
    return {"message": "VLD Engine API"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
