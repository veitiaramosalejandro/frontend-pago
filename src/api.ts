export type CheckoutResponse = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  clientSecret: string | null;
  successUrl: string | null;
};

export type PayPalCheckoutResponse = {
  id: string;
  amount: number;
  currency: string;
  status: string;
  environment: "sandbox" | "live";
  captureId: string | null;
  captureStatus: string | null;
  successUrl: string | null;
};

export type PayPalClientTokenResponse = { clientToken: string };

export async function loadCheckout(token: string): Promise<CheckoutResponse> {
  const response = await fetch(`/api/checkout/${encodeURIComponent(token)}`);
  if (!response.ok) {
    if (response.status >= 500) {
      throw new Error(
        "No se pudo conectar con la API de pagos. Inténtalo de nuevo más tarde.",
      );
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error(
        "El enlace de pago ha caducado o no es válido. Solicita un enlace nuevo.",
      );
    }
    throw new Error(`No se pudo cargar el pago (HTTP ${response.status}).`);
  }
  return (await response.json()) as CheckoutResponse;
}

export async function reloadCheckout(token: string): Promise<CheckoutResponse> {
  return loadCheckout(token);
}

export async function loadPayPalCheckout(
  token: string,
): Promise<PayPalCheckoutResponse> {
  const response = await fetch(
    `/api/paypal/checkout/${encodeURIComponent(token)}`,
  );
  if (!response.ok) {
    if (response.status >= 500) {
      throw new Error(
        "No se pudo conectar con PayPal. Inténtalo de nuevo más tarde.",
      );
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error("El enlace de pago PayPal ha caducado o no es válido.");
    }
    throw new Error(
      `No se pudo cargar el pago PayPal (HTTP ${response.status}).`,
    );
  }
  return (await response.json()) as PayPalCheckoutResponse;
}

export async function loadPayPalClientToken(
  token: string,
): Promise<PayPalClientTokenResponse> {
  const response = await fetch(
    `/api/paypal/checkout/${encodeURIComponent(token)}/client-token`,
  );
  if (!response.ok) {
    if (response.status >= 500) {
      throw new Error(
        "No se pudo inicializar PayPal. Inténtalo de nuevo más tarde.",
      );
    }
    throw new Error(`No se pudo inicializar PayPal (HTTP ${response.status}).`);
  }
  return (await response.json()) as PayPalClientTokenResponse;
}

export async function capturePayPalCheckout(
  token: string,
  idempotencyKey: string,
): Promise<void> {
  const response = await fetch(
    `/api/paypal/checkout/${encodeURIComponent(token)}/capture`,
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
    },
  );
  if (!response.ok) {
    if (response.status === 409) {
      throw new Error("La captura PayPal ya está siendo procesada.");
    }
    if (response.status >= 500) {
      throw new Error(
        "PayPal no está disponible. Inténtalo de nuevo más tarde.",
      );
    }
    throw new Error(
      `No se pudo capturar el pago PayPal (HTTP ${response.status}).`,
    );
  }
}

export async function reloadPayPalCheckout(
  token: string,
): Promise<PayPalCheckoutResponse> {
  return loadPayPalCheckout(token);
}
