from fastapi import APIRouter, HTTPException, status, Depends, Query
from typing import List, Optional, overload, Literal
from datetime import datetime, timezone, timedelta
from sqlalchemy import func
import secrets
import string
import httpx

from app.models.invite import (
    InviteCreate,
    InviteUpdate,
    Invite,
    InviteWithUsers,
    PlexUser,
    RedeemInviteRequest,
    ValidateInviteResponse,
    InviteStatsResponse,
)
from app.database import db, InviteDB, PlexUserDB, PlexStatsDB
from app.utils.logger import logger
from app.middleware.auth import require_auth
from app.config import settings
from app.services.notifications import notification_service
from app.utils.plex_invite import (
    check_plexapi_available,
    get_plex_libraries,
    invite_plex_friend,
    invite_plex_home,
    remove_plex_user,
)

router = APIRouter(prefix="/api/invites", tags=["invites"])


def get_plex_config_from_settings(instance_id: Optional[str] = None):
    """Get Plex configuration from settings, optionally for a specific instance"""
    from app.api.plex import load_plex_config

    if instance_id:
        return load_plex_config(instance_id)

    # Fallback: load first instance
    return load_plex_config()


def get_default_instance_id() -> Optional[str]:
    """Instance that legacy records (plex_instance_id = NULL) belong to."""
    from app.api.plex import get_sync_instance_id
    from app.config import settings

    instances = settings.PLEX_INSTANCES or []
    sync_id = get_sync_instance_id()
    if sync_id and any(i.get("id") == sync_id for i in instances):
        return sync_id
    return instances[0].get("id") if instances else None


def instance_filter_clause(model, instance_id: str):
    """SQL clause matching records of an instance; legacy NULL rows map to the default instance."""
    clause = model.plex_instance_id == instance_id
    if instance_id == get_default_instance_id():
        clause = clause | model.plex_instance_id.is_(None)
    return clause


def resolve_server_name(plex_instance_id: Optional[str]) -> str:
    """Server name of the invite's own instance (default instance for legacy invites)."""
    config = get_plex_config_from_settings(
        str(plex_instance_id) if plex_instance_id else None
    )
    return config["server_name"] if config else "Plex Server"


def generate_invite_code(length: int = 8) -> str:
    """Generate a random invite code"""
    chars = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(chars) for _ in range(length))


@overload
def db_invite_to_pydantic(
    db_invite: InviteDB, include_users: Literal[True], plex_server: str = "Plex Server"
) -> InviteWithUsers: ...


@overload
def db_invite_to_pydantic(
    db_invite: InviteDB,
    include_users: Literal[False] = False,
    plex_server: str = "Plex Server",
) -> Invite: ...


def db_invite_to_pydantic(
    db_invite: InviteDB, include_users: bool = False, plex_server: str = "Plex Server"
) -> Invite | InviteWithUsers:
    """Convert database invite to Pydantic model"""
    from app.utils.logger import logger

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    is_expired = False
    if db_invite.expires_at:
        is_expired = db_invite.expires_at < now

    is_exhausted = False
    if db_invite.usage_limit and db_invite.used_count >= db_invite.usage_limit:
        is_exhausted = True

    logger.debug(f"Creating invite model for: {plex_server}")

    base_data = {
        "id": db_invite.id,
        "code": db_invite.code,
        "created_at": db_invite.created_at,
        "created_by": db_invite.created_by,
        "expires_at": db_invite.expires_at,
        "usage_limit": db_invite.usage_limit,
        "used_count": db_invite.used_count,
        "allow_sync": db_invite.allow_sync,
        "allow_camera_upload": db_invite.allow_camera_upload,
        "allow_channels": db_invite.allow_channels,
        "plex_home": db_invite.plex_home,
        "libraries": db_invite.libraries,
        "is_active": db_invite.is_active,
        "is_expired": is_expired,
        "is_exhausted": is_exhausted,
        "plex_server": plex_server,
        "plex_instance_id": db_invite.plex_instance_id,
    }

    if include_users:
        users = [
            PlexUser(
                id=u.id,
                email=u.email,
                username=u.username,
                plex_id=u.plex_id,
                thumb=u.thumb,
                invite_id=u.invite_id,
                created_at=u.created_at,
                last_seen=u.last_seen,
                expires_at=u.expires_at,
                is_active=u.is_active,
                plex_instance_id=u.plex_instance_id,
            )
            for u in db_invite.users
        ]
        result = InviteWithUsers(**base_data, users=users)

        # Log invite details in a readable format
        usage_limit_str = result.usage_limit if result.usage_limit else "unlimited"
        usage_info = (
            "Exhausted"
            if result.is_exhausted
            else f"{result.used_count}/{usage_limit_str} uses"
        )
        logger.debug(
            f"Invite created successfully:\n"
            f"  Code: {result.code}\n"
            f"  Server: {result.plex_server}\n"
            f"  Created by: {result.created_by}\n"
            f"  Status: {'Expired' if result.is_expired else 'Active'} | {usage_info}\n"
            f"  Users: {len(users)} registered"
        )

        # Log user details if any
        if users:
            logger.debug(f"  Registered users:")
            for user in users:
                status = "Active" if user.is_active else "Inactive"
                logger.debug(f"    - {user.username} ({user.email}) | {status}")

        return result

    logger.debug(f"Invite '{db_invite.code}' created for {plex_server}")
    return Invite(**base_data)


async def invite_plex_user(
    email: str,
    plex_config: dict,
    libraries: str,
    allow_sync: bool,
    allow_camera_upload: bool,
    allow_channels: bool,
    plex_home: bool,
) -> tuple[bool, Optional[str]]:
    """
    Invite a user to Plex server
    Returns: (success, error_message)
    """
    try:
        url = plex_config["url"].rstrip("/")
        token = plex_config["token"]

        # Check if PlexAPI is available
        if not check_plexapi_available():
            logger.warning("PlexAPI not available - invitation not sent")
            logger.info(
                f"Would invite {email} to Plex (PlexAPI required for actual invitation)"
            )
            # For now, return success so the system can still track the invite
            # In production, you should install PlexAPI: pip install plexapi
            return True, None

        # Determine which libraries to share
        logger.info(f"Processing libraries parameter: '{libraries}'")
        if libraries == "all":
            # Get all libraries
            library_list = await get_plex_libraries(url, token)
            library_ids = [lib["id"] for lib in library_list]
            logger.info(f"Sharing ALL libraries: {library_ids}")
        else:
            # Parse comma-separated IDs
            library_ids = [
                lib_id.strip() for lib_id in libraries.split(",") if lib_id.strip()
            ]
            logger.info(f"Sharing SPECIFIC libraries: {library_ids}")

        logger.info(
            f"Inviting {email} to Plex with {len(library_ids)} libraries: {library_ids}"
        )

        # Invite based on type
        if plex_home:
            success, error = await invite_plex_home(
                server_url=url,
                token=token,
                email=email,
                library_ids=library_ids,
                allow_sync=allow_sync,
                allow_camera_upload=allow_camera_upload,
                allow_channels=allow_channels,
            )
        else:
            success, error = await invite_plex_friend(
                server_url=url,
                token=token,
                email=email,
                library_ids=library_ids,
                allow_sync=allow_sync,
                allow_camera_upload=allow_camera_upload,
                allow_channels=allow_channels,
            )

        return success, error

    except Exception as e:
        logger.error(f"Error inviting Plex user: {e}", exc_info=True)
        return False, str(e)


@router.post("/", response_model=Invite)
async def create_invite(
    invite_data: InviteCreate, username: str = Depends(require_auth)
):
    """Create a new invite code"""
    try:
        session = db.get_session()
        try:
            # Use custom code if provided, otherwise generate one
            if invite_data.custom_code:
                code = invite_data.custom_code.strip().upper()
                # Validate custom code
                if len(code) < 4:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Custom code must be at least 4 characters long",
                    )
                if not code.replace("-", "").replace("_", "").isalnum():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Custom code can only contain letters, numbers, hyphens, and underscores",
                    )
                # Check if code already exists
                if session.query(InviteDB).filter_by(code=code).first():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="This invite code already exists",
                    )
            else:
                # Generate unique code
                code = generate_invite_code()
                while session.query(InviteDB).filter_by(code=code).first():
                    code = generate_invite_code()

            # Calculate expiration
            expires_at = None
            if invite_data.expires_in_days:
                expires_at = datetime.now(timezone.utc).replace(
                    tzinfo=None
                ) + timedelta(days=invite_data.expires_in_days)

            # Create invite
            db_invite = InviteDB(
                code=code,
                created_by=username,
                expires_at=expires_at,
                usage_limit=invite_data.usage_limit,
                allow_sync=invite_data.allow_sync,
                allow_camera_upload=invite_data.allow_camera_upload,
                allow_channels=invite_data.allow_channels,
                plex_home=invite_data.plex_home,
                libraries=invite_data.libraries,
                plex_instance_id=invite_data.plex_instance_id,
            )

            session.add(db_invite)
            session.commit()
            session.refresh(db_invite)

            logger.info(
                f"Created invite {code} by {username} for instance {invite_data.plex_instance_id}"
            )

            # Get Plex server name from the target instance
            plex_config = get_plex_config_from_settings(invite_data.plex_instance_id)
            plex_server = plex_config["server_name"] if plex_config else "Plex Server"

            # Send notification
            try:
                await notification_service.notify_invite_created(
                    code=code,
                    created_by=username,
                    server_name=plex_server,
                    usage_limit=invite_data.usage_limit,
                )
            except Exception:
                pass

            return db_invite_to_pydantic(db_invite, plex_server=plex_server)

        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error creating invite: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error creating invite: {str(e)}",
        )


@router.get("/")
async def list_invites(
    include_inactive: bool = False,
    instance_id: Optional[str] = Query(None),
    username: str = Depends(require_auth),
) -> List[InviteWithUsers]:
    """List all invites, optionally filtered by Plex instance"""
    try:
        session = db.get_session()
        try:
            # Get Plex server name for the requested instance
            plex_config = get_plex_config_from_settings(instance_id)
            plex_server = plex_config["server_name"] if plex_config else "Plex Server"
            logger.info(f"Using Plex server name: {plex_server}")

            query = session.query(InviteDB)

            if not include_inactive:
                query = query.filter_by(is_active=True)

            # Filter by instance if specified
            if instance_id:
                query = query.filter(instance_filter_clause(InviteDB, instance_id))

            invites = query.order_by(InviteDB.created_at.desc()).all()

            # Auto-update missing user info (username, plex_id, thumb) for users without thumb
            if plex_config and plex_config.get("token"):
                for invite in invites:
                    if invite.users:
                        for user in invite.users:
                            # Check if user is missing thumb or username
                            if not user.thumb or not user.username:
                                try:
                                    logger.info(
                                        f"Auto-fetching missing info for user {user.email}"
                                    )
                                    from app.utils.plex_invite import get_plex_user_info

                                    user_info = await get_plex_user_info(
                                        token=plex_config["token"], email=user.email
                                    )

                                    if user_info:
                                        logger.info(
                                            f"Successfully fetched info for {user.email}: {user_info}"
                                        )
                                        user.username = (
                                            user_info.get("username") or user.username
                                        )
                                        user.plex_id = (
                                            user_info.get("id") or user.plex_id
                                        )
                                        user.thumb = (
                                            user_info.get("thumb") or user.thumb
                                        )
                                        session.commit()
                                        logger.info(
                                            f"Updated user {user.email} with avatar and info"
                                        )
                                    else:
                                        logger.warning(
                                            f"Could not fetch info for user {user.email}"
                                        )
                                except Exception as user_error:
                                    logger.warning(
                                        f"Error auto-updating user {user.email}: {user_error}"
                                    )
                                    # Continue processing other users even if one fails
                                    continue

            return [
                db_invite_to_pydantic(
                    inv,
                    include_users=True,
                    plex_server=resolve_server_name(
                        str(inv.plex_instance_id) if inv.plex_instance_id else None
                    ),
                )
                for inv in invites
            ]

        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error listing invites: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error listing invites: {str(e)}",
        )


@router.get("/plex/config")
async def get_plex_config(
    username: str = Depends(require_auth),
    instance_id: Optional[str] = Query(None),
):
    """Get Plex server configuration and available libraries"""
    try:
        from app.api.plex import load_plex_config

        plex_config = (
            load_plex_config(instance_id)
            if instance_id
            else get_plex_config_from_settings()
        )

        if not plex_config:
            return {
                "servers": [],
                "libraries": [],
                "error": "Plex server not configured",
            }

        # For now, return single server (can be extended for multiple servers later)
        servers = [
            {
                "id": "default",
                "name": plex_config["server_name"],
                "url": plex_config["url"],
            }
        ]

        # Fetch libraries
        libraries = []
        try:
            if check_plexapi_available():
                libraries = await get_plex_libraries(
                    plex_config["url"],
                    plex_config["token"],
                )
        except Exception as lib_error:
            logger.warning(f"Could not fetch libraries: {lib_error}")

        return {"servers": servers, "libraries": libraries}

    except Exception as e:
        logger.error(f"Error fetching Plex config: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error fetching Plex configuration: {str(e)}",
        )


@router.get("/stats", response_model=InviteStatsResponse)
async def get_invite_stats(
    instance_id: Optional[str] = Query(None),
    username: str = Depends(require_auth),
):
    """Get invite statistics, optionally filtered by Plex instance"""
    try:
        session = db.get_session()
        try:
            now = datetime.now(timezone.utc).replace(tzinfo=None)

            def _instance_filter(query, model):
                if instance_id:
                    return query.filter(instance_filter_clause(model, instance_id))
                return query

            total_invites = _instance_filter(session.query(InviteDB), InviteDB).count()

            # Active invites: is_active=True AND not expired AND not exhausted
            active_invites = _instance_filter(
                session.query(InviteDB).filter(
                    InviteDB.is_active == True,
                    (InviteDB.expires_at.is_(None)) | (InviteDB.expires_at > now),
                    (InviteDB.usage_limit.is_(None))
                    | (InviteDB.used_count < InviteDB.usage_limit),
                ),
                InviteDB,
            ).count()

            total_users = _instance_filter(
                session.query(PlexUserDB), PlexUserDB
            ).count()
            active_users = _instance_filter(
                session.query(PlexUserDB).filter_by(is_active=True), PlexUserDB
            ).count()

            # Calculate used up invites
            used_up_invites = _instance_filter(
                session.query(InviteDB).filter(
                    InviteDB.usage_limit.isnot(None),
                    InviteDB.used_count >= InviteDB.usage_limit,
                ),
                InviteDB,
            ).count()

            # Calculate total redemptions
            total_redemptions = (
                _instance_filter(session.query(InviteDB), InviteDB)
                .with_entities(func.sum(InviteDB.used_count))
                .scalar()
                or 0
            )

            return InviteStatsResponse(
                total_invites=total_invites,
                active_invites=active_invites,
                used_up_invites=used_up_invites,
                total_redemptions=total_redemptions,
                total_users=total_users,
                active_users=active_users,
            )

        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error getting invite stats: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting invite stats: {str(e)}",
        )


@router.get("/{invite_id}", response_model=InviteWithUsers)
async def get_invite(invite_id: int, username: str = Depends(require_auth)):
    """Get a specific invite by ID"""
    try:
        session = db.get_session()
        try:
            db_invite = session.query(InviteDB).filter_by(id=invite_id).first()

            if not db_invite:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found"
                )

            # Get Plex server name from the invite's instance
            plex_config = get_plex_config_from_settings(
                str(db_invite.plex_instance_id) if db_invite.plex_instance_id else None
            )
            plex_server = plex_config["server_name"] if plex_config else "Plex Server"

            return db_invite_to_pydantic(
                db_invite, include_users=True, plex_server=plex_server
            )

        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error getting invite: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting invite: {str(e)}",
        )


@router.put("/{invite_id}", response_model=Invite)
async def update_invite(
    invite_id: int, invite_data: InviteUpdate, username: str = Depends(require_auth)
):
    """Update an existing invite"""
    try:
        session = db.get_session()
        try:
            db_invite = session.query(InviteDB).filter_by(id=invite_id).first()

            if not db_invite:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found"
                )

            # Update fields - use model_fields_set to detect explicitly provided fields
            update_data = invite_data.model_dump(exclude_unset=True)

            for field, value in update_data.items():
                if hasattr(db_invite, field):
                    setattr(db_invite, field, value)  # type: ignore

            session.commit()
            session.refresh(db_invite)

            logger.info(f"Updated invite {db_invite.code} by {username}")

            # Get Plex server name from the invite's instance
            plex_config = get_plex_config_from_settings(
                str(db_invite.plex_instance_id) if db_invite.plex_instance_id else None
            )
            plex_server = plex_config["server_name"] if plex_config else "Plex Server"

            return db_invite_to_pydantic(db_invite, plex_server=plex_server)

        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating invite: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error updating invite: {str(e)}",
        )


@router.delete("/{invite_id}")
async def delete_invite(invite_id: int, username: str = Depends(require_auth)):
    """Delete an invite code (does not remove users from Plex - use User Accounts page for that)"""
    try:
        session = db.get_session()
        try:
            db_invite = session.query(InviteDB).filter_by(id=invite_id).first()

            if not db_invite:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found"
                )

            code = db_invite.code

            # Check if invite has associated users
            users = session.query(PlexUserDB).filter_by(invite_id=invite_id).all()
            user_count = len(users)

            if user_count > 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot delete invite with {user_count} active user(s). Please remove users first from User Accounts page.",
                )

            # Delete invite
            session.delete(db_invite)
            session.commit()

            logger.info(f"Deleted invite {code} by {username}")

            return {
                "success": True,
                "message": "Invite deleted successfully",
            }

        except Exception as e:
            session.rollback()
            raise
        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error deleting invite: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error deleting invite: {str(e)}",
        )


# Public endpoints (no auth required)


@router.post("/validate", response_model=ValidateInviteResponse)
async def validate_invite(code: str):
    """Validate an invite code (public endpoint)"""
    try:
        session = db.get_session()
        try:
            db_invite = session.query(InviteDB).filter_by(code=code.upper()).first()

            if not db_invite:
                return ValidateInviteResponse(
                    valid=False,
                    message="Einladungscode nicht gefunden",
                    invite=None,
                    plex_server_name=None,
                )

            if not db_invite.is_active:
                return ValidateInviteResponse(
                    valid=False,
                    message="Diese Einladung wurde deaktiviert",
                    invite=None,
                    plex_server_name=None,
                )

            now = datetime.now(timezone.utc).replace(tzinfo=None)

            if db_invite.expires_at and db_invite.expires_at < now:
                return ValidateInviteResponse(
                    valid=False,
                    message="Diese Einladung ist abgelaufen",
                    invite=None,
                    plex_server_name=None,
                )

            if db_invite.usage_limit and db_invite.used_count >= db_invite.usage_limit:
                return ValidateInviteResponse(
                    valid=False,
                    message="Diese Einladung hat das maximale Nutzungslimit erreicht",
                    invite=None,
                    plex_server_name=None,
                )

            # Get Plex server name from config
            # Get Plex server name from the invite's instance
            plex_config = get_plex_config_from_settings(
                str(db_invite.plex_instance_id) if db_invite.plex_instance_id else None
            )
            server_name = plex_config["server_name"] if plex_config else "Plex Server"

            return ValidateInviteResponse(
                valid=True,
                message="Valid invite code",
                invite=db_invite_to_pydantic(db_invite, plex_server=server_name),
                plex_server_name=server_name,
            )

        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error validating invite: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error validating invite: {str(e)}",
        )


@router.post("/redeem")
async def redeem_invite(request: RedeemInviteRequest):
    """Redeem an invite code and invite user to Plex (public endpoint)"""
    try:
        session = db.get_session()
        try:
            # Validate invite
            db_invite = (
                session.query(InviteDB).filter_by(code=request.code.upper()).first()
            )

            if not db_invite:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Invite code not found",
                )

            if not db_invite.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This invite has been disabled",
                )

            now = datetime.now(timezone.utc).replace(tzinfo=None)

            if db_invite.expires_at and db_invite.expires_at < now:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This invite has expired",
                )

            if db_invite.usage_limit and db_invite.used_count >= db_invite.usage_limit:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This invite has reached its usage limit",
                )

            # Check if user already redeemed an invite
            existing_user = (
                session.query(PlexUserDB).filter_by(email=request.email.lower()).first()
            )
            if existing_user and existing_user.is_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="This email has already been invited and is currently active",
                )

            # Get Plex config from the invite's instance
            plex_config = get_plex_config_from_settings(
                str(db_invite.plex_instance_id) if db_invite.plex_instance_id else None
            )
            if not plex_config:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Plex server not configured",
                )

            # Invite user to Plex
            success, error = await invite_plex_user(
                email=str(request.email),
                plex_config=plex_config,
                libraries=db_invite.libraries,  # type: ignore
                allow_sync=db_invite.allow_sync,  # type: ignore
                allow_camera_upload=db_invite.allow_camera_upload,  # type: ignore
                allow_channels=db_invite.allow_channels,  # type: ignore
                plex_home=db_invite.plex_home,  # type: ignore
            )

            if not success:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=f"Failed to invite user to Plex: {error}",
                )

            # If user previously existed but was inactive, reactivate them
            if existing_user:
                logger.info(f"Reactivating previously removed user: {request.email}")
                existing_user.is_active = True  # type: ignore
                existing_user.invite_id = db_invite.id  # type: ignore
                existing_user.plex_instance_id = db_invite.plex_instance_id  # type: ignore
                existing_user.created_at = datetime.now(timezone.utc).replace(tzinfo=None)  # type: ignore
                plex_user = existing_user
            else:
                # Create new user record
                plex_user = PlexUserDB(
                    email=request.email.lower(),
                    invite_id=db_invite.id,
                    plex_instance_id=db_invite.plex_instance_id,
                    username=None,  # Will be populated when user accepts invite
                    plex_id=None,  # Will be populated when user accepts invite
                    thumb=None,  # Will be populated when user accepts invite
                )
                session.add(plex_user)

            # Update invite usage
            db_invite.used_count += 1  # type: ignore

            session.commit()
            session.refresh(plex_user)

            # Try to fetch user info from Plex (may not be available until user accepts)
            # This runs in the background and doesn't block the response
            from app.utils.plex_invite import get_plex_user_info
            import asyncio

            try:
                # Wait a moment for Plex to process
                await asyncio.sleep(2)

                user_info = await get_plex_user_info(
                    token=plex_config["token"],
                    email=str(request.email),
                )

                if user_info:
                    logger.info(
                        f"Successfully fetched user info for {request.email}: username={user_info.get('username')}"
                    )
                    # Update the user record with the info
                    session2 = db.get_session()
                    try:
                        db_user = (
                            session2.query(PlexUserDB)
                            .filter_by(id=plex_user.id)
                            .first()
                        )
                        if db_user:
                            db_user.username = user_info.get("username")  # type: ignore
                            db_user.plex_id = user_info.get("id")  # type: ignore
                            db_user.thumb = user_info.get("thumb")  # type: ignore
                            session2.commit()
                            session2.refresh(db_user)
                            # Update local reference
                            plex_user = db_user
                            logger.info(f"Updated user record for {request.email}")
                    finally:
                        session2.close()
                else:
                    logger.info(
                        f"User info not yet available for {request.email} - will be populated when they accept the invitation"
                    )
            except Exception as e:
                logger.warning(f"Could not fetch user info immediately: {e}")

            logger.info(f"User {request.email} redeemed invite {db_invite.code}")

            # Send notifications
            try:
                server_name = plex_config.get("server_name", "") if plex_config else ""
                await notification_service.notify_invite_redeemed(
                    code=str(db_invite.code),
                    email=str(request.email),
                    server_name=server_name,
                )
                await notification_service.notify_user_added(
                    email=str(request.email), server_name=server_name
                )
            except Exception:
                pass

            return {
                "success": True,
                "message": f"Successfully invited to Plex! Check {request.email} for the invitation email.",
                "user": PlexUser(
                    id=plex_user.id,  # type: ignore
                    email=plex_user.email,  # type: ignore
                    username=plex_user.username,  # type: ignore
                    plex_id=plex_user.plex_id,  # type: ignore
                    thumb=plex_user.thumb,  # type: ignore
                    invite_id=plex_user.invite_id,  # type: ignore
                    created_at=plex_user.created_at,  # type: ignore
                    last_seen=plex_user.last_seen,  # type: ignore
                    expires_at=plex_user.expires_at,  # type: ignore
                    is_active=plex_user.is_active,  # type: ignore
                    plex_instance_id=plex_user.plex_instance_id,  # type: ignore
                ),
            }

        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error redeeming invite: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error redeeming invite: {str(e)}",
        )


@router.get("/users", response_model=List[PlexUser])
async def list_plex_users(
    instance_id: Optional[str] = Query(None),
    username: str = Depends(require_auth),
):
    """List all Plex users created via invites, optionally filtered by instance"""
    try:
        session = db.get_session()
        try:
            query = session.query(PlexUserDB)

            if instance_id:
                query = query.filter(
                    (PlexUserDB.plex_instance_id == instance_id)
                    | (PlexUserDB.plex_instance_id.is_(None))
                )

            db_users = query.order_by(PlexUserDB.created_at.desc()).all()

            users = [
                PlexUser(
                    id=u.id,  # type: ignore
                    email=u.email,  # type: ignore
                    username=u.username,  # type: ignore
                    plex_id=u.plex_id,  # type: ignore
                    thumb=u.thumb,  # type: ignore
                    invite_id=u.invite_id,  # type: ignore
                    created_at=u.created_at,  # type: ignore
                    last_seen=u.last_seen,  # type: ignore
                    expires_at=u.expires_at,  # type: ignore
                    is_active=u.is_active,  # type: ignore
                    plex_instance_id=u.plex_instance_id,  # type: ignore
                )
                for u in db_users
            ]

            return users

        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error listing plex users: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error listing plex users: {str(e)}",
        )


@router.get("/tmdb/api-key")
async def get_tmdb_api_key():
    """Get TMDB API key for invite redemption backgrounds (public endpoint)"""
    return {"api_key": settings.TMDB_API_KEY or ""}


@router.post("/users/{user_id}/refresh", response_model=PlexUser)
async def refresh_user_info(user_id: int, username: str = Depends(require_auth)):
    """Refresh user information from Plex (username, plex_id, avatar)"""
    try:
        session = db.get_session()
        try:
            db_user = session.query(PlexUserDB).filter_by(id=user_id).first()

            if not db_user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
                )

            # Get Plex config from the user's instance
            plex_config = get_plex_config_from_settings(
                str(db_user.plex_instance_id) if db_user.plex_instance_id else None
            )
            if not plex_config:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail="Plex server not configured",
                )

            # Fetch fresh user info from Plex
            from app.utils.plex_invite import get_plex_user_info

            user_info = await get_plex_user_info(
                token=plex_config["token"],
                email=str(db_user.email),  # type: ignore
            )

            if user_info:
                # Update user info
                db_user.username = user_info.get("username")  # type: ignore
                db_user.plex_id = user_info.get("id")  # type: ignore
                db_user.thumb = user_info.get("thumb")  # type: ignore

                session.commit()
                session.refresh(db_user)

                logger.info(
                    f"Refreshed Plex info for user {db_user.email} by {username}"
                )
            else:
                logger.warning(
                    f"Could not fetch Plex info for user {db_user.email} - user may not exist on Plex"
                )

            return PlexUser(
                id=db_user.id,  # type: ignore
                email=db_user.email,  # type: ignore
                username=db_user.username,  # type: ignore
                plex_id=db_user.plex_id,  # type: ignore
                thumb=db_user.thumb,  # type: ignore
                invite_id=db_user.invite_id,  # type: ignore
                created_at=db_user.created_at,  # type: ignore
                last_seen=db_user.last_seen,  # type: ignore
                expires_at=db_user.expires_at,  # type: ignore
                is_active=db_user.is_active,  # type: ignore
                plex_instance_id=db_user.plex_instance_id,  # type: ignore
            )

        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error refreshing user info: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error refreshing user info: {str(e)}",
        )


@router.delete("/users/{user_id}")
async def delete_user(user_id: int, username: str = Depends(require_auth)):
    """Delete a user from database and remove from Plex server"""
    try:
        session = db.get_session()
        try:
            db_user = session.query(PlexUserDB).filter_by(id=user_id).first()

            if not db_user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
                )

            user_email = db_user.email

            # Get Plex config from the user's instance
            plex_config = get_plex_config_from_settings(
                str(db_user.plex_instance_id) if db_user.plex_instance_id else None
            )

            # Remove user from Plex server
            if plex_config and user_email:
                from app.utils.plex_invite import remove_plex_user

                success, error = await remove_plex_user(
                    token=plex_config["token"], email=str(user_email)
                )

                if success:
                    logger.info(f"Removed {user_email} from Plex server")
                else:
                    logger.warning(f"Failed to remove {user_email} from Plex: {error}")
                    # Continue with database deletion even if Plex removal fails

            # Delete user from database
            invite_id = db_user.invite_id
            session.delete(db_user)
            session.commit()

            logger.info(f"Deleted user {user_email} by {username}")

            # Send notification
            try:
                server_name = plex_config.get("server_name", "") if plex_config else ""
                await notification_service.notify_user_removed(
                    email=str(user_email), server_name=server_name, removed_by=username
                )
            except Exception:
                pass

            # Check if this was the last user for this invite
            # If so, automatically delete the invite as well
            if invite_id:
                remaining_users = (
                    session.query(PlexUserDB).filter_by(invite_id=invite_id).count()
                )
                if remaining_users == 0:
                    # No more users for this invite, delete it
                    invite = session.query(InviteDB).filter_by(id=invite_id).first()
                    if invite:
                        invite_code = invite.code
                        session.delete(invite)
                        session.commit()
                        logger.info(
                            f"Auto-deleted invite {invite_code} (no remaining users)"
                        )

            return {
                "success": True,
                "message": f"User {user_email} removed from Plex and database",
            }

        except Exception as e:
            session.rollback()
            raise
        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error deleting user: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error deleting user: {str(e)}",
        )


@router.put("/users/{user_id}/expiration", response_model=PlexUser)
async def update_user_expiration(
    user_id: int, expiration_data: dict, username: str = Depends(require_auth)
):
    """Update a user's expiration date"""
    try:
        session = db.get_session()
        try:
            db_user = session.query(PlexUserDB).filter_by(id=user_id).first()

            if not db_user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail="User not found"
                )

            # Update expiration date
            expires_at_str = expiration_data.get("expires_at")
            if expires_at_str:
                # Parse ISO datetime string
                db_user.expires_at = datetime.fromisoformat(expires_at_str.replace("Z", "+00:00")).replace(tzinfo=None)  # type: ignore
            else:
                db_user.expires_at = None  # type: ignore

            session.commit()
            session.refresh(db_user)

            logger.info(f"Updated expiration for user {db_user.email} by {username}")

            return PlexUser(
                id=db_user.id,  # type: ignore
                email=db_user.email,  # type: ignore
                username=db_user.username,  # type: ignore
                plex_id=db_user.plex_id,  # type: ignore
                thumb=db_user.thumb,  # type: ignore
                invite_id=db_user.invite_id,  # type: ignore
                created_at=db_user.created_at,  # type: ignore
                last_seen=db_user.last_seen,  # type: ignore
                expires_at=db_user.expires_at,  # type: ignore
                is_active=db_user.is_active,  # type: ignore
            )

        finally:
            session.close()

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating user expiration: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error updating user expiration: {str(e)}",
        )


async def check_expired_invites():
    """Background task to check for expired user accounts and remove them from Plex"""
    try:
        session = db.get_session()
        now = datetime.now(timezone.utc).replace(tzinfo=None)

        try:
            # First, try to update user info for users missing username/plex_id/thumb
            users_missing_info = (
                session.query(PlexUserDB)
                .filter(
                    PlexUserDB.is_active == True,
                    (PlexUserDB.username.is_(None) | PlexUserDB.thumb.is_(None)),
                )
                .all()
            )

            if users_missing_info:
                logger.info(
                    f"Found {len(users_missing_info)} users with missing info, attempting to update"
                )
                plex_config = get_plex_config_from_settings()

                if plex_config:
                    from app.utils.plex_invite import get_plex_user_info

                    for user in users_missing_info:
                        try:
                            user_info = await get_plex_user_info(
                                token=plex_config["token"],
                                email=str(user.email),  # type: ignore
                            )

                            if user_info:
                                user.username = user_info.get("username")  # type: ignore
                                user.plex_id = user_info.get("id")  # type: ignore
                                user.thumb = user_info.get("thumb")  # type: ignore
                                logger.info(
                                    f"Updated info for user {user.email}: username={user_info.get('username')}"
                                )
                        except Exception as e:
                            logger.debug(f"Could not update info for {user.email}: {e}")

            # Get all expired user accounts
            expired_users = (
                session.query(PlexUserDB)
                .filter(
                    PlexUserDB.expires_at.isnot(None),
                    PlexUserDB.expires_at < now,
                    PlexUserDB.is_active == True,
                )
                .all()
            )

            if expired_users:
                logger.info(f"Found {len(expired_users)} expired user accounts")

                # Get Plex config
                plex_config = get_plex_config_from_settings()

                if plex_config:
                    for user in expired_users:
                        try:
                            # Remove user from Plex
                            user_email = str(user.email)  # type: ignore
                            success, error_msg = await remove_plex_user(
                                plex_config["token"], user_email
                            )

                            if success:
                                logger.info(
                                    f"Removed expired user {user_email} from Plex"
                                )
                                # Send notification
                                try:
                                    await notification_service.notify_user_removed(
                                        email=user_email, removed_by="Auto-Expiry"
                                    )
                                except Exception:
                                    pass
                                # Delete the user record
                                session.delete(user)
                            else:
                                logger.warning(
                                    f"Failed to remove expired user {user_email} from Plex: {error_msg}"
                                )
                        except Exception as e:
                            logger.error(
                                f"Error removing expired user {user.email}: {e}"
                            )
                else:
                    logger.warning(
                        "Plex config not available, cannot remove expired users"
                    )

            session.commit()

            if expired_users:
                logger.info(f"Processed {len(expired_users)} expired user accounts")

        except Exception as e:
            session.rollback()
            logger.error(f"Error checking expired user accounts: {e}", exc_info=True)
        finally:
            session.close()

    except Exception as e:
        logger.error(f"Error in check_expired_invites: {e}", exc_info=True)
