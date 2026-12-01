export type CheckoutResponse = { id: string; amount: number; currency: string; status: string; clientSecret: string | null; successUrl: string | null };

export async function loadCheckout(token: string): Promise<CheckoutResponse> {
  const response = await fetch(`/api/checkout/${encodeURIComponent(token)}`);
  if (!response.ok) throw new Error('El enlace de pago ha caducado o no es válido.');
  return (await response.json()) as CheckoutResponse;
}

export async function reloadCheckout(token: string): Promise<CheckoutResponse> {
  return loadCheckout(token);
}
