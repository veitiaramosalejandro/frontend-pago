# Frontend de pago con Stripe

Frontend React + Vite que muestra `PaymentRequestButtonElement` para Apple Pay y
Google Pay cuando el navegador y la configuración de Stripe los soportan.

## Puesta en marcha

```powershell
Copy-Item .env.example .env
# Edita .env con una clave publicable de Stripe de pruebas y la configuración de la API
npm install
npm run dev
```

La API existente debe estar disponible en `PAYMENT_API_URL` (por defecto,
`http://localhost:3000`). El proxy de desarrollo añade `API_KEY` en el servidor
de Vite; nunca se publica en el bundle. Las llamadas del navegador son:

```text
POST /api/payments -> POST /payments
```

En producción, sustituye el proxy de desarrollo por un BFF o reverse proxy
del mismo origen que mantenga `x-api-key` exclusivamente en el servidor. No
uses `VITE_API_KEY`: cualquier variable `VITE_*` termina expuesta al navegador.

## Limitaciones de la primera versión

- Apple Pay requiere HTTPS, un dominio verificado y configuración en Stripe.
- Google Pay depende del navegador, dispositivo y país del comprador.
- El botón no aparece si `canMakePayment()` no detecta una wallet disponible.
- La interfaz deja preparado el fallback, pero no incluye todavía un
  `PaymentElement` para tarjetas y otros métodos.
- El estado final de negocio debe confirmarse en el webhook de Stripe; el
  resultado del navegador no debe ser la única fuente de verdad.

## Validación

`npm run build` compila TypeScript y genera `dist/`. La prueba real del wallet
requiere una clave `pk_test_...`, el backend levantado, HTTPS y un dispositivo o
navegador con Apple Pay/Google Pay configurado.
