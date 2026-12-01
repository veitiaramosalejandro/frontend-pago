import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CardElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadCheckout, reloadCheckout } from './api';

type Checkout = Awaited<ReturnType<typeof loadCheckout>>;

export default function App() {
  const stripe = useStripe();
  const elements = useElements();
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [status, setStatus] = useState<'loading' | 'idle' | 'processing' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Cargando el pago…');
  const token = useMemo(() => new URLSearchParams(window.location.search).get('token'), []);
  const formattedAmount = checkout ? new Intl.NumberFormat('es-ES', { style: 'currency', currency: checkout.currency.toUpperCase() }).format(checkout.amount / 100) : '';

  useEffect(() => {
    if (!token) { setStatus('error'); setMessage('El enlace de pago no es válido.'); return; }
    loadCheckout(token).then((data) => {
      setCheckout(data);
      setStatus(data.status === 'succeeded' ? 'success' : 'idle');
      setMessage(data.status === 'succeeded' ? 'Este pago ya fue completado.' : 'Introduce los datos de tu tarjeta.');
    }).catch((error) => { setStatus('error'); setMessage(error instanceof Error ? error.message : 'No se pudo cargar el pago.'); });
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements || !checkout?.clientSecret || status === 'success') return;
    const card = elements.getElement(CardElement);
    if (!card) return;
    setStatus('processing'); setMessage('Procesando el pago…');
    const result = await stripe.confirmCardPayment(checkout.clientSecret, { payment_method: { card } });
    if (result.error) { setStatus('error'); setMessage(result.error.message || 'La tarjeta fue rechazada.'); return; }
    if (result.paymentIntent?.status === 'succeeded') {
      const verified = await reloadCheckout(token!);
      if (verified.status !== 'succeeded') { setStatus('error'); setMessage('El pago todavía está siendo confirmado.'); return; }
      setStatus('success'); setMessage('Pago realizado correctamente.');
      if (verified.successUrl) window.location.assign(verified.successUrl);
    }
    else { setStatus('error'); setMessage(`El pago no se completó (${result.paymentIntent?.status || 'estado desconocido'}).`); }
  }

  return <main className="page-shell"><section className="checkout-card" aria-label="Pago con tarjeta">
    <div className="brand-mark" aria-hidden="true">✦</div>
    <p className="eyebrow">PAGO SEGURO</p><h1>Completa tu pago.</h1>
    {/*p className="intro">Tus datos de tarjeta se envían directamente a Stripe y no se almacenan en nuestra API.</p>*/}
    {checkout && <div className="product-row"><span>Total</span><strong>{formattedAmount}</strong></div>}
    <form className="card-form" onSubmit={submit}>
      <label htmlFor="card-element">Tarjeta</label>
      <div className="card-field">
        <CardElement id="card-element" options={{ hidePostalCode: false }} />
      </div>
      <button type="submit" disabled={status === 'loading' || status === 'processing' || status === 'success' || !stripe || !checkout?.clientSecret}>{status === 'processing' ? 'Procesando…' : status === 'success' ? 'Pago completado' : 'Pagar ahora'}</button>
    </form>
    <div className={`feedback ${status}`} role="status">{message}</div>
    <footer>
      <span>🔒 Pago seguro</span>
      <span>Solo tarjeta</span>
    </footer>
  </section></main>;
}
