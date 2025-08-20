# Sagec Plan Élec — V3 UX+ (Fix 5)

## Correctifs et nouveautés
- **Palette FIXED + z-index élevé** : reste visible même lors du **zoom** / déplacement.
- **Qualité plan améliorée** :
  - `imageSmoothingEnabled = false` (rendu et export) → pas d’aspect flou.
  - **PDF haute définition dynamique** (`scale` basé sur le `devicePixelRatio`, jusqu’à x6).
  - Canvas mis à l’échelle DPR pour un rendu net.
- **Logo** : import via un champ dédié (PNG/JPG/SVG). Affiché en haut à gauche **et** dans le cartouche exporté.

## Rappels
- Pour l’import PDF sur Vercel, ajoutez dans `/libs/pdfjs/` :
  - `pdf.min.js`
  - `pdf.worker.min.js`
