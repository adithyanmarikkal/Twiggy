from typing import Any
from pydantic import BaseModel


class ToolSuccess(BaseModel):
    success: bool = True
    data: Any


class ToolError(BaseModel):
    success: bool = False
    error: str
    message: str
    status_code: int | None = None