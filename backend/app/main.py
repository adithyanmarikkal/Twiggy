
from fastapi import FastAPI
from app.routers.cart import router as cart_router
from app.routers.auth import router as auth_router
from app.routers.restaurants import router as restaurant_router
from app.routers.orders import router as orders_router

app = FastAPI(
    title="Twiggy Commerce API",
    description="Backend API for Twiggy Genie",
    version="1.0.0",
)

app.include_router(auth_router)
app.include_router(restaurant_router)
app.include_router(cart_router)
app.include_router(orders_router)
@app.get("/health")
def health_check():
    return {"status": "healthy"}

from app.routers.eval import router as eval_router

app.include_router(eval_router)