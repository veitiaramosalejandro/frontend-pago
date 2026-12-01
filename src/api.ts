export type CheckoutResponse = { id: string; amount: number; currency: string; status: string; clientSecret: string | null; successUrl: string | null };

export async function loadCheckout(token: string): Promise<CheckoutResponse> {
  const response = await fetch(`/api/checkout/${encodeURIComponent(token)}`);
  if (!response.ok) {
    if (response.status >= 500) {
      throw new Error('No se pudo conectar con la API de pagos. Inténtalo de nuevo más tarde.');
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error('El enlace de pago ha caducado o no es válido. Solicita un enlace nuevo.');
    }
    throw new Error(`No se pudo cargar el pago (HTTP ${response.status}).`);
  }
  return (await response.json()) as CheckoutResponse;
}

export async function reloadCheckout(token: string): Promise<CheckoutResponse> {
  return loadCheckout(token);
}
