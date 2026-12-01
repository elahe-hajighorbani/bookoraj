
import redis

from app.config import settings


# ایجاد اتصال به Redis
redis_client = redis.Redis(
    host=settings.REDIS_HOST,
    port=settings.REDIS_PORT,
    decode_responses=True,
)


# بررسی اتصال Redis
def check_redis():
    return redis_client.ping()
