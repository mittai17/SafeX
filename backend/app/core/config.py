
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "CyberGuard SaaS"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "changethis_secret_key_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    
    # Database - SQLite for MVP development
    DATABASE_URL: str = "sqlite+aiosqlite:///./cyberguard.db"

    class Config:
        env_file = ".env"

settings = Settings()
