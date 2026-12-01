export type PaymentIntentResponse = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  clientSecret: string | null;
};

export async function createPaymentIntent(amount: number, currency: string) {
  const response = await fetch('/api/payments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': `web-${crypto.randomUUID()}`,
    },
    body: JSON.stringify({ amount, currency }),
  });

  if (!response.ok) throw new Error('No se pudo preparar el pago.');
  return (await response.json()) as PaymentIntentResponse;
}
