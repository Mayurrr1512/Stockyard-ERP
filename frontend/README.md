# Stockyard ERP: frontend

React 19 + TypeScript + Vite. See the [main README](../README.md) for the full project.

```bash
npm install
npm run dev         # uses the ASP.NET Core API via the /api proxy (http://localhost:5080)
npm run dev:demo    # runs with no backend, using an in-browser demo store
npm run build       # production build → dist/
npm run build:demo  # static demo build → dist-demo/
```

Set `VITE_API_URL` when the API is hosted on another domain (see `.env.example`).
