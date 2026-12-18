from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from backend.api.dependencies import get_config, get_download_manager, get_manifest_loader, get_provider
from backend.core.schemas import ApiResponse

router = APIRouter(prefix="/models", tags=["model-downloads"])


class DownloadRequest(BaseModel):
    model_id: str


@router.get("/status", response_model=ApiResponse)
async def list_model_status(
    download_manager=Depends(get_download_manager),
    manifest_loader=Depends(get_manifest_loader),
    provider=Depends(get_provider),
) -> ApiResponse:
    status_by_id = {item["id"]: item for item in download_manager.list_model_status()}
    try:
        runtime_models = set(await provider.list_models())
    except Exception:
        runtime_models = set()

    for model in manifest_loader.load().models:
        runtime_model_id = model.runtime_model_id
        if model.download_url.startswith("ollama://"):
            row = status_by_id.setdefault(model.id, {"id": model.id, "name": model.name, "exists": False, "size": 0, "checksum_ok": None})
            row["managed_by_ollama"] = True
            row["exists"] = bool(runtime_model_id and runtime_model_id in runtime_models)
        elif runtime_model_id and runtime_model_id in runtime_models:
            status_by_id.setdefault(model.id, {"id": model.id})["exists"] = True

    return ApiResponse(
        data={
            "models": list(status_by_id.values()),
            "storage": download_manager.get_storage_status(),
            "jobs": download_manager.list_jobs(),
        }
    )


@router.get("/downloads", response_model=ApiResponse)
def list_download_jobs(download_manager=Depends(get_download_manager)) -> ApiResponse:
    return ApiResponse(data={"jobs": download_manager.list_jobs()})


@router.post("/download", response_model=ApiResponse)
async def start_download(request: DownloadRequest, download_manager=Depends(get_download_manager), config=Depends(get_config)) -> ApiResponse:
    if not config.network.allow_model_downloads:
        raise HTTPException(status_code=403, detail="Model downloads are disabled by this installation's privacy policy.")
    model = next((item for item in download_manager.manifest.models if item.id == request.model_id), None)
    if model is None:
        raise HTTPException(status_code=404, detail=f"Model not found in manifest: {request.model_id}")
    if model.download_url.startswith("ollama://"):
        raise HTTPException(status_code=400, detail="This model is managed by Ollama. Install it with Ollama, then refresh model status.")
    try:
        job = download_manager.start_download(request.model_id)
        return ApiResponse(data={"job": job.__dict__})
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/download/{job_id}", response_model=ApiResponse)
def get_download_job(job_id: str, download_manager=Depends(get_download_manager)) -> ApiResponse:
    try:
        job = download_manager.get_job(job_id)
        return ApiResponse(data={"job": job.__dict__})
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/download/{job_id}/cancel", response_model=ApiResponse)
async def cancel_download_job(job_id: str, download_manager=Depends(get_download_manager)) -> ApiResponse:
    try:
        job = download_manager.cancel_job(job_id)
        return ApiResponse(data={"job": job.__dict__})
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.delete("/{model_id}", response_model=ApiResponse)
async def delete_model(model_id: str, download_manager=Depends(get_download_manager)) -> ApiResponse:
    try:
        result = download_manager.delete_model(model_id)
        return ApiResponse(data=result)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
