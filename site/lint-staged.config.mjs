/** @type {import('lint-staged').Configuration} */
export default {
    "*": ["oxfmt --no-error-on-unmatched-pattern"],
    "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}": ["oxlint --max-warnings=0 --no-error-on-unmatched-pattern"],
};
