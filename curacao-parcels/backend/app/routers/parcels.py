import json
import os
import uuid
from typing import Optional, List

import boto3
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session
from geoalchemy2.shape import to_shape
from geoalchemy2.elements import WKTElement
from shapely.geometry import mapping

from .. import models, schemas, auth
from ..database import get_db

router = APIRouter(prefix="/parcels", tags=["parcels"])

s3 = boto3.client(
    "s3",
    endpoint_url=os.getenv("S3_ENDPOINT_URL"),
    aws_access_key_id=os.getenv("S3_ACCESS_KEY"),
    aws_secret_access_key=os.getenv("S3_SECRET_KEY"),
    region_name=os.getenv("S3_REGION", "auto"),
)
S3_BUCKET = os.getenv("S3_BUCKET", "curacao-parcels-documents")


def _log(db: Session, parcel_id: str, user_id: Optional[str], action: str, detail: str = ""):
    entry = models.ActivityLogEntry(parcel_id=parcel_id, user_id=user_id, action=action, detail=detail)
    db.add(entry)


def _ring_to_wkt(points: List[schemas.LngLat]) -> str:
    coords = ", ".join(f"{p.lng} {p.lat}" for p in points)
    # Ensure closed ring
    if points[0] != points[-1]:
        coords += f", {points[0].lng} {points[0].lat}"
    return f"POLYGON(({coords}))"


# ---------- Create (submission -> goes to pending review, NOT visible) ----------

@router.post("", response_model=schemas.ParcelOut)
def create_parcel(
    payload: schemas.ParcelCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    boundary_wkt = WKTElement(_ring_to_wkt(payload.boundary), srid=4326) if payload.boundary else None
    pin_wkt = (
        WKTElement(f"POINT({payload.pin.lng} {payload.pin.lat})", srid=4326)
        if payload.pin
        else None
    )

    parcel = models.Parcel(
        address=payload.address,
        size_m2_indicative=payload.size_m2_indicative,  # manual, indicative only - never computed
        zoning=payload.zoning,
        boundary=boundary_wkt,
        pin_location=pin_wkt,
        owner_contact_name=payload.owner_contact_name,
        owner_contact_info=payload.owner_contact_info,
        source=models.ParcelSource.submitted,
        verification_status=models.VerificationStatus.pending,  # queued, hidden from shared map
        submitted_by_id=current_user.id,
    )
    db.add(parcel)
    db.commit()
    db.refresh(parcel)

    _log(db, parcel.id, current_user.id, "submitted", "Parcel submitted for review")
    db.commit()
    return parcel


# ---------- Map data (GeoJSON) - only visible_on_map parcels by default ----------

@router.get("/map")
def get_map_geojson(
    include_pending: bool = Query(False, description="Admins only: include pending parcels"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    query = db.query(models.Parcel)
    parcels = query.all()

    features = []
    for p in parcels:
        is_visible = p.visible_on_map
        if not is_visible and not (include_pending and current_user.role == models.UserRole.admin):
            continue

        geom = p.boundary or p.pin_location
        if geom is None:
            continue
        shape = to_shape(geom)

        features.append({
            "type": "Feature",
            "id": p.id,
            "geometry": mapping(shape),
            "properties": {
                "address": p.address,
                "source": p.source.value,
                "verification_status": p.verification_status.value,
                "acquisition_status": p.acquisition_status.value,
            },
        })

    return {"type": "FeatureCollection", "features": features}


# ---------- List / search / filter (table view) ----------

@router.get("", response_model=List[schemas.ParcelOut])
def list_parcels(
    q: Optional[str] = Query(None, description="Search address or owner name"),
    source: Optional[models.ParcelSource] = None,
    verification_status: Optional[models.VerificationStatus] = None,
    acquisition_status: Optional[models.AcquisitionStatus] = None,
    zoning: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    query = db.query(models.Parcel)

    if q:
        like = f"%{q}%"
        query = query.filter(
            (models.Parcel.address.ilike(like)) | (models.Parcel.owner_contact_name.ilike(like))
        )
    if source:
        query = query.filter(models.Parcel.source == source)
    if verification_status:
        query = query.filter(models.Parcel.verification_status == verification_status)
    if acquisition_status:
        query = query.filter(models.Parcel.acquisition_status == acquisition_status)
    if zoning:
        query = query.filter(models.Parcel.zoning == zoning)

    return query.order_by(models.Parcel.created_at.desc()).all()


# ---------- Admin review queue ----------

@router.get("/pending", response_model=List[schemas.ParcelOut])
def list_pending(
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.require_admin),
):
    return (
        db.query(models.Parcel)
        .filter(models.Parcel.verification_status == models.VerificationStatus.pending)
        .order_by(models.Parcel.created_at.asc())
        .all()
    )


@router.post("/{parcel_id}/verify", response_model=schemas.ParcelOut)
def verify_parcel(
    parcel_id: str,
    decision: schemas.VerifyDecision,
    db: Session = Depends(get_db),
    admin: models.User = Depends(auth.require_admin),
):
    parcel = db.query(models.Parcel).filter(models.Parcel.id == parcel_id).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")

    if decision.approve:
        parcel.verification_status = models.VerificationStatus.verified
        parcel.rejection_reason = None
        _log(db, parcel.id, admin.id, "verified", "Approved by admin")
    else:
        if not decision.rejection_reason:
            raise HTTPException(status_code=400, detail="rejection_reason is required when rejecting")
        parcel.verification_status = models.VerificationStatus.rejected
        parcel.rejection_reason = decision.rejection_reason
        _log(db, parcel.id, admin.id, "rejected", decision.rejection_reason)

    db.commit()
    db.refresh(parcel)
    return parcel


# ---------- Detail ----------

@router.get("/{parcel_id}", response_model=schemas.ParcelOut)
def get_parcel(
    parcel_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    parcel = db.query(models.Parcel).filter(models.Parcel.id == parcel_id).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")
    return parcel


@router.patch("/{parcel_id}/acquisition-status", response_model=schemas.ParcelOut)
def update_acquisition_status(
    parcel_id: str,
    payload: schemas.AcquisitionStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    parcel = db.query(models.Parcel).filter(models.Parcel.id == parcel_id).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")

    old = parcel.acquisition_status.value
    parcel.acquisition_status = payload.status
    _log(db, parcel.id, current_user.id, "status_changed", f"{old} -> {payload.status.value}")
    db.commit()
    db.refresh(parcel)
    return parcel


# ---------- Notes ----------

@router.post("/{parcel_id}/notes", response_model=schemas.NoteOut)
def add_note(
    parcel_id: str,
    payload: schemas.NoteCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    parcel = db.query(models.Parcel).filter(models.Parcel.id == parcel_id).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")

    note = models.Note(parcel_id=parcel_id, author_id=current_user.id, body=payload.body)
    db.add(note)
    _log(db, parcel_id, current_user.id, "note_added")
    db.commit()
    db.refresh(note)
    return note


@router.get("/{parcel_id}/notes", response_model=List[schemas.NoteOut])
def list_notes(parcel_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return db.query(models.Note).filter(models.Note.parcel_id == parcel_id).order_by(models.Note.created_at.desc()).all()


# ---------- Attachments (documents: deed, survey, listing agreement) ----------

@router.post("/{parcel_id}/attachments", response_model=schemas.AttachmentOut)
def upload_attachment(
    parcel_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    parcel = db.query(models.Parcel).filter(models.Parcel.id == parcel_id).first()
    if not parcel:
        raise HTTPException(status_code=404, detail="Parcel not found")

    key = f"parcels/{parcel_id}/{uuid.uuid4()}-{file.filename}"
    s3.upload_fileobj(file.file, S3_BUCKET, key, ExtraArgs={"ContentType": file.content_type or "application/octet-stream"})

    attachment = models.Attachment(
        parcel_id=parcel_id,
        file_name=file.filename,
        file_key=key,
        content_type=file.content_type,
        uploaded_by_id=current_user.id,
    )
    db.add(attachment)
    _log(db, parcel_id, current_user.id, "document_uploaded", file.filename)
    db.commit()
    db.refresh(attachment)
    return attachment


@router.get("/{parcel_id}/attachments", response_model=List[schemas.AttachmentOut])
def list_attachments(parcel_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return db.query(models.Attachment).filter(models.Attachment.parcel_id == parcel_id).all()


@router.get("/{parcel_id}/attachments/{attachment_id}/url")
def get_attachment_url(
    parcel_id: str,
    attachment_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    attachment = db.query(models.Attachment).filter(models.Attachment.id == attachment_id).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")

    url = s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": S3_BUCKET, "Key": attachment.file_key},
        ExpiresIn=3600,
    )
    return {"url": url}
