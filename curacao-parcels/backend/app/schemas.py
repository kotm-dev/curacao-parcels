from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, ConfigDict

from .models import UserRole, ParcelSource, VerificationStatus, AcquisitionStatus


# ---------- Auth / Users ----------

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    email: EmailStr
    full_name: str
    role: UserRole


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---------- Geometry ----------

class LngLat(BaseModel):
    lng: float
    lat: float


# ---------- Parcels ----------

class ParcelCreate(BaseModel):
    address: str
    size_m2_indicative: Optional[str] = None
    zoning: Optional[str] = None
    boundary: Optional[List[LngLat]] = None  # polygon ring, first point = last point
    pin: Optional[LngLat] = None
    owner_contact_name: Optional[str] = None
    owner_contact_info: Optional[str] = None


class ParcelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    address: str
    size_m2_indicative: Optional[str]
    zoning: Optional[str]
    source: ParcelSource
    verification_status: VerificationStatus
    rejection_reason: Optional[str]
    acquisition_status: AcquisitionStatus
    owner_contact_name: Optional[str]
    owner_contact_info: Optional[str]
    created_at: datetime
    visible_on_map: bool


class ParcelGeoJSON(BaseModel):
    """Shape returned for map rendering - GeoJSON Feature per parcel."""
    type: str = "Feature"
    id: str
    geometry: dict
    properties: dict


class VerifyDecision(BaseModel):
    approve: bool
    rejection_reason: Optional[str] = None  # required if approve=False


class AcquisitionStatusUpdate(BaseModel):
    status: AcquisitionStatus


class NoteCreate(BaseModel):
    body: str


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    body: str
    author_id: str
    created_at: datetime


class AttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    file_name: str
    content_type: Optional[str]
    uploaded_at: datetime
