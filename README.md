# Frontend de pago con Stripe y PayPal

Frontend React + Vite que muestra Stripe para tarjetas y PayPal para pagos con
la cuenta PayPal del comprador. También muestra `PaymentRequestButtonElement` para Apple Pay y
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
GET /api/paypal/checkout/:token -> GET /paypal/checkout/:token
GET /api/paypal/checkout/:token/client-token -> GET /paypal/checkout/:token/client-token
POST /api/paypal/checkout/:token/capture -> POST /paypal/checkout/:token/capture
```

Para PayPal, la API devuelve una `paymentUrl` propia del frontend con
`provider=paypal`. La pantalla carga el PayPal Web SDK v6, obtiene un
`clientToken` temporal, muestra Card Fields alojados de PayPal y captura mediante
el endpoint del backend. El secreto de PayPal nunca llega al navegador.

En producción, sustituye el proxy de desarrollo por un BFF o reverse proxy
del mismo origen que mantenga `x-api-key` exclusivamente en el servidor. No
uses `VITE_API_KEY`: cualquier variable `VITE_*` termina expuesta al navegador.

## Limitaciones de la primera versión

- Apple Pay requiere HTTPS, un dominio verificado y configuración en Stripe.
- Google Pay depende del navegador, dispositivo y país del comprador.
- El botón no aparece si `canMakePayment()` no detecta una wallet disponible.
- La interfaz deja preparado el fallback, pero no incluye todavía un
  `PaymentElement` para tarjetas y otros métodos.
- El estado final de negocio debe confirmarse en los webhooks del proveedor; el
  resultado del navegador no debe ser la única fuente de verdad.

## Validación

`npm run build` compila TypeScript y genera `dist/`. La prueba real del wallet
requiere una clave `pk_test_...`, el backend levantado, HTTPS y un dispositivo o
navegador con Apple Pay/Google Pay configurado.

## Despliegue con Docker Compose

El compose levanta `api-pago` y `frontend-pago`. Nginx sirve el frontend y
reenvía `/api` a la API; `API_KEY` solo existe en el contenedor y no se incluye
en el JavaScript del navegador.

```powershell
Copy-Item .env.example .env
# Edita .env con las claves y URLs reales
docker compose up -d --build
```

El frontend queda disponible en `http://localhost:8080` y la API en
`http://localhost:3030`. En producción publica el frontend detrás de HTTPS y
configura `PAYMENT_FRONTEND_URL` con su URL pública exacta.
