
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.eval import (
    EvalProfile,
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
    request: EvalTokenRequest | EvalProfile,
    db: Session = Depends(get_db),
):
    profile = request.profile if isinstance(request, EvalTokenRequest) else request
    unique_id = uuid.uuid4().hex

    user = User(
        email=f"eval-{unique_id}@example.com",
        hashed_password=hash_password(uuid.uuid4().hex),
        full_name="Evaluation User",
        city=profile.city,
        diet=profile.diet,
        allergens=profile.allergens,
        default_budget=profile.budget,
        is_active=True,
        delivery_address=f"Evaluation address, {profile.city}",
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
