from pydantic import BaseModel, Field


class PermissionCreate(BaseModel):
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    type: str = Field(min_length=1)  # "menu" or "operation"
    parent: str | None = None


class PermissionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    parent: str | None = None


class PermissionOut(BaseModel):
    code: str
    name: str
    type: str
    parent: str | None = None

    model_config = {"from_attributes": True}


class PermissionSyncResult(BaseModel):
    added: list[str]
    updated: list[str]
    granted: list[str]
