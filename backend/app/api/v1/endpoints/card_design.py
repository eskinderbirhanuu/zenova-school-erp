from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.permissions import Permission, has_permission, require_permission
from app.database import get_db
from app.models.user import User
from app.schemas.card_design import CardDesignCreate, CardDesignResponse
from app.services import card_design_service

router = APIRouter(tags=["card-design"])


@router.get("/card-design/{school_id}", response_model=CardDesignResponse)
def get_card_design(
    school_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Same access rule as the PUT: school staff read their own school's design;
    # corporate platform admins (school_id NULL) manage designs via the
    # corporate NAV and carry CARD_PRINT permissions.
    can_manage = current_user.is_superuser or has_permission(current_user, Permission.SETTINGS_MANAGE) \
        or has_permission(current_user, Permission.CARD_PRINT)
    if not can_manage:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="You do not have permission to view card designs")
    if not current_user.is_superuser and current_user.school_id \
            and str(current_user.school_id) != str(school_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only access card designs for your own school")
    design = card_design_service.get_design(db, school_id)
    if not design:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No card design found for this school")
    return design


@router.put("/card-design/{school_id}", response_model=CardDesignResponse)
def save_card_design(
    school_id: str,
    data: CardDesignCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # School staff need SETTINGS_MANAGE; corporate platform admins manage card
    # branding for their tenant school(s) via the corporate NAV (Card Designer)
    # and carry CARD_PRINT permissions instead.
    if not (current_user.is_superuser or has_permission(current_user, Permission.SETTINGS_MANAGE)
            or has_permission(current_user, Permission.CARD_PRINT)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="You do not have permission to modify card designs")
    if not current_user.is_superuser and current_user.school_id \
            and str(current_user.school_id) != str(school_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only modify card designs for your own school")
    return card_design_service.save_design(db, school_id, data.logo_url, data.design_json)
