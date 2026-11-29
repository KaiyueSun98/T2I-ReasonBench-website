# T2I-ReasonBench project website

Academic project page for **T2I-ReasonBench: Benchmarking Reasoning-Informed Text-to-Image Generation** (ACL Findings 2026).

## Preview

```sh
python3 -m http.server 4188 --bind 127.0.0.1
```

Open http://127.0.0.1:4188. No build tools or third-party JavaScript dependencies are required.

## Contents

- `index.html`: authors, revised abstract, paper figures, and citation.
- `assets/`: original manuscript figures rendered as WebP. Figure 2 is the three-panel prompt-suite figure; Figure 3 is the evaluation-framework example figure.
- `data/scores.json`: full-precision component means, weights, model families, and evaluated image counts. All scores are on a 0–100 scale.
- `data/scores.csv`: portable long-form score export; pipeline deltas are computed before rounding.
- `app.js`: both leaderboards, filtering, sorting, evaluator tabs, and the interactive landscape.
- `scripts/expected-display.json`: independent display fixtures transcribed from the revised manuscript Tables 5 and 6, plus computed overall values and deltas.

## Data and experimental settings

The revised manuscript uses 900 prompts: 200 idiom, 200 textual design, 200 entity, and 300 scientific. It evaluates 16 generation models, with Seedream 4.0 replacing the earlier Gemini image generator. The current MLLM evaluator is **Gemini 2.5 Pro**. This is not the image-generation model Nano-Banana.

Idiom total = 0.9 reasoning + 0.1 quality. Textual design total = 0.7 reasoning + 0.2 text rendering + 0.1 quality. Entity/scientific total = 0.7 reasoning + 0.2 other details + 0.1 quality. Overall is the mean of the four category totals.

Means use available evaluated images; the original and pipeline populations differ slightly. The page reports differences of these means, not a matched-image-only analysis. Bagel uses Thinking mode for original prompts and no Thinking for rewritten prompts, matching the paper. Component scores reproduce the latest manuscript tables; the linked arXiv preprint/code can lag this revision.

Formatting follows the manuscript's Python one-decimal rounding, including ties-to-even. Rankings use full precision; all score cells use regular type.

To add another evaluator, add an evaluator entry (same schema) in `data/scores.json`. Both tab bars are generated from the list and remain synchronized.

## Validation

```sh
node --check app.js
node scripts/validate.mjs
```

The validation checks all 128 weighted category totals, 32 overall values, 512 displayed values against the fixtures, 256 component/overall deltas, image counts, local asset/anchor integrity, and accidental internal paths or credentials.

## Authors

Author affiliations follow the revised manuscript. Homepages are linked for Kaiyue Sun (GitHub, as requested), Rongyao Fang, Chengqi Duan, Xian Liu, and Xihui Liu. Aoxue Li is intentionally unlinked pending a confirmed personal homepage.

## Deployment

The GitHub Actions workflow validates and publishes an explicit allowlist of static assets to GitHub Pages. Select **GitHub Actions** as the repository's Pages source. It uses relative asset URLs and supports a project subpath.

## Acknowledgment

The page layout is inspired by [T2I-CoReBench](https://t2i-corebench.github.io/). Implementation is original; benchmark figures and results belong to T2I-ReasonBench's authors.

The performance landscape plots release month against the selected score. Overall is the four-category mean. Bubble area encodes published parameter counts; unknown sizes use fixed-radius dashed circles. `data/models.json` records primary sources. The zoom slider expands the plotting area; scroll to pan.
