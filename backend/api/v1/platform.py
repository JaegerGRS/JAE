from __future__ import annotations

import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.api.dependencies import get_config, get_database_session, get_hardware_detector, get_license_service, get_storage_service
from backend.core.paths import get_project_root
from backend.core.schemas import ApiResponse
from backend.licensing.service import LicenseService
from backend.database.models import Conversation, MemoryEntry, Message

router = APIRouter(tags=["platform"])
PROJECT_ROOT = get_project_root()


class PortableStorageRequest(BaseModel):
    drive_path: str


@router.get("/version", response_model=ApiResponse)
async def get_version(config=Depends(get_config)) -> ApiResponse:
    return ApiResponse(
        data={
            "app_name": config.app_name,
            "version": config.version,
            "node_id": config.node_id,
        }
    )


@router.get("/conversations", response_model=ApiResponse)
def list_conversations(db: Session = Depends(get_database_session)) -> ApiResponse:
    rows = (
        db.query(Conversation)
        .filter(Conversation.deleted.is_(False))
        .order_by(Conversation.updated_at.desc())
        .limit(100)
        .all()
    )
    return ApiResponse(
        data={
            "count": len(rows),
            "items": [
                {
                    "id": row.id,
                    "title": row.title,
                    "created_at": row.created_at.isoformat(),
                    "updated_at": row.updated_at.isoformat(),
                }
                for row in rows
            ],
        }
    )


@router.get("/conversations/{conversation_id}", response_model=ApiResponse)
def get_conversation(conversation_id: int, db: Session = Depends(get_database_session)) -> ApiResponse:
    conversation = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.deleted.is_(False))
        .first()
    )
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")

    messages = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    return ApiResponse(
        data={
            "conversation": {
                "id": conversation.id,
                "title": conversation.title,
                "created_at": conversation.created_at.isoformat(),
                "updated_at": conversation.updated_at.isoformat(),
            },
            "messages": [
                {
                    "id": message.id,
                    "role": message.role,
                    "content": message.content,
                    "model_id": message.model_id,
                    "created_at": message.created_at.isoformat(),
                }
                for message in messages
            ],
        }
    )
@router.get("/memory", response_model=ApiResponse)
def memory_summary(db: Session = Depends(get_database_session)) -> ApiResponse:
    total = db.query(func.count(MemoryEntry.id)).scalar() or 0
    active = (
        db.query(func.count(MemoryEntry.id))
        .filter(MemoryEntry.deleted.is_(False))
        .scalar()
        or 0
    )
    return ApiResponse(data={"total": int(total), "active": int(active)})


@router.get("/nodes", response_model=ApiResponse)
async def list_nodes(config=Depends(get_config), detector=Depends(get_hardware_detector)) -> ApiResponse:
    profile = detector.detect()
    return ApiResponse(
        data={
            "nodes": [
                {
                    "id": config.node_id,
                    "hostname": profile.hostname,
                    "status": "ONLINE",
                    "cpu": profile.cpu.model,
                    "ram_gb": profile.total_ram_gb,
                    "gpu_count": len(profile.gpus),
                }
            ]
        }
    )


@router.get("/tools", response_model=ApiResponse)
async def list_tools() -> ApiResponse:
    return ApiResponse(
        data={
            "tools": [
                {
                    "id": "system.info",
                    "name": "System Information",
                    "permissions": ["system.read"],
                    "enabled": True,
                },
                {
                    "id": "file.list",
                    "name": "Approved File Listing",
                    "permissions": ["file.read"],
                    "enabled": True,
                },
                {
                    "id": "time.now",
                    "name": "Date and Time",
                    "permissions": ["system.read"],
                    "enabled": True,
                },
            ]
        }
    )


@router.get("/skills", response_model=ApiResponse)
def list_skills() -> ApiResponse:
    skills_dir = PROJECT_ROOT / "backend" / "skills"
    items = [p.name for p in skills_dir.glob("*") if p.is_file()]
    return ApiResponse(data={"count": len(items), "items": items})


@router.get("/agents", response_model=ApiResponse)
def list_agents() -> ApiResponse:
    agents_dir = PROJECT_ROOT / "backend" / "agents"
    items = [p.name for p in agents_dir.glob("*") if p.is_file()]
    return ApiResponse(data={"count": len(items), "items": items})


@router.get("/files", response_model=ApiResponse)
def list_files(config=Depends(get_config)) -> ApiResponse:
    workspace_dir = (PROJECT_ROOT / config.paths.workspace_dir).resolve()
    workspace_dir.mkdir(parents=True, exist_ok=True)
    entries = [
        {
            "name": p.name,
            "type": "dir" if p.is_dir() else "file",
            "size": p.stat().st_size if p.is_file() else 0,
        }
        for p in sorted(workspace_dir.iterdir(), key=lambda x: x.name.lower())
    ]
    return ApiResponse(data={"root": workspace_dir.as_posix(), "entries": entries})


@router.get("/storage", response_model=ApiResponse)
def storage_status(storage_service=Depends(get_storage_service)) -> ApiResponse:
    return ApiResponse(data=storage_service.get_status())


@router.post("/storage/auto", response_model=ApiResponse)
def use_auto_storage(storage_service=Depends(get_storage_service)) -> ApiResponse:
    return ApiResponse(data=storage_service.use_auto_detect(), message="USB auto-detect will be used on next launch.")


@router.post("/storage/local", response_model=ApiResponse)
def use_local_storage(storage_service=Depends(get_storage_service)) -> ApiResponse:
    return ApiResponse(data=storage_service.move_to_local(), message="Chats copied to the device drive. Restart to finish switching.")


@router.post("/storage/portable", response_model=ApiResponse)
def use_portable_storage(request: PortableStorageRequest, storage_service=Depends(get_storage_service), license_service: LicenseService = Depends(get_license_service)) -> ApiResponse:
    if not license_service.has_feature("portable_storage"):
        raise HTTPException(status_code=402, detail="Portable USB storage is a JAE Pro feature. Activate JAE Pro on the License page to carry your chats on a removable drive.")
    return ApiResponse(
        data=storage_service.move_to_portable(request.drive_path),
        message="Chats copied to portable USB storage. Restart to finish switching.",
    )


@router.get("/supporters", response_model=ApiResponse)
def list_supporters(config=Depends(get_config), license_service: LicenseService = Depends(get_license_service)) -> ApiResponse:
    supporters_path = PROJECT_ROOT / "config" / "supporters.json"
    members: list[dict] = []
    support_url = ""
    source = "Local-only mode"
    description = "Supporter links and remote profile images are disabled while JAE is in local-only mode."
    try:
        import json as _json

        raw = _json.loads(supporters_path.read_text(encoding="utf-8"))
        support_url = str(raw.get("support_url", ""))
        description = str(raw.get("description", description))
        source = str(raw.get("source", source))
        members = list(raw.get("members", []))
    except (OSError, ValueError):
        pass
    if not license_service.has_feature("supporter_badge"):
        members = [
            member
            for member in members
            if isinstance(member, dict) and member.get("tier", "").lower() in {"free", "all"}
        ]
    return ApiResponse(
        data={
            "source": source,
            "support_url": support_url,
            "description": description,
            "members": members,
        }
    )


@router.get("/updates", response_model=ApiResponse)
async def updates_status(config=Depends(get_config)) -> ApiResponse:
    return ApiResponse(
        data={
            "current_version": config.version,
            "channel": "stable",
            "auto_update_policy": "DISABLED_LOCAL_ONLY",
            "auto_update_reference": "Manual native installer updates only",
            "auto_updates": [],
            "update_available": False,
        }
    )


@router.get("/logs", response_model=ApiResponse)
def list_logs(config=Depends(get_config)) -> ApiResponse:
    logs_dir = (PROJECT_ROOT / config.paths.logs_dir).resolve()
    logs_dir.mkdir(parents=True, exist_ok=True)
    logs = [
        {
            "name": p.name,
            "size": p.stat().st_size,
            "modified": p.stat().st_mtime,
        }
        for p in sorted(logs_dir.glob("*.log"), key=lambda x: x.name.lower())
    ]
    return ApiResponse(data={"count": len(logs), "logs": logs})


@router.get("/security", response_model=ApiResponse)
async def security_status(config=Depends(get_config)) -> ApiResponse:
    return ApiResponse(
        data={
            "localhost_only": True,
            "auth_mode": "DISABLED_LOCAL_ONLY",
            "backup_encryption": config.backup.enabled,
            "notes": "Authentication and role policies are scheduled for next milestone.",
        }
    )
