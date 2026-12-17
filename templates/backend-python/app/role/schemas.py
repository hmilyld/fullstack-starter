from pydantic import BaseModel, Field


class RoleCreate(BaseModel):
    name: str = Field(min_length=1)
    description: str = ""
    permissions: list[str] = []


class RoleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    description: str | None = None
    permissions: list[str] | None = None


class RoleOut(BaseModel):
    id: str
    name: str
    description: str
    permissions: list[str]
    isPreset: bool

    model_config = {"from_attributes": True}
