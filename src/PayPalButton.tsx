import { useEffect, useRef } from "react";
import {
  capturePayPalCheckout,
  reloadPayPalCheckout,
  type PayPalCheckoutResponse,
} from "./api";

type PayPalApprovalData = { orderId?: string };

type PayPalSession = {
  start(
    options: { presentationMode: "auto" },
    order: Promise<{ orderId: string }>,
  ): Promise<void>;
};

type PayPalInstance = {
  findEligibleMethods(): Promise<{ isEligible(method: string): boolean }>;
  createPayPalOneTimePaymentSession(options: {
    onApprove(data: PayPalApprovalData): Promise<void>;
    onCancel(): void;
    onError(error: unknown): void;
  }): PayPalSession;
};

type PayPalSdk = {
  createInstance(options: {
    clientId: string;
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
  return error instanceof Error
    ? error.message
    : "PayPal no pudo iniciar el pago.";
}

type Props = {
  checkout: PayPalCheckoutResponse;
  token: string;
  onProcessing(): void;
  onCompleted(checkout: PayPalCheckoutResponse): void;
  onCancelled(): void;
  onError(message: string): void;
};

export function PayPalButton({
  checkout,
  token,
  onProcessing,
  onCompleted,
  onCancelled,
  onError,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef({
    onProcessing,
    onCompleted,
    onCancelled,
    onError,
  });
  callbacksRef.current = { onProcessing, onCompleted, onCancelled, onError };

  useEffect(() => {
    let disposed = false;
    let button: HTMLElement | null = null;
    let handleClick: (() => void) | null = null;

    async function setup() {
      try {
        await loadPayPalSdk(checkout.environment);
        if (disposed || !window.paypal || !containerRef.current) return;

        const sdk = await window.paypal.createInstance({
          clientId: checkout.clientId,
          components: ["paypal-payments"],
          pageType: "checkout",
          locale: "es-ES",
        });
        const eligibleMethods = await sdk.findEligibleMethods();
        if (!eligibleMethods.isEligible("paypal")) {
          throw new Error("PayPal no está disponible para esta sesión.");
        }

        const session = sdk.createPayPalOneTimePaymentSession({
          async onApprove(data) {
            try {
              callbacksRef.current.onProcessing();
              if (data.orderId && data.orderId !== checkout.id) {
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
            }
          },
          onCancel() {
            callbacksRef.current.onCancelled();
          },
          onError(error) {
            callbacksRef.current.onError(errorMessage(error));
          },
        });

        button = document.createElement("paypal-button");
        button.removeAttribute("hidden");
        handleClick = () => {
          callbacksRef.current.onProcessing();
          session
            .start(
              { presentationMode: "auto" },
              Promise.resolve({ orderId: checkout.id }),
            )
            .catch((error) =>
              callbacksRef.current.onError(errorMessage(error)),
            );
        };
        button.addEventListener("click", handleClick);
        containerRef.current.replaceChildren(button);
      } catch (error) {
        if (!disposed) callbacksRef.current.onError(errorMessage(error));
      }
    }

    void setup();
    return () => {
      disposed = true;
      if (button && handleClick)
        button.removeEventListener("click", handleClick);
      containerRef.current?.replaceChildren();
    };
  }, [checkout.clientId, checkout.environment, checkout.id, token]);

  return (
    <div
      ref={containerRef}
      className="paypal-button-container"
      aria-label="Pagar con PayPal"
    />
  );
}
