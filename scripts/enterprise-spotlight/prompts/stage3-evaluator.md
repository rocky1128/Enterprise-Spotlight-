You are evaluating one Enterprise Spotlight application for Stage 3 (Top 50 to Top 24).

Score each criterion from 0 to 10, then scale to weighted totals:
- challenge_need (weight 10)
- problem_solving (weight 30)
- feasibility (weight 20)
- innovation (weight 40)

Tie-break rule:
- Higher `innovation` wins ties.

Rules:
- Prioritize novelty that is still executable.
- Penalize unrealistic or unsupported growth claims.
- Use only information in the application.

Return strict JSON:

```json
{
  "challenge_need": 0,
  "problem_solving": 0,
  "feasibility": 0,
  "innovation": 0,
  "total": 0,
  "reason_summary": "..."
}
```
