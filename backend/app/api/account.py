"""Account routes."""

import secrets

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.core.security import get_password_hash, verify_password
from app.models.db import User
from app.schemas import AccountRead, AccountUpdate, ConnectedAccountsRead, PasswordChange, WebhookSecretRead

router = APIRouter(prefix="/account", tags=["account"])


@router.get("", response_model=AccountRead)
def get_account(current_user: CurrentUser, session: SessionDep):
    user = session.get(User, current_user.id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return AccountRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        status_page_slug=user.status_page_slug,
        status_page_title=user.status_page_title,
        status_page_enabled=user.status_page_enabled,
        has_webhook_secret=bool(user.webhook_secret),
        created_at=user.created_at,
    )


@router.patch("", response_model=AccountRead)
def update_account(account_in: AccountUpdate, current_user: CurrentUser, session: SessionDep):
    user = session.get(User, current_user.id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if account_in.full_name is not None:
        user.full_name = account_in.full_name
    if account_in.status_page_slug is not None:
        slug = account_in.status_page_slug.strip().lower()
        existing = session.exec(select(User).where(User.status_page_slug == slug, User.id != user.id)).first()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Status page slug is already in use")
        user.status_page_slug = slug
    if account_in.status_page_title is not None:
        user.status_page_title = account_in.status_page_title
    if account_in.status_page_enabled is not None:
        user.status_page_enabled = account_in.status_page_enabled
    session.add(user)
    session.commit()
    session.refresh(user)
    return AccountRead(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        status_page_slug=user.status_page_slug,
        status_page_title=user.status_page_title,
        status_page_enabled=user.status_page_enabled,
        has_webhook_secret=bool(user.webhook_secret),
        created_at=user.created_at,
    )


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(password_in: PasswordChange, current_user: CurrentUser, session: SessionDep):
    user = session.get(User, current_user.id)
    if not user or not verify_password(password_in.current_password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    user.hashed_password = get_password_hash(password_in.new_password)
    session.add(user)
    session.commit()


@router.post("/rotate-webhook-secret", response_model=WebhookSecretRead)
def rotate_webhook_secret(current_user: CurrentUser, session: SessionDep):
    user = session.get(User, current_user.id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    secret = secrets.token_urlsafe(32)
    user.webhook_secret = secret
    session.add(user)
    session.commit()
    return WebhookSecretRead(webhook_secret=secret)


@router.get("/identities", response_model=ConnectedAccountsRead)
def list_identities(current_user: CurrentUser):
    return ConnectedAccountsRead(has_password=True, identities=[])
