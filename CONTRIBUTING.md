# Contributing to Loop

## Workflow

1. Fork `loop-monitor` and create a feature branch.
2. Make focused, well-typed changes.
3. Run verification checks before opening a pull request:
   ```bash
   npm test
   npm run lint
   npm run build
   ```
4. Never commit real secrets, `.env` files, or cloud credentials.
5. Update `CHANGELOG.md` and relevant documentation in `docs/` for architectural or API changes.
