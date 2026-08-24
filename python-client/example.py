import asyncio

from aba_client import AbaPayClient


async def main():
    client = AbaPayClient(api_key="USE_THE_SAME_API_KEY_AS_LOCAL_CONFIG")
    invoice = await client.create_invoice("telegram-user-123", 1.00)
    print("Payment ID:", invoice.payment_id)
    print("Payable amount:", invoice.payable_amount)
    print("QR payload:", invoice.qr_payload)


asyncio.run(main())
