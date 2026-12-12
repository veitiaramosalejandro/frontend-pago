import { FormEvent, useEffect, useMemo, useState } from "react";
import { CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import {
  loadCheckout,
  loadPayPalCheckout,
  reloadCheckout,
  type PayPalCheckoutResponse,
} from "./api";
import { PayPalCardFields } from "./PayPalCardFields";

type StripeCheckout = Awaited<ReturnType<typeof loadCheckout>>;
type Checkout = StripeCheckout | PayPalCheckoutResponse;

function isPayPalCheckout(
  checkout: Checkout,
): checkout is PayPalCheckoutResponse {
  return "captureStatus" in checkout;
}

function formatAmount(amount: number, currency: string): string {
  const zeroDecimalCurrencies = new Set([
    "BIF",
    "CLP",
    "DJF",
    "GNF",
    "JPY",
    "KMF",
    "KRW",
    "MGA",
    "PYG",
    "RWF",
    "UGX",
    "VND",
    "VUV",
    "XAF",
    "XOF",
    "XPF",
  ]);
  const normalizedCurrency = currency.toUpperCase();
  const divisor = zeroDecimalCurrencies.has(normalizedCurrency) ? 1 : 100;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: normalizedCurrency,
  }).format(amount / divisor);
}

export default function App() {
  const stripe = useStripe();
  const elements = useElements();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [status, setStatus] = useState<
    "loading" | "idle" | "processing" | "success" | "error"
  >("loading");
  const [message, setMessage] = useState("Cargando el pago…");
  const token = useMemo(
    () => new URLSearchParams(window.location.search).get("token"),
    [],
  );
  const provider = useMemo(
    () =>
      new URLSearchParams(window.location.search).get("provider") === "paypal"
        ? "paypal"
        : "stripe",
    [],
  );
  const formattedAmount = checkout
    ? formatAmount(checkout.amount, checkout.currency)
    : "";

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("El enlace de pago no es válido.");
      return;
    }
    const load =
      provider === "paypal" ? loadPayPalCheckout(token) : loadCheckout(token);
    load
      .then((data) => {
        setCheckout(data);
        const completed =
          provider === "paypal"
            ? isPayPalCheckout(data) &&
              (data.captureStatus === "COMPLETED" ||
                data.status === "COMPLETED")
            : data.status === "succeeded";
        setStatus(completed ? "success" : "idle");
        setMessage(
          completed
            ? "Este pago ya fue completado."
            : provider === "paypal"
              ? "Introduce los datos de tu tarjeta."
              : "Introduce los datos de tu tarjeta.",
        );
      })
      .catch((error) => {
        setStatus("error");
        setMessage(
          error instanceof Error ? error.message : "No se pudo cargar el pago.",
        );
      });
  }, [provider, token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      provider !== "stripe" ||
      !stripe ||
      !elements ||
      !checkout ||
      !("clientSecret" in checkout) ||
      !checkout.clientSecret ||
      status === "success"
    )
      return;
    const card = elements.getElement(CardElement);
    if (!card) return;
    setStatus("processing");
    setMessage("Procesando el pago…");
    const result = await stripe.confirmCardPayment(checkout.clientSecret, {
      payment_method: { card },
    });
    if (result.error) {
      setStatus("error");
      setMessage(result.error.message || "La tarjeta fue rechazada.");
      return;
    }
    if (result.paymentIntent?.status === "succeeded") {
      const verified = await reloadCheckout(token!);
      if (verified.status !== "succeeded") {
        setStatus("error");
        setMessage("El pago todavía está siendo confirmado.");
        return;
      }
      setStatus("success");
      setMessage("Pago realizado correctamente.");
      if (verified.successUrl) window.location.assign(verified.successUrl);
    } else {
      setStatus("error");
      setMessage(
        `El pago no se completó (${result.paymentIntent?.status || "estado desconocido"}).`,
      );
    }
  }

  function completePayPalPayment(verified: PayPalCheckoutResponse) {
    setCheckout(verified);
    setStatus("success");
    setMessage("Pago realizado correctamente.");
    if (verified.successUrl) window.location.assign(verified.successUrl);
  }

  return (
    <main className="page-shell">
      <section
        className="checkout-card"
        aria-label={`Pago con ${provider === "paypal" ? "PayPal" : "tarjeta"}`}
      >
        <div className="brand-mark" aria-hidden="true">
          ✦
        </div>
        <p className="eyebrow">PAGO SEGURO</p>
        <h1>Completa tu pago.</h1>
        <p className="intro">
          El pago se procesa de forma segura con{" "}
          {provider === "paypal" ? "PayPal" : "Stripe"}.
        </p>
        {checkout && (
          <div className="product-row">
            <span>Total</span>
            <strong>{formattedAmount}</strong>
          </div>
        )}
        {provider === "paypal" &&
          checkout &&
          isPayPalCheckout(checkout) &&
          status !== "success" && (
            <div className="paypal-panel">
              <p className="payment-method-label">Paga con PayPal</p>
              <PayPalCardFields
                checkout={checkout}
                token={token!}
                onProcessing={() => {
                  setStatus("processing");
                  setMessage("Procesando el pago con PayPal…");
                }}
                onCompleted={completePayPalPayment}
                onCancelled={() => {
                  setStatus("idle");
                  setMessage("Has cancelado el pago PayPal.");
                }}
                onError={(error) => {
                  setStatus("error");
                  setMessage(error);
                }}
              />
            </div>
          )}
        {provider === "stripe" && (
          <form className="card-form" onSubmit={submit}>
            <label htmlFor="card-element">Tarjeta</label>
            <div className="card-field">
              <CardElement
                id="card-element"
                options={{ hidePostalCode: false }}
              />
            </div>
            <button
              type="submit"
              disabled={
                status === "loading" ||
                status === "processing" ||
                status === "success" ||
                !stripe ||
                !checkout ||
                !("clientSecret" in checkout) ||
                !checkout.clientSecret
              }
            >
              {status === "processing"
                ? "Procesando…"
                : status === "success"
                  ? "Pago completado"
                  : "Pagar ahora"}
            </button>
          </form>
        )}
        <div className={`feedback ${status}`} role="status">
          {message}
        </div>
        <footer>
          <span>🔒 Pago seguro</span>
          <span>{provider === "paypal" ? "PayPal" : "Solo tarjeta"}</span>
        </footer>
      </section>
    </main>
  );
}
