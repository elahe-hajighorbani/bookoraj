
"""E2E tests for Bookoraj exchange and donation flows."""

import json
import os
import sys
import time
import urllib.error
import urllib.request


BASE = os.environ.get("BOOKORAJ_API", "http://localhost:8100")


def call(method, path, body=None, token=None):
    req = urllib.request.Request(
        BASE + path,
        method=method,
        headers={"Content-Type": "application/json"},
    )

    if token:
        req.add_header("Authorization", f"Bearer {token}")

    data = (
        json.dumps(body, ensure_ascii=False).encode("utf-8")
        if body is not None
        else None
    )

    try:
        with urllib.request.urlopen(req, data) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None

    except urllib.error.HTTPError as error:
        try:
            raw = error.read()
            return error.code, json.loads(raw) if raw else None
        except Exception:
            return error.code, None


def expect_status(actual, expected, response, step):
    if actual not in expected:
        raise AssertionError(
            f"{step} failed: HTTP {actual}, expected {expected}. "
            f"Response: {response}"
        )


def create_test_listing(token, listing_type, unique_id):
    title = (
        f"کتاب آزمایشی تبادل {unique_id}"
        if listing_type == "exchange"
        else f"کتاب آزمایشی اهدا {unique_id}"
    )

    payload = {
        "title": title,
        "author": "نویسنده آزمایشی",
        "isbn": unique_id,
        "publisher": "ناشر آزمایشی",
        "publication_year": 2026,
        "description": "آگهی آزمایشی E2E بوکوراژ",
        "listing_type": listing_type,
        "condition": "good",
    }

    status, listing = call(
        "POST",
        "/listings/",
        payload,
        token,
    )

    expect_status(status, [201], listing, f"Create {listing_type} listing")

    print(f"{listing_type} listing created: {listing['id']}")
    return listing


def create_request(listing_id, token, message):
    status, request = call(
        "POST",
        "/requests/",
        {
            "listing_id": listing_id,
            "message": message,
        },
        token,
    )

    expect_status(status, [200, 201], request, "Create request")

    print(
        f"Request created: {request['id']} "
        f"| status: {request['status']}"
    )

    return request


def approve_request(request_id, owner_token, listing_id):
    status, response = call(
        "PATCH",
        f"/requests/{request_id}/status",
        {"status": "approved"},
        owner_token,
    )

    expect_status(status, [200], response, "Approve request")

    status, listing = call(
        "GET",
        f"/listings/{listing_id}",
    )

    expect_status(status, [200], listing, "Get listing")

    assert listing["status"] == "reserved", listing

    print("Request approved; listing reserved ✓")


def complete_request(request_id, owner_token, requester_token):
    # مالک تأیید تحویل را ثبت می‌کند.
    status, owner_result = call(
        "PATCH",
        f"/requests/{request_id}/confirm-completion",
        None,
        owner_token,
    )

    expect_status(
        status,
        [200],
        owner_result,
        "Owner completion confirmation",
    )

    # درخواست‌کننده دریافت کتاب را تأیید می‌کند.
    status, requester_result = call(
        "PATCH",
        f"/requests/{request_id}/confirm-completion",
        None,
        requester_token,
    )

    expect_status(
        status,
        [200],
        requester_result,
        "Requester completion confirmation",
    )

    assert requester_result["status"] == "completed", requester_result
    assert requester_result["listing_status"] == "completed", requester_result

    print(
        "Request completed ✓ | listing:",
        requester_result["listing_status"],
    )

    return requester_result


def run_disabled_mode():
    print("== DISABLED TEST LOGIN MODE ==")

    status, body = call(
        "GET",
        "/auth/test-login/status",
    )

    assert status == 200 and body == {"enabled": False}, (status, body)

    status, body = call(
        "POST",
        "/auth/test-login",
        {"phone_number": "09123456789"},
    )

    assert status == 403, (status, body)

    status, body = call(
        "POST",
        "/dev/seed",
    )

    assert status == 403, (status, body)

    status, body = call(
        "GET",
        "/dev/demo-accounts",
    )

    assert status == 403, (status, body)

    print("\n=== DISABLED MODE: ALL PASSED ===")


def run_enabled_mode():
    print("== ENABLED TEST LOGIN MODE ==")

    # 1. بررسی وضعیت ورود آزمایشی
    status, body = call(
        "GET",
        "/auth/test-login/status",
    )

    assert status == 200 and body == {"enabled": True}, (status, body)

    print("Test login enabled ✓")

    # 2. Seed اولیه و بررسی idempotency
    status, seed1 = call("POST", "/dev/seed")
    expect_status(status, [200], seed1, "First seed")

    status, seed2 = call("POST", "/dev/seed")
    expect_status(status, [200], seed2, "Second seed")

    assert seed2["listings_created"] == 0, seed2

    print("Seed idempotency passed ✓")

    # 3. ورود دو کاربر تستی
    status, user_a = call(
        "POST",
        "/auth/test-login",
        {"phone_number": "09120000001"},
    )

    expect_status(status, [200], user_a, "Login user A")

    status, user_b = call(
        "POST",
        "/auth/test-login",
        {"phone_number": "09120000002"},
    )

    expect_status(status, [200], user_b, "Login user B")

    token_a = user_a["access_token"]
    token_b = user_b["access_token"]

    print(
        "User A:",
        user_a["user"]["full_name"],
        "| User B:",
        user_b["user"]["full_name"],
    )

    # شناسه یکتا برای هر اجرای تست
    unique_id = str(time.time_ns())[-13:]

    # 4. فلو کامل تبادل
    print("\n--- EXCHANGE FLOW ---")

    exchange_listing = create_test_listing(
        token_a,
        "exchange",
        unique_id,
    )

    exchange_request = create_request(
        exchange_listing["id"],
        token_b,
        "برای تبادل آماده‌ام!",
    )

    exchange_id = exchange_request["id"]

    approve_request(
        exchange_id,
        token_a,
        exchange_listing["id"],
    )

    complete_request(
        exchange_id,
        token_a,
        token_b,
    )

    # 5. فلو کامل اهدا
    print("\n--- DONATION FLOW ---")

    donation_id = str(time.time_ns())[-13:]

    donation_listing = create_test_listing(
        token_a,
        "donation",
        donation_id,
    )

    donation_request = create_request(
        donation_listing["id"],
        token_b,
        "می‌خواهم این کتاب را دریافت کنم.",
    )

    donation_request_id = donation_request["id"]

    approve_request(
        donation_request_id,
        token_a,
        donation_listing["id"],
    )

    complete_request(
        donation_request_id,
        token_a,
        token_b,
    )

    # 6. بررسی درخواست‌های ارسالی و دریافتی
    print("\n--- FINAL VERIFICATION ---")

    status, sent = call(
        "GET",
        "/requests/sent",
        token=token_b,
    )

    expect_status(status, [200], sent, "Get sent requests")

    status, received = call(
        "GET",
        "/requests/received",
        token=token_a,
    )

    expect_status(status, [200], received, "Get received requests")

    sent_by_id = {
        request["id"]: request
        for request in sent
    }

    assert sent_by_id[exchange_id]["status"] == "completed"
    assert sent_by_id[donation_request_id]["status"] == "completed"

    received_by_id = {
        request["id"]: request
        for request in received
    }

    assert received_by_id[exchange_id]["status"] == "completed"
    assert received_by_id[donation_request_id]["status"] == "completed"

    print("Exchange request verified ✓")
    print("Donation request verified ✓")

    print("\n================================")
    print("E2E TEST: ALL PASSED ✓")
    print("Exchange flow: PASSED")
    print("Donation flow: PASSED")
    print("================================")


if __name__ == "__main__":
    try:
        status, response = call(
            "GET",
            "/auth/test-login/status",
        )

        if status != 200:
            sys.exit(
                f"Unexpected response: HTTP {status} | {response}"
            )

        if response.get("enabled"):
            run_enabled_mode()
        else:
            run_disabled_mode()

    except urllib.error.URLError as error:
        sys.exit(f"Backend is unavailable at {BASE}: {error}")

    except Exception as error:
        sys.exit(f"\nE2E TEST FAILED: {error}")
