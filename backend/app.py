from pathlib import Path
from typing import List, Literal
import joblib
import numpy as np
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parent.parent
model = joblib.load(ROOT / "artifacts" / "movie_model.pkl")

df = model["movies"]
matrix = model["matrix"]
tfidf = model["tfidf"]
MOODS = model["moods"]
LATEST_YEAR = model["latest_year"]
ALL_GENRES = model["all_genres"]
C = model["global_avg"]
M = 50
PAGE_SIZE = 5
POSTER_BASE = "https://image.tmdb.org/t/p/w342"

app = FastAPI(title="Easy Pick")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

def rank(mood, genres, years, industry, gems_only):
    data = df[df["year"] >= LATEST_YEAR - years]
    data = data[data["vote_count"] >= 20]
    if industry != "Both":
        data = data[data["industry"] == industry]
    if genres:
        wanted = set(genres)
        data = data[data["genre_list"].apply(lambda g: bool(wanted & set(g)))]
    if gems_only:
        data = data[(data["vote_count"] < 5000) & (data["vote_average"] >= 7)]
    if data.empty:
        return data

    if MOODS[mood]:
        query = tfidf.transform([MOODS[mood]])
        sim = cosine_similarity(query, matrix[data.index]).flatten()
        if sim.max() > 0:
            sim = sim / sim.max()
    else:
        sim = np.zeros(len(data))

    v = data["vote_count"].values
    rating_adj = (v / (v + M)) * data["vote_average"].values + (M / (v + M)) * C
    score = 0.6 * sim + 0.4 * (rating_adj / 10)
    return data.iloc[score.argsort()[::-1]]

@app.get("/")
def home():
    return {"status": "ok", "movies": len(df)}

@app.get("/genres")
def genres():
    return {"genres": ALL_GENRES}

@app.get("/recommend")
def recommend(
    mood: Literal["happy", "sad", "neutral"] = "neutral",
    genres: List[str] = Query(default=[]),
    years: int = Query(10, ge=1, le=30),
    industry: Literal["Hollywood", "Bollywood", "Both"] = "Both",
    page: int = Query(0, ge=0),
    gems_only: bool = False,
):
    ranked = rank(mood, genres, years, industry, gems_only)
    start, end = page * PAGE_SIZE, (page + 1) * PAGE_SIZE
    picked = ranked.iloc[start:end]

    results = [
        {
            "id": int(r.id),
            "title": r.title,
            "year": int(r.year),
            "rating": round(float(r.vote_average), 1),
            "votes": int(r.vote_count),
            "industry": r.industry,
            "genres": list(r.genre_list),
            "overview": r.overview,
            "poster": f"{POSTER_BASE}{r.poster_path}" if isinstance(r.poster_path, str) and r.poster_path else "",
        }
        for r in picked.itertuples()
    ]
    return {
        "page": page,
        "count": len(results),
        "has_more": end < len(ranked),
        "results": results,
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)