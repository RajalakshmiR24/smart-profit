from fastapi import APIRouter

from app.api.v1 import auth, market, paper_trading, user

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(market.router)
api_router.include_router(user.router)
api_router.include_router(paper_trading.router)

