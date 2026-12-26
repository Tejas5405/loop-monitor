"""Authentication and user services."""

from sqlmodel import Session, select

from app.core.security import create_access_token, get_password_hash, verify_password
from app.models.db import User
from app.schemas import UserCreate, UserRead


def get_user_by_email(session: Session, email: str) -> User | None:
    return session.exec(select(User).where(User.email == email)).first()


def get_user(session: Session, user_id: int) -> User | None:
    return session.get(User, user_id)


def create_user(session: Session, user_in: UserCreate) -> User:
    if get_user_by_email(session, user_in.email):
        raise ValueError("Email already registered")
    user = User(
        email=user_in.email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user


def authenticate_user(session: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(session, email)
    if not user or not verify_password(password, user.hashed_password):
        return None
    if not user.is_active:
        return None
    return user


def create_access_token_for_user(user: User) -> str:
    return create_access_token(data={"sub": str(user.id)})


def user_to_read(user: User) -> UserRead:
    return UserRead.model_validate(user)
