# Apeiron — Explore boundlessly.

Interactive WebGL2 raymarched 3D fractal explorer with four mathematical realms (Mandelbulb Abyss, Menger Cathedral, Apollonian Spires, Kleinian Canyon), free-flight controls, real-time shape morphing, and live lighting, shading, and color environment settings.

## Local Development

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages

This project is pre-configured with relative Vite asset paths (`base: './'`) and a GitHub Actions deployment workflow (`.github/workflows/deploy.yml`):

1. Push this repository to GitHub (default branch `main`).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.

Every push to `main` (or manual trigger under the **Actions** tab) will automatically build `dist/` and publish to `https://<your-username>.github.io/<repo-name>/`.

## Optional Environment Variables

You can customize default lighting, shading, and colors locally via `.env` (see `.env.example`) or on GitHub via **Settings → Secrets and variables → Actions → Variables**:

- `VITE_FRACTAL_PALETTE` (`obsidian-gold`, `sandstone-brass`, `glacial-jade`, `volcanic-copper`, `alpine-slate`)
- `VITE_FRACTAL_SUN_AZIMUTH`, `VITE_FRACTAL_SUN_ELEVATION`, `VITE_FRACTAL_KEY_INTENSITY`
- `VITE_FRACTAL_AO`, `VITE_FRACTAL_SPECULAR`, `VITE_FRACTAL_EXPOSURE`
- `VITE_FRACTAL_COLOR_SHADOW`, `VITE_FRACTAL_COLOR_MID`, `VITE_FRACTAL_COLOR_HIGHLIGHT`, `VITE_FRACTAL_COLOR_SKY`
