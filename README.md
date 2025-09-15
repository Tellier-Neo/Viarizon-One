# Viarizon Suite ITN — Electron Starter

Un squelette minimal et sécurisé pour démarrer avec Electron.

## Commandes

- `npm start` : lance l'application Electron en mode développement.

## Structure

```
src/
  main.js      # Processus principal (BrowserWindow, IPC)
  preload.js   # API sécurisée exposée au renderer
  index.html   # UI de base
  renderer.js  # Logique côté renderer
```

## Notes de sécurité

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` dans `BrowserWindow`.
- Toute API vers le renderer passe par `preload` via `contextBridge` + `ipcRenderer.invoke`.

## Prochaines étapes

- Ajouter un bundler (Vite/Webpack) si vous avez du TypeScript ou des assets.
- Mettre en place l'empaquetage (electron-builder / electron-forge) si besoin.
