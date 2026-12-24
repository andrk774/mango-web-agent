"""The portable loopback host has no ASGI dependency."""
try:
    from fastapi import HTTPException
except ModuleNotFoundError as exc:
    if exc.name != 'fastapi':
        raise
    class HTTPException(Exception):
        def __init__(self,status_code,detail=''):
            super().__init__(detail)
            self.status_code=status_code
            self.detail=detail
