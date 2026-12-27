
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.eval import (
    EvalTokenRequest,
    EvalTokenResponse,
)
from app.services.auth import (
    hash_password,
    create_access_token,
)

router = APIRouter(
    prefix="/api/eval",
    tags=["Evaluation"],
)


@router.post(
    "/token",
    response_model=EvalTokenResponse,
)
def create_eval_token(
    request: EvalTokenRequest,
    db: Session = Depends(get_db),
):
    unique_id = uuid.uuid4().hex

    user = User(
        email=f"eval-{unique_id}@twiggy.local",
        hashed_password=hash_password(uuid.uuid4().hex),
        full_name="Evaluation User",
        city=request.profile.city,
        diet=request.profile.diet,
        allergens=request.profile.allergens,
        default_budget=request.profile.budget,
        is_active=True,
        delivery_address=f"Evaluation address, {request.profile.city}",
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)

        token = create_access_token(str(user.id))

        return EvalTokenResponse(token=token)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create evaluation user",
        )
