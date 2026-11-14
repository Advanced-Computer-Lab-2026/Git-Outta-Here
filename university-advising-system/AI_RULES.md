# AI Assistant Strict Rules

1. **NEVER PUSH WITHOUT PERMISSION.** 
2. The AI must ALWAYS wait for the user to review the code and explicitly say "commit and push" before running `git commit` or `git push`. 
3. Writing code locally is fine, but it must stay local until explicit approval is given for GitHub.
4. **FAST CODEBASE NAVIGATION:** Always consult `CODEBASE_MAP.md` in the workspace root for file locations, API routes, models, and controllers instead of scanning the full repository or reading heavy files.
5. **RESPECT IGNORE RULES:** Adhere to `.antigravityignore` to prevent pulling heavy dependencies (`node_modules`), build artifacts, or package lockfiles into context.

