# Enterprise Spotlight Shortlisting Pipeline

This folder contains a config-driven screening pipeline for Enterprise Spotlight applications.

## What It Does

- Loads the application workbook directly from `.xlsx` (no Excel install needed).
- Applies hard eligibility checks from the proposal (age, registration, consent, required sections).
- Scores applicants in 3 stages:
  - Stage 1: shortlist to 100
  - Stage 2: shortlist to 50
  - Stage 3: shortlist to 24
- Applies fairness constraints at each stage (gender, disability inclusion, regional spread).
- Exports:
  - full scored table
  - top 100
  - top 50
  - top 24
  - markdown summary + audit JSON
- Supports three scoring modes:
  - `heuristic` (default deterministic signals)
  - `model` (OpenAI rubric scoring only)
  - `hybrid` (blended heuristic + model scoring)
- Includes evaluator prompt templates in `scripts/enterprise-spotlight/prompts/`.

## Run

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\enterprise-spotlight\Run-Shortlisting.ps1 `
  -InputXlsx "C:\Users\ishma\Downloads\Enterprise Spotlight - Entrepreneur Applications.xlsx" `
  -OutputDir ".\scripts\enterprise-spotlight\output"
```

Model scoring mode:

```powershell
$env:OPENAI_API_KEY = "sk-..."
powershell -ExecutionPolicy Bypass -File .\scripts\enterprise-spotlight\Run-Shortlisting.ps1 `
  -ScoringMode model `
  -OpenAIModel "gpt-4o-mini"
```

Hybrid scoring mode:

```powershell
$env:OPENAI_API_KEY = "sk-..."
powershell -ExecutionPolicy Bypass -File .\scripts\enterprise-spotlight\Run-Shortlisting.ps1 `
  -ScoringMode hybrid `
  -OpenAIModel "gpt-4o-mini" `
  -HybridModelWeight 0.70
```

## Configuration

Edit `scripts/enterprise-spotlight/screening-config.json` to tune:

- stage targets
- criterion weights
- fairness minimums
- keyword libraries

## Notes

- This version is deterministic and auditable.
- In `model` and `hybrid` mode, score normalization keeps each criterion within configured weight caps.
- Summary and audit outputs include scoring mode and model metadata for traceability.
