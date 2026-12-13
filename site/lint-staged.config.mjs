/** @type {import('lint-staged').Configuration} */
export default {
    "*": ["pnpm format"],
    "*.{js,mjs,ts,astro}": ["eslint . --max-warnings=0"],
};
