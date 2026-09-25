import tseslint from 'typescript-eslint';
export default tseslint.config({ignores:['**/target/**','**/node_modules/**','**/gen/**']}, ...tseslint.configs.recommended, {rules:{'@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}]}});
