from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from backend.api.dependencies import get_license_service
from backend.core.schemas import ApiResponse
from backend.licensing.service import LicenseError, LicenseService

router = APIRouter(prefix="/license", tags=["license"])


class ActivateLicenseRequest(BaseModel):
    license_key: str


def _status_payload(service: LicenseService) -> dict:
    status = service.status
    return {
        "state": status.state,
        "tier": status.tier,
        "owner": status.owner,
        "license_id": status.license_id,
        "features": status.features,
        "locked_features": status.locked_features,
        "message": status.message,
        "activation_available": service.activation_available,
    }


@router.get("", response_model=ApiResponse)
def get_license_status(service: LicenseService = Depends(get_license_service)) -> ApiResponse:
    return ApiResponse(data=_status_payload(service))


@router.post("/activate", response_model=ApiResponse)
def activate_license(request: ActivateLicenseRequest, service: LicenseService = Depends(get_license_service)) -> ApiResponse:
    try:
        service.activate(request.license_key)
    except LicenseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ApiResponse(data=_status_payload(service), message=service.status.message)


@router.post("/deactivate", response_model=ApiResponse)
def deactivate_license(service: LicenseService = Depends(get_license_service)) -> ApiResponse:
    service.deactivate()
    return ApiResponse(data=_status_payload(service), message=service.status.message)
