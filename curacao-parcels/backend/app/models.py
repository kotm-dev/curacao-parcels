import uuid
import enum
from datetime import datetime

from sqlalchemy import (
    Column, String, DateTime, ForeignKey, Enum, Text, Boolean
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from geoalchemy2 import Geometry

from .database import Base


def gen_uuid():
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    admin = "admin"
    member = "member"


class ParcelSource(str, enum.Enum):
    government = "government"
    submitted = "submitted"


class VerificationStatus(str, enum.Enum):
    pending = "pending"       # queued for review, NOT visible on shared map
    verified = "verified"     # approved, visible on shared map
    rejected = "rejected"     # rejected, hidden, reason stored


class AcquisitionStatus(str, enum.Enum):
    not_started = "not_started"
    researching = "researching"
    contacted = "contacted"
    negotiating = "negotiating"
    under_contract = "under_contract"
    acquired = "acquired"
    passed = "passed"


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.member, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    parcels_submitted = relationship("Parcel", back_populates="submitted_by")
    notes = relationship("Note", back_populates="author")


class Parcel(Base):
    __tablename__ = "parcels"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    address = Column(String, nullable=False)
    # Manual, indicative size entered by whoever submits the parcel.
    # NOT computed from geometry - always treat as an estimate.
    size_m2_indicative = Column(String, nullable=True)
    zoning = Column(String, nullable=True)

    boundary = Column(Geometry(geometry_type="POLYGON", srid=4326), nullable=True)
    pin_location = Column(Geometry(geometry_type="POINT", srid=4326), nullable=True)

    source = Column(Enum(ParcelSource), nullable=False, default=ParcelSource.submitted)
    verification_status = Column(
        Enum(VerificationStatus), nullable=False, default=VerificationStatus.pending
    )
    rejection_reason = Column(Text, nullable=True)

    acquisition_status = Column(
        Enum(AcquisitionStatus), nullable=False, default=AcquisitionStatus.not_started
    )

    owner_contact_name = Column(String, nullable=True)
    owner_contact_info = Column(String, nullable=True)

    submitted_by_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    submitted_by = relationship("User", back_populates="parcels_submitted")

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    verified_at = Column(DateTime, nullable=True)

    notes = relationship("Note", back_populates="parcel", cascade="all, delete-orphan")
    attachments = relationship("Attachment", back_populates="parcel", cascade="all, delete-orphan")
    activity_log = relationship("ActivityLogEntry", back_populates="parcel", cascade="all, delete-orphan")

    @property
    def visible_on_map(self) -> bool:
        """Derived rule: only verified or government-sourced parcels show
        on the default shared map view."""
        return self.source == ParcelSource.government or self.verification_status == VerificationStatus.verified


class Note(Base):
    __tablename__ = "notes"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    parcel_id = Column(UUID(as_uuid=False), ForeignKey("parcels.id"), nullable=False)
    author_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False)
    body = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    parcel = relationship("Parcel", back_populates="notes")
    author = relationship("User", back_populates="notes")


class Attachment(Base):
    __tablename__ = "attachments"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    parcel_id = Column(UUID(as_uuid=False), ForeignKey("parcels.id"), nullable=False)
    file_name = Column(String, nullable=False)
    file_key = Column(String, nullable=False)  # S3 object key
    content_type = Column(String, nullable=True)
    uploaded_by_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)

    parcel = relationship("Parcel", back_populates="attachments")


class ActivityLogEntry(Base):
    __tablename__ = "activity_log"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    parcel_id = Column(UUID(as_uuid=False), ForeignKey("parcels.id"), nullable=False)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=True)
    action = Column(String, nullable=False)  # e.g. "status_changed", "verified", "rejected", "note_added"
    detail = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    parcel = relationship("Parcel", back_populates="activity_log")
