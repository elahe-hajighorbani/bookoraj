
import secrets

from app.cache import redis_client
from app.config import settings


MAX_OTP_ATTEMPTS = 5
OTP_RESEND_INTERVAL = 60


def generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def save_otp(phone_number: str, otp: str) -> bool:
    redis_key = f"otp:{phone_number}"
    attempts_key = f"otp_attempts:{phone_number}"
    cooldown_key = f"otp_cooldown:{phone_number}"

    # Prevent repeated OTP requests
    if not redis_client.set(
        cooldown_key, "1", ex=OTP_RESEND_INTERVAL, nx=True
    ):
        return False

    redis_client.setex(
        redis_key,
        settings.OTP_EXPIRE_MINUTES * 60,
        otp,
    )

    redis_client.delete(attempts_key)

    return True


def verify_otp(phone_number: str, submitted_otp: str) -> bool:
    redis_key = f"otp:{phone_number}"
    attempts_key = f"otp_attempts:{phone_number}"

    stored_otp = redis_client.get(redis_key)

    if stored_otp is None:
        return False

    attempts = int(redis_client.get(attempts_key) or 0)

    if attempts >= MAX_OTP_ATTEMPTS:
        redis_client.delete(redis_key, attempts_key)
        return False

    if not secrets.compare_digest(stored_otp, submitted_otp):
        attempts = redis_client.incr(attempts_key)

        if attempts == 1:
            redis_client.expire(
                attempts_key,
                settings.OTP_EXPIRE_MINUTES * 60,
            )

        if attempts >= MAX_OTP_ATTEMPTS:
            redis_client.delete(redis_key, attempts_key)

        return False

    redis_client.delete(redis_key, attempts_key)
    return True
