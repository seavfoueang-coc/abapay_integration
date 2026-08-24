"""Reusable async Python client for the local ABA Pay service."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx


class AbaPayError(Exception):
    pass


@dataclass(frozen=True)
class AbaInvoice:
    payment_id: str
    qr_payload: str
    requested_amount: float
    payable_amount: float
    expires_at: str


class AbaPayClient:
    def __init__(
        self,
        base_url: str = "http://127.0.0.1:3000",
        api_key: str = "",
        timeout: float = 20.0,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    async def _request(self, method: str, path: str, **kwargs) -> dict[str, Any]:
        headers = {**kwargs.pop("headers", {}), "x-api-key": self.api_key}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.request(
                    method, self.base_url + path, headers=headers, **kwargs
                )
                payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise AbaPayError(f"ABA Pay service unavailable: {exc}") from exc
        if response.status_code >= 400:
            raise AbaPayError(str(payload.get("error") or f"HTTP {response.status_code}"))
        return payload

    async def health(self) -> bool:
        # Health is intentionally public on localhost.
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.get(self.base_url + "/health")
            return response.status_code == 200
        except httpx.HTTPError:
            return False

    async def create_invoice(self, user_reference: str, amount: float) -> AbaInvoice:
        user = await self._request("POST", "/users", json={"name": user_reference})
        result = await self._request(
            "POST", f"/users/{user['id']}/topups", json={"amount": amount}
        )
        if result.get("status") == "waiting":
            raise AbaPayError(result.get("message") or "Payment slots are busy")
        return AbaInvoice(
            payment_id=str(result["id"]),
            qr_payload=str(result["qrCode"]),
            requested_amount=float(result.get("requestedAmount", amount)),
            payable_amount=float(result["amount"]),
            expires_at=str(result.get("expiresAt", "")),
        )

    async def payment_status(self, payment_id: str) -> str:
        result = await self._request("GET", f"/payments/{payment_id}/status")
        return str(result.get("status", "pending")).lower()
