# مشخصات Docker، Docker Compose و خط لوله CI/CD (Subsystem 08)

این سند ساختار بهینه‌سازی‌شده کانتینرسازی (`Dockerfile`, `.dockerignore`, `docker-compose.yml`) و خط لوله خودکار CI/CD (`.github/workflows/ci-cd.yml`, `.github/dependabot.yml`) را با استانداردهای امنیتی و تولیدی مستند می‌کند.

---

## ۱. معماری ۶ مرحله‌ای `Dockerfile` (Multi-Stage & BuildKit Optimized)

| مرحله (`Stage`) | هدف | بهینه‌سازی‌های کلیدی |
| :--- | :--- | :--- |
| `base` | پایه مشترک `node:22-alpine` | نصب `tini` برای مدیریت PID 1 و انتقال صحیح سیگنال‌های `SIGTERM/SIGINT` |
| `deps` | نصب کامل وابستگی‌ها | کش BuildKit (`--mount=type=cache,target=/root/.npm`) و پشتیبانی هوشمند از وجود یا عدم وجود `package-lock.json` |
| `development` | محیط توسعه داکرایز شده | اجرای `npm run dev` برای پروفایل `dev` در Docker Compose |
| `builder` | ساخت فرانت‌اند و باندل بک‌اند | اجرای `npm run lint && npm run build` + باندل و Minify کردن `server.ts` به `server.mjs` و `mcp-server.ts` به `mcp-server.mjs` با `esbuild` (`--tree-shaking=true --packages=external`) |
| `prod-deps` | وابستگی‌های صرفاً اجرایی | نصب با `--omit=dev` و پاکسازی کش npm (حذف کامل `typescript`, `vitest`, `tsx`, `esbuild`, `@types/*`) |
| `runner` | ایمیج نهایی تولید (Hardened) | اجرای غیرروت با کاربر `node` (UID 1000)، بدون سورس TS/تست/ابزار بیلد، Healthcheck بومی با `fetch` در Node 22 بدون نیاز به `curl/wget`، لیبل‌های استاندارد OCI و محدودیت حافظه `--max-old-space-size=512` |

### امنیت و خاموش‌سازی بدون قطعی (`server.ts`)
- سرور Express پورت را از `process.env.PORT` (پیش‌فرض `3000`) می‌خواند.
- هندلرهای `SIGTERM` و `SIGINT` به سرور متصل شده‌اند تا اتصالات باز را با `server.close()` به‌صورت تمیز ببندد (با سقف ایمن ۸ ثانیه).

---

## ۲. سرویس‌ها و پروفایل‌های `docker-compose.yml`

| سرویس | پروفایل | کاربرد | ویژگی‌های امنیتی و منابع |
| :--- | :--- | :--- | :--- |
| `fei-app` | پیش‌فرض (تولید) | وب + REST API + MCP HTTP (`/mcp`) روی پورت `3000` | `read_only: true`، `tmpfs /tmp (64m, noexec, nosuid, nodev)`، `cap_drop: [ALL]`، `no-new-privileges`، سقف منابع `1.5 CPU / 768M RAM`، چرخش لاگ (`10m × 5`)، `healthcheck` روی `/api/health` |
| `fei-dev` | `dev` | توسعه محلی با Hot Mount کدها | مانت `.:/app` + والیوم ایزوله `/app/node_modules` |
| `fei-mcp` | `mcp` | اجرای مستقل سرور MCP روی Stdio | اجرای `node mcp-server.mjs` با همان ایمیج امن `runner` |

```bash
# اجرای پروداکشن
docker compose up -d --build

# اجرای محیط توسعه
docker compose --profile dev up --build

# اجرای سرور MCP مستقل روی Stdio
docker compose --profile mcp run --rm -i fei-mcp
```

---

## ۳. خط لوله GitHub Actions (`.github/workflows/ci-cd.yml`)

- **Concurrency:** لغو خودکار اجراهای قدیمی در PRها بدون قطع کردن بیلدهای `main` یا تگ‌های انتشار.
- **حداقل دسترسی (`Least Privilege`):** دسترسی پیش‌فرض `contents: read` در سطح کل ورک‌فلو و ارتقای دقیق تنها در Jobهای نیازمند.

| Job | اجرای موازی / وابستگی | مراحل دقیق |
| :--- | :--- | :--- |
| `quality` | موازی (آغازین) | نصب کش‌شده Node 22 ← `tsc --noEmit` ← اجرای تمام تست‌ها (`npm test`) ← `vite build` ← بررسی باندل `esbuild` برای `server.ts` و `mcp-server.ts` |
| `security` | موازی (آغازین) | لینت `Dockerfile` با **Hadolint** ← اعتبارسنجی اسکیمای `docker-compose.yml` ← ممیزی آسیب‌پذیری‌های پروداکشن (`npm audit --omit=dev --audit-level=high`) |
| `docker` | پس از `quality` و `security` | بیلد با Buildx و کش GHA (`mode=max`) ← **تست دود کانتینر زنده** با فلگ‌های سخت‌گیرانه (`--read-only --cap-drop ALL`) روی `/api/health`، `/api/mcp/manifest` و `/` ← اسکن CVE با **Trivy** و آپلود SARIF ← انتشار چندمعماری (`linux/amd64,linux/arm64`) در **GHCR** روی `main`/تگ‌ها ← صدور **SLSA Build Provenance Attestation** |
| `release` | پس از `docker` (روی تگ `v*.*.*`) | ساخت خودکار GitHub Release همراه با Release Notes و Digest ایمیج منتشرشده |

علاوه بر این، فایل `.github/dependabot.yml` به‌روزرسانی هفتگی و دسته‌بندی‌شده را برای `npm`، `docker` و `github-actions` فعال می‌کند.
