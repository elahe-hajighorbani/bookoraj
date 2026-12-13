
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL


# مسیر اصلی پروژه Bookoraj
BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):

    # PostgreSQL configuration
    POSTGRES_DB: str
    POSTGRES_USER: str
    POSTGRES_PASSWORD: str
    POSTGRES_HOST: str = "localhost"
    POSTGRES_PORT: int = 5433
    APP_ENV: str = "development"
    ENABLE_TEST_LOGIN: bool = False
    # Redis configuration
    REDIS_HOST: str = "localhost"
    REDIS_PORT: int = 6380

    # JWT configuration
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    OTP_EXPIRE_MINUTES: int = 5

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def DATABASE_URL(self):
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.POSTGRES_USER,
            password=self.POSTGRES_PASSWORD,
            host=self.POSTGRES_HOST,
            port=self.POSTGRES_PORT,
            database=self.POSTGRES_DB,
        )

    @property
    def test_login_enabled(self) -> bool:
        return self.ENABLE_TEST_LOGIN and self.APP_ENV.lower() != "production"

settings = Settings()
