
import { apiFetch } from "./api";

export type PaymentTransaction = {
  id: number;
  amount: number;
  quantity: number;
  currency: string;
  purpose: string;
  status: "pending" | "succeeded" | "failed";
  reference: string;
  created_at: string;
};

export type ListingSlots = {
  free_limit: number;
  max_paid_slots: number;
  max_active_listings: number;
  slot_price: number;
  active_listings: number;
  available_paid_slots: number;
  used_paid_slots: number;
  total_purchased_slots: number;
  pending_paid_slots: number;
  remaining_purchases: number;
  can_create_free: boolean;
  can_create_paid: boolean;
  pending_payment: PaymentTransaction | null;
  sandbox_enabled: boolean;
};

export function getListingSlots() {
  return apiFetch<ListingSlots>("/payments/listing-slots");
}

export function createListingSlotPayment(
  quantity: number,
  idempotencyKey: string
) {
  return apiFetch<PaymentTransaction>("/payments/listing-slot", {
    method: "POST",
    body: JSON.stringify({
      quantity,
      idempotency_key: idempotencyKey,
    }),
  });
}

export function simulatePaymentSuccess(transactionId: number) {
  return apiFetch<{
    payment: PaymentTransaction;
    slot_created: boolean;
    slots_created: number;
    message: string;
  }>(`/payments/${transactionId}/sandbox/success`, {
    method: "POST",
  });
}

export function simulatePaymentFailure(transactionId: number) {
  return apiFetch<{
    payment: PaymentTransaction;
    slot_created: boolean;
    slots_created: number;
    message: string;
  }>(`/payments/${transactionId}/sandbox/failure`, {
    method: "POST",
  });
}
