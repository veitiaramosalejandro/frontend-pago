import { useEffect, useMemo, useState } from 'react';
import { PaymentRequestButtonElement, useStripe } from '@stripe/react-stripe-js';
import type { PaymentRequest } from '@stripe/stripe-js';
import { createPaymentIntent } from './api';

const amount = 2490;
const currency = 'eur';

export default function App() {
  const stripe = useStripe();
  const [paymentRequest, setPaymentRequest] = useState<PaymentRequest | null>(null);
  const [available, setAvailable] = useState(false);
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const formattedAmount = useMemo(
    () => new Intl.NumberFormat('es-ES', { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100),
    [],
  );

  useEffect(() => {
    if (!stripe) return;
    const request = stripe.paymentRequest({
      country: 'PT',
      currency,
      total: { label: 'Suscripción Pro', amount },
      requestPayerName: true,
      requestPayerEmail: true,
    });

    request.canMakePayment().then((result) => {
      setAvailable(Boolean(result));
      if (result) setPaymentRequest(request);
    });

    request.on('paymentmethod', async (event) => {
      setStatus('processing');
      setMessage('Confirmando el pago…');
      try {
        const intent = await createPaymentIntent(amount, currency);
        if (!intent.clientSecret) throw new Error('Stripe no devolvió un client secret.');

        let confirmation = await stripe.confirmCardPayment(
          intent.clientSecret,
          { payment_method: event.paymentMethod.id },
          { handleActions: false },
        );
        if (confirmation.error) throw new Error(confirmation.error.message || 'El pago fue rechazado.');

        if (confirmation.paymentIntent?.status === 'requires_action') {
          confirmation = await stripe.confirmCardPayment(intent.clientSecret);
          if (confirmation.error) throw new Error(confirmation.error.message || 'La autenticación no se completó.');
        }

        event.complete('success');
        setStatus('success');
        setMessage('Pago realizado correctamente.');
      } catch (error) {
        event.complete('fail');
        setStatus('error');
        setMessage(error instanceof Error ? error.message : 'No se pudo completar el pago.');
      }
    });

    return () => {
      request.off('paymentmethod');
    };
  }, [stripe]);

  return (
    <main className="page-shell">
      <section className="checkout-card" aria-label="Pago seguro">
        <div className="brand-mark" aria-hidden="true">✦</div>
        <p className="eyebrow">CHECKOUT SEGURO</p>
        <h1>Tu acceso empieza aquí.</h1>
        <p className="intro">Activa el plan Pro y disfruta de todas las herramientas sin límites.</p>

        <div className="product-row">
          <div>
            <strong>Plan Pro</strong>
            <span>Acceso completo · Renovación mensual</span>
          </div>
          <strong>{formattedAmount}</strong>
        </div>

        <div className="pay-area">
          {available && paymentRequest ? (
            <>
              <p className="pay-label">Paga con tu wallet</p>
              <PaymentRequestButtonElement
                options={{
                  paymentRequest,
                  style: { paymentRequestButton: { type: 'buy', theme: 'dark', height: '48px' } },
                }}
              />
              <div className="divider"><span>o</span></div>
            </>
          ) : (
            <div className="wallet-unavailable">Apple Pay o Google Pay no están disponibles en este navegador.</div>
          )}
          <button className="fallback-button" type="button" onClick={() => setMessage('Añade un formulario Payment Element para ofrecer otros métodos de pago.')}>Continuar con otros métodos</button>
        </div>

        <div className={`feedback ${status}`} role="status">{message || 'Tus datos de pago se procesan de forma segura mediante Stripe.'}</div>
        <footer><span>🔒 Pago seguro</span><span>Stripe</span><span>Cancelación sencilla</span></footer>
      </section>
    </main>
  );
}
