"""Authentication routes."""

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.schemas import LoginCredentials, Token, UserCreate, UserRead
from app.services import auth as auth_service

router = APIRouter(prefix="", tags=["authentication"])


@router.post("/register", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, session: SessionDep):
    try:
        user = auth_service.create_user(session, user_in)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return auth_service.user_to_read(user)


@router.post("/login", response_model=Token)
def login(credentials: LoginCredentials, session: SessionDep):
    user = auth_service.authenticate_user(session, credentials.email, credentials.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return {"access_token": auth_service.create_access_token_for_user(user), "token_type": "bearer"}


@router.get("/me", response_model=UserRead)
def me(current_user: CurrentUser):
    return auth_service.user_to_read(current_user)
