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

The revised manuscript uses 900 prompts: 200 idiom, 200 textual design, 200 entity, and 300 scientific. It evaluates 16 generation models, with Seedream 4.0 replacing the earlier Gemini image generator. The MLLM evaluator tabs are **Gemini 2.5 Pro** (the manuscript results), **Qwen3.5-35B-A3B** (Thinking disabled), and **Qwen3-VL-32B-Thinking** (Thinking enabled). These are judges, separate from the evaluated image-generation models. Gemini remains the default tab. Both the leaderboards and the performance landscape switch together.

Idiom total = 0.9 reasoning + 0.1 quality. Textual design total = 0.7 reasoning + 0.2 text rendering + 0.1 quality. Entity/scientific total = 0.7 reasoning + 0.2 other details + 0.1 quality. Overall is the mean of the four category totals.

Means use available evaluated images; the original and pipeline populations differ slightly. The page reports differences of these means, not a matched-image-only analysis. Bagel uses Thinking mode for original prompts and no Thinking for rewritten prompts, matching the paper. The Gemini component scores reproduce the latest manuscript tables; the linked arXiv preprint/code can lag this revision. Each Qwen tab comes from a completed audit of 28,756 images across all 128 model/category/setting combinations. Source summary/audit SHA-256 hashes, Thinking settings, sample counts, and the Qwen3-VL temperature exceptions are preserved in public data without internal paths or credentials. Qwen3-VL uses temperature 0 for 28,744 images, 0.6 for 11 residual images, and 0.8 for one residual image. FLUX.1-schnell / original / textual / 0195.png reuses complete four-step replies with seed 1234. No image-description step was omitted.

Formatting follows the manuscript's Python one-decimal rounding, including ties-to-even. Rankings use full precision; all score cells use regular type.

To add another evaluator, add an evaluator entry (same schema) in `data/scores.json`. Both tab bars are generated from the list and remain synchronized.

## Validation

```sh
node --check app.js
node scripts/validate.mjs
```

Validation checks all three evaluator datasets: 384 weighted category totals, 96 overall values, the 384-row CSV export and deltas, image counts, evaluator settings, local asset/anchor integrity, and accidental internal paths or credentials. The Gemini dataset is also checked against the original full-precision dataset hash and the manuscript display fixtures.

## Authors

Author affiliations follow the revised manuscript. Homepages are linked for Kaiyue Sun (GitHub, as requested), Rongyao Fang, Chengqi Duan, Xian Liu, and Xihui Liu. Aoxue Li is intentionally unlinked pending a confirmed personal homepage.

## Deployment

The GitHub Actions workflow validates and publishes an explicit allowlist of static assets to GitHub Pages. Select **GitHub Actions** as the repository's Pages source. It uses relative asset URLs and supports a project subpath.

## Acknowledgment

The page layout is inspired by [T2I-CoReBench](https://t2i-corebench.github.io/). Implementation is original; benchmark figures and results belong to T2I-ReasonBench's authors.

The performance landscape plots release month against the selected score. Overall is the four-category mean. Bubble area encodes published parameter counts; unknown sizes use fixed-radius dashed circles. `data/models.json` records primary sources. The zoom slider expands the plotting area; scroll to pan.

## Import audited Qwen results

`python3 scripts/import-evaluators.py --help` lists the required summary and completion-audit files. The importer rejects incomplete runs, verifies all 128 source results per evaluator, converts 0–1 scores to the site's 0–100 scale without rounding, and regenerates the CSV export. Add `--check` to compare the website with the supplied reports without writing files. It retains the existing Gemini evaluator exactly; raw responses, private result paths, and API credentials are not exported.
