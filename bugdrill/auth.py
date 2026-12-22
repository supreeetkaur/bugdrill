"""Accounts: storing passwords safely, and knowing who is asking."""

import os
import secrets
from datetime import timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from bugdrill.db import User, get_session, now

# Without a SECRET_KEY we make one up. Then everybody has to log in again after a restart.
SECRET = os.getenv("SECRET_KEY") or secrets.token_hex(32)

hasher = PasswordHasher()
Db = Annotated[Session, Depends(get_session)]
Token = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]


def hash_password(password):
    return hasher.hash(password)


def password_is_right(user, password):
    try:
        return hasher.verify(user.password_hash, password)
    except VerifyMismatchError:
        return False


def new_token(user):
    return jwt.encode({"sub": str(user.id), "exp": now() + timedelta(days=7)}, SECRET, algorithm="HS256")


def current_user(db: Db, token: Token):
    user = None
    if token:
        try:
            data = jwt.decode(token.credentials, SECRET, algorithms=["HS256"])
            user = db.get(User, int(data["sub"]))
        except jwt.InvalidTokenError:
            pass  # a wrong, changed or old token is the same as no token
    if not user:
        raise HTTPException(401, "Please log in.")
    return user


Me = Annotated[User, Depends(current_user)]
