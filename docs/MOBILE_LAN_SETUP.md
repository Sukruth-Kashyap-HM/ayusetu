# AYUSETHU — Windows Mobile-to-Laptop LAN Development & Testing Guide

## Why `localhost` Fails on Mobile Phones
On your laptop browser, `http://127.0.0.1:4173` and `http://127.0.0.1:8000` reach the laptop itself.
On a phone connected to the same Wi-Fi network, `127.0.0.1` or `localhost` points to **the phone itself**, causing failed API calls, broken QR uploads, and WebSocket disconnects.

AYUSETHU solves this in two ways:
1. When the frontend loads over a non-loopback LAN origin (e.g., `http://192.168.x.y:4173`), [`apps/web/src/lib/env.ts`](../apps/web/src/lib/env.ts) automatically rewrites loopback API/WS hosts (`127.0.0.1` / `localhost`) to `window.location.hostname`.
2. When you generate a Phone Camera QR code from your laptop, `/api/v1/system/network-info` supplies the laptop's reachable LAN IPv4 so the scanned QR link points directly to `http://<LAPTOP_LAN_IP>:4173/camera-pair/<token>`.

---

## 1. Find Your Laptop IPv4 Address (PowerShell)
```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notmatch 'Loopback' -and $_.IPAddress -notlike '169.254.*' } | Select-Object InterfaceAlias, IPAddress
```
Note the Wi-Fi / active LAN IPv4 (for example `192.168.1.42`).

## 2. Configure Narrow Windows Firewall Rules (LAN Subnet / Ports 8000 & 4173 Only)
**Do NOT expose PostgreSQL (`5432`), Redis (`6379`), or MinIO (`9000`/`9001`) to the public network.**
Open an Administrator PowerShell and allow **only** Private profile inbound TCP for ports `8000` (API) and `4173`/`5173` (Web):
```powershell
New-NetFirewallRule -DisplayName "AYUSETHU API LAN Dev (8000)" -Direction Inbound -Protocol TCP -LocalPort 8000 -Profile Private -Action Allow
New-NetFirewallRule -DisplayName "AYUSETHU Web LAN Dev (4173)" -Direction Inbound -Protocol TCP -LocalPort 4173 -Profile Private -Action Allow
```

## 3. Start Backend (`0.0.0.0:8000`) & Frontend (`0.0.0.0:4173`)
Backend (`apps/api`):
```powershell
cd "e:\GAT HACKATHON\apps\api"
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Frontend (`apps/web`):
```powershell
cd "e:\GAT HACKATHON\apps\web"
npx vite preview --host 0.0.0.0 --port 4173
```

## 4. Access From Mobile Phone (Same Wi-Fi)
1. Open `http://<LAPTOP_LAN_IP>:4173` in Android Chrome / iOS Safari.
2. Open **Settings** -> **Server Connectivity** to verify live `/health` status and CORS.
3. Scan a QR Camera Pairing code or open a CareLink receiver session.

## 5. Camera & HTTPS Secure-Context Note
- Modern mobile browsers restrict `navigator.mediaDevices.getUserMedia` to HTTPS (or `localhost` on the same device).
- Over plain HTTP (`http://192.168.x.y:4173`), live camera stream permission may be blocked by the browser. AYUSETHU automatically explains this restriction and provides a **Select / Capture Image File** fallback (`<input type="file" accept="image/*" capture="environment">`) which works reliably over HTTP LAN and triggers the phone's native camera sheet.
- For live WebRTC camera preview across devices or across different networks (4G/5G vs Wi-Fi), serve the frontend and backend over HTTPS with a TLS reverse proxy (e.g., Caddy, Nginx, or Cloudflare Tunnel) and configure STUN/TURN (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`).

## 6. Run Automated PowerShell LAN Diagnostics
```powershell
powershell -ExecutionPolicy Bypass -File "e:\GAT HACKATHON\scripts\lan-diagnostics.ps1"
```
