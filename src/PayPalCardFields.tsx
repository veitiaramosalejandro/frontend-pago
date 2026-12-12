import { useEffect, useRef, useState } from "react";
import {
  capturePayPalCheckout,
  loadPayPalClientToken,
  reloadPayPalCheckout,
  type PayPalCheckoutResponse,
} from "./api";

type PayPalCardSubmitResult = {
  state: "succeeded" | "canceled" | "failed" | string;
  data?: {
    orderId?: string;
    message?: string;
    liabilityShift?: string;
  };
};

type PayPalCardFieldsSession = {
  createCardFieldsComponent(options: {
    type: "number" | "expiry" | "cvv";
    placeholder?: string;
  }): HTMLElement;
  submit(
    orderId: string,
    options?: { billingAddress?: { postalCode: string } },
  ): Promise<PayPalCardSubmitResult>;
};

type PayPalInstance = {
  findEligibleMethods(): Promise<{ isEligible(method: string): boolean }>;
  createCardFieldsOneTimePaymentSession(): PayPalCardFieldsSession;
};

type PayPalSdk = {
  createInstance(options: {
    clientToken: string;
    components: string[];
    pageType: string;
    locale: string;
  }): Promise<PayPalInstance>;
};

declare global {
  interface Window {
    paypal?: PayPalSdk;
  }
}

const sdkPromises = new Map<string, Promise<void>>();

function sdkUrl(environment: PayPalCheckoutResponse["environment"]): string {
  return environment === "live"
    ? "https://www.paypal.com/web-sdk/v6/core"
    : "https://www.sandbox.paypal.com/web-sdk/v6/core";
}

function loadPayPalSdk(
  environment: PayPalCheckoutResponse["environment"],
): Promise<void> {
  const url = sdkUrl(environment);
  if (window.paypal) return Promise.resolve();
  const existing = sdkPromises.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.async = true;
    script.onload = () =>
      window.paypal
        ? resolve()
        : reject(new Error("PayPal SDK no se pudo inicializar."));
    script.onerror = () =>
      reject(new Error("No se pudo cargar el SDK de PayPal."));
    document.head.appendChild(script);
  });
  sdkPromises.set(url, promise);
  return promise;
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (
    message.includes("ERR_DEV_RECEIVED_CLIENT_ERROR_RESPONSE") ||
    message.includes("401")
  ) {
    return "PayPal rechazó la sesión de pago. Verifica el entorno y las credenciales de PayPal.";
  }
  return message || "PayPal no pudo iniciar el pago con tarjeta.";
}

type Props = {
  checkout: PayPalCheckoutResponse;
  token: string;
  onProcessing(): void;
  onCompleted(checkout: PayPalCheckoutResponse): void;
  onCancelled(): void;
  onError(message: string): void;
};

export function PayPalCardFields({
  checkout,
  token,
  onProcessing,
  onCompleted,
  onCancelled,
  onError,
}: Props) {
  const numberRef = useRef<HTMLDivElement>(null);
  const expiryRef = useRef<HTMLDivElement>(null);
  const cvvRef = useRef<HTMLDivElement>(null);
  const postalCodeRef = useRef<HTMLInputElement>(null);
  const sessionRef = useRef<PayPalCardFieldsSession | null>(null);
  const callbacksRef = useRef({
    onProcessing,
    onCompleted,
    onCancelled,
    onError,
  });
  const [ready, setReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  callbacksRef.current = { onProcessing, onCompleted, onCancelled, onError };

  useEffect(() => {
    let disposed = false;

    async function setup() {
      try {
        const { clientToken } = await loadPayPalClientToken(token);
        await loadPayPalSdk(checkout.environment);
        if (disposed || !window.paypal) return;

        const sdk = await window.paypal.createInstance({
          clientToken,
          components: ["card-fields"],
          pageType: "checkout",
          locale: "es-ES",
        });
        const eligibleMethods = await sdk.findEligibleMethods();
        if (!eligibleMethods.isEligible("advanced_cards")) {
          throw new Error(
            "Los pagos con tarjeta de PayPal no están disponibles.",
          );
        }

        const session = sdk.createCardFieldsOneTimePaymentSession();
        numberRef.current?.appendChild(
          session.createCardFieldsComponent({
            type: "number",
            placeholder: "Número de tarjeta",
          }),
        );
        expiryRef.current?.appendChild(
          session.createCardFieldsComponent({
            type: "expiry",
            placeholder: "MM/AA",
          }),
        );
        cvvRef.current?.appendChild(
          session.createCardFieldsComponent({
            type: "cvv",
            placeholder: "CVV",
          }),
        );
        sessionRef.current = session;
        if (!disposed) setReady(true);
      } catch (error) {
        if (!disposed) callbacksRef.current.onError(errorMessage(error));
      }
    }

    void setup();
    return () => {
      disposed = true;
      sessionRef.current = null;
      setReady(false);
      numberRef.current?.replaceChildren();
      expiryRef.current?.replaceChildren();
      cvvRef.current?.replaceChildren();
    };
  }, [checkout.environment, token]);

  async function submit() {
    if (!sessionRef.current || submitting) return;
    setSubmitting(true);
    callbacksRef.current.onProcessing();
    try {
      const postalCode = postalCodeRef.current?.value.trim();
      const result = await sessionRef.current.submit(
        checkout.id,
        postalCode ? { billingAddress: { postalCode } } : undefined,
      );

      if (result.state === "canceled") {
        callbacksRef.current.onCancelled();
        return;
      }
      if (result.state !== "succeeded") {
        throw new Error(
          result.data?.message || "PayPal no pudo validar la tarjeta.",
        );
      }
      if (result.data?.orderId && result.data.orderId !== checkout.id) {
        throw new Error("La orden PayPal no coincide con el checkout.");
      }

      await capturePayPalCheckout(token, `${checkout.id}-capture`);
      const verified = await reloadPayPalCheckout(token);
      if (
        verified.captureStatus !== "COMPLETED" &&
        verified.status !== "COMPLETED"
      ) {
        throw new Error("PayPal todavía no confirmó la captura.");
      }
      callbacksRef.current.onCompleted(verified);
    } catch (error) {
      callbacksRef.current.onError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="paypal-card-fields">
      <label className="paypal-field-label" htmlFor="paypal-card-number">
        Tarjeta
      </label>
      <div id="paypal-card-number" ref={numberRef} className="paypal-field" />
      <div className="paypal-field-row">
        <div>
          <label className="paypal-field-label" htmlFor="paypal-card-expiry">
            Vencimiento
          </label>
          <div
            id="paypal-card-expiry"
            ref={expiryRef}
            className="paypal-field"
          />
        </div>
        <div>
          <label className="paypal-field-label" htmlFor="paypal-card-cvv">
            CVV
          </label>
          <div id="paypal-card-cvv" ref={cvvRef} className="paypal-field" />
        </div>
      </div>
      <label className="paypal-field-label" htmlFor="paypal-postal-code">
        Código postal <span>(opcional)</span>
      </label>
      <input
        id="paypal-postal-code"
        ref={postalCodeRef}
        className="paypal-field paypal-postal-code"
        autoComplete="postal-code"
        inputMode="numeric"
      />
      <button
        type="button"
        className="paypal-card-submit"
        onClick={() => void submit()}
        disabled={!ready || submitting}
      >
        {submitting ? "Procesando…" : "Pagar con tarjeta"}
      </button>
    </div>
  );
}
