
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "CyberGuard SaaS"
    API_V1_STR: str = "/api/v1"
    ENV: str = "development"  # development | staging | production
    SECRET_KEY: str = "changethis_secret_key_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    LOG_LEVEL: str = "INFO"
    
    # Database - SQLite for MVP development
    DATABASE_URL: str = "sqlite+aiosqlite:///./cyberguard.db"
    DATABASE_ECHO: bool = False
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10

    # Security / CORS
    CORS_ORIGINS: str = "*"  # comma-separated list
    REQUIRE_AUTH: bool = False
    AGENT_TOKEN: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
